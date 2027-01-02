// The Restore screen's state: choosing a file, the summary of what it would do,
// the restore, and undoing the last one.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  everyPercent,
  KEEP_AWAKE_TAG,
  NO_PROGRESS,
} from '@/hooks/use-film-log-backup';
import {
  BackupRunError,
  getUndo,
  openBackup,
  type OpenedBackup,
  planRestore,
  readPhone,
  type RunProgress,
  runRestore,
  type UndoInfo,
  undoRestore,
} from '@/lib/backup/backup-run';
import {
  openFailureText,
  resultText,
  runFailureText,
} from '@/lib/backup/backup-text';
import {
  backupDevice,
  pause,
  pickBackupFile,
  type PickedFile,
} from '@/lib/backup/device';
import type { ImportMode, ImportPlan } from '@/lib/backup/import-plan';
import { isAbort } from '@/lib/backup/zip';

export interface RestoreChoice {
  fileName: string;
  opened: OpenedBackup;
  /** What each choice would do, worked out when the file was opened. */
  plans: Record<ImportMode, ImportPlan>;
}

export type RestoreStep =
  | { kind: 'start' }
  | { kind: 'opening' }
  | { kind: 'choose'; choice: RestoreChoice }
  | { kind: 'working'; progress: RunProgress }
  | { kind: 'done'; text: string };

const UNCHANGED = 'The film log on this phone is unchanged.';

export function useFilmLogRestore() {
  const [step, setStep] = useState<RestoreStep>({ kind: 'start' });
  const [message, setMessage] = useState<string>();
  const [undo, setUndo] = useState<UndoInfo>();
  const picked = useRef<PickedFile | null>(null);
  const running = useRef<AbortController | null>(null);

  const discard = useCallback(() => {
    picked.current?.discard();
    picked.current = null;
  }, []);

  const refreshUndo = useCallback(async () => {
    // Not being able to read it only means there is none to offer.
    setUndo(await getUndo(backupDevice).catch(() => undefined));
  }, []);

  useEffect(() => {
    let shown = true;
    getUndo(backupDevice).then(
      (info) => {
        if (shown) setUndo(info);
      },
      () => {}
    );
    return () => {
      shown = false;
    };
  }, []);

  // Leaving the screen cancels what is running (the log is then as it was) and
  // deletes the picker's copy of the file.
  useEffect(
    () => () => {
      running.current?.abort();
      // A run that is stopping closes the file itself.
      if (!running.current) discard();
    },
    [discard]
  );

  /** Runs one piece of work at a time, and never throws. */
  const run = useCallback(
    async (work: (signal: AbortSignal) => Promise<void>, failed: string) => {
      if (running.current) return;
      const controller = new AbortController();
      running.current = controller;
      setMessage(undefined);
      try {
        await activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
        await work(controller.signal);
      } catch (error) {
        discard();
        setStep({ kind: 'start' });
        if (!isAbort(error)) {
          setMessage(
            error instanceof BackupRunError
              ? runFailureText(error.failure)
              : failed
          );
        }
      } finally {
        running.current = null;
        if (controller.signal.aborted) discard();
        void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
      }
    },
    [discard]
  );

  const choose = useCallback(
    () =>
      run(async (signal) => {
        const file = await pickBackupFile();
        if (!file) return;
        discard();
        picked.current = file;
        setStep({ kind: 'opening' });
        await pause();
        const result = await openBackup(
          file.source,
          file.readText,
          backupDevice,
          { signal, pause }
        );
        if (!result.ok) {
          discard();
          setStep({ kind: 'start' });
          setMessage(openFailureText(result.reason));
          return;
        }
        const { opened } = result;
        const phone = readPhone(backupDevice);
        setStep({
          kind: 'choose',
          choice: {
            fileName: file.name,
            opened,
            plans: {
              merge: planRestore(opened, 'merge', phone),
              replace: planRestore(opened, 'replace', phone),
            },
          },
        });
      }, `This file could not be read. ${UNCHANGED}`),
    [run, discard]
  );

  const restore = useCallback(
    (choice: RestoreChoice, mode: ImportMode) =>
      run(async (signal) => {
        const file = picked.current;
        if (!file) return;
        setStep({ kind: 'working', progress: NO_PROGRESS });
        await pause();
        const result = await runRestore(
          choice.opened,
          file.source,
          mode,
          backupDevice,
          {
            signal,
            pause,
            onProgress: everyPercent((progress) =>
              setStep({ kind: 'working', progress })
            ),
          }
        );
        discard();
        setStep({ kind: 'done', text: resultText(result) });
        await refreshUndo();
      }, `The backup could not be restored. ${UNCHANGED}`),
    [run, discard, refreshUndo]
  );

  const undoLast = useCallback(
    () =>
      run(async () => {
        await undoRestore(backupDevice);
        setStep({ kind: 'start' });
        setMessage('The last restore was undone.');
        await refreshUndo();
      }, 'The restore could not be undone. Try again.'),
    [run, refreshUndo]
  );

  const cancel = useCallback(() => running.current?.abort(), []);

  return { step, message, undo, choose, restore, undoLast, cancel };
}
