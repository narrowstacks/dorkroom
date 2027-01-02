// The Back up screen's state: what there is to back up, the run, and handing
// the finished file over.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRolls } from '@/hooks/use-film-log';
import { collectPhotos } from '@/lib/backup/backup-format';
import {
  type BackupFile,
  BackupRunError,
  readPhone,
  runBackup,
  type RunProgress,
} from '@/lib/backup/backup-run';
import { runFailureText, type SavedBackup } from '@/lib/backup/backup-text';
import {
  backupDevice,
  canSaveToFolder,
  pause,
  saveToFolder,
  scratchUri,
} from '@/lib/backup/device';
import { isAbort } from '@/lib/backup/zip';
import { shareFile } from '@/lib/share-file';

export const KEEP_AWAKE_TAG = 'film-log-backup';

export type BackupStep =
  | { kind: 'ready' }
  | { kind: 'working'; progress: RunProgress }
  | { kind: 'done'; file: BackupFile; saved?: SavedBackup };

export const NO_PROGRESS: RunProgress = {
  photosDone: 0,
  photosTotal: 0,
  fraction: 0,
};

/** Progress, at most once per percent or photo, so drawing it stays cheap. */
export function everyPercent(
  show: (progress: RunProgress) => void
): (progress: RunProgress) => void {
  let last = '';
  return (progress) => {
    const key = `${progress.photosDone}/${Math.floor(progress.fraction * 100)}`;
    if (key === last) return;
    last = key;
    show(progress);
  };
}

export function useFilmLogBackup() {
  const rolls = useRolls();
  const [photos, setPhotos] = useState<{ count: number; bytes: number }>();
  const [step, setStep] = useState<BackupStep>({ kind: 'ready' });
  const [message, setMessage] = useState<string>();
  const running = useRef<AbortController | null>(null);

  // After the first frame: a large photo folder takes a moment to measure. Again
  // on each return, since a photo may have been added in another tab.
  const measure = useCallback(() => {
    const timer = setTimeout(() => {
      const phone = readPhone(backupDevice);
      const found = collectPhotos(phone.log.rolls.records, phone.photoFiles);
      setPhotos({ count: found.photos.length, bytes: found.bytes });
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useFocusEffect(measure);

  // Leaving the screen cancels the run; a half-written file is removed.
  useEffect(() => () => running.current?.abort(), []);

  const share = useCallback(async (file: BackupFile) => {
    try {
      await shareFile(scratchUri(file.fileName), {
        mimeType: 'application/zip',
        uti: 'public.zip-archive',
        dialogTitle: 'Save film log backup',
      });
    } catch {
      setMessage('The share sheet could not be opened. Try again.');
    }
  }, []);

  const start = useCallback(
    async (includePhotos: boolean) => {
      if (running.current) return;
      const controller = new AbortController();
      running.current = controller;
      setMessage(undefined);
      setStep({ kind: 'working', progress: NO_PROGRESS });
      try {
        await activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
        await pause();
        const file = await runBackup(backupDevice, includePhotos, {
          signal: controller.signal,
          pause,
          onProgress: everyPercent((progress) =>
            setStep({ kind: 'working', progress })
          ),
        });
        setStep({ kind: 'done', file });
        // Android's share sheet can send the file but seldom keeps it on the
        // phone, so there the two buttons are the next step.
        if (!canSaveToFolder) void share(file);
      } catch (error) {
        setStep({ kind: 'ready' });
        if (!isAbort(error)) {
          setMessage(
            error instanceof BackupRunError
              ? runFailureText(error.failure)
              : 'The backup could not be made. Your film log is unchanged. Try again.'
          );
        }
      } finally {
        running.current = null;
        void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
      }
    },
    [share]
  );

  const save = useCallback(async (file: BackupFile) => {
    try {
      const saved = await saveToFolder(file.fileName);
      if (saved === undefined) return;
      setMessage(undefined);
      setStep({ kind: 'done', file, saved });
    } catch {
      setMessage('The backup could not be saved there. Try another folder.');
    }
  }, []);

  const cancel = useCallback(() => running.current?.abort(), []);

  return { rolls, photos, step, message, start, share, save, cancel };
}
