import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { BackupProgress } from '@/components/film-log/backup-progress';
import { StatusMessage } from '@/components/film-log/status-message';
import { InsetRow } from '@/components/inset-group';
import { LabeledGroup } from '@/components/labeled-group';
import { Screen } from '@/components/screen';
import { ToggleRow } from '@/components/toggle-row';
import { useCameras, useLenses } from '@/hooks/use-film-log';
import { useFilmLogBackup } from '@/hooks/use-film-log-backup';
import { backupDoneText, formatBytes } from '@/lib/backup/backup-text';
import { canSaveToFolder } from '@/lib/backup/device';

/**
 * Back up the film log (#533): what the file will hold, whether to include the
 * photos and how large they are, one button, then the share sheet on iOS or the ways to save it on Android. Opened from
 * Settings and from the Film Log's More menu.
 */
export function BackupScreen() {
  const { rolls, photos, step, message, start, share, save, cancel } =
    useFilmLogBackup();
  const cameras = useCameras();
  const lenses = useLenses();
  const [includePhotos, setIncludePhotos] = useState(true);
  const frames = rolls.reduce((sum, roll) => sum + roll.shots.length, 0);
  const gear = cameras.length + lenses.length;
  // Still allowed: favorites and timer presets may be worth keeping.
  const empty = rolls.length + gear === 0;
  const hasPhotos = photos !== undefined && photos.count > 0;

  return (
    <Screen>
      <Text className="px-1 text-base text-ink-60">
        Makes one file with your whole film log. Keep it somewhere other than
        this phone. You can restore it on any phone with Dorkroom.
      </Text>

      <LabeledGroup
        title="In the backup"
        footer="Your own films, brands, mounts, timer presets and favorites are included too. Notes, places and frame locations are part of it, so share the file only with people who may see them."
      >
        <InsetRow key="rolls" label="Rolls" value={String(rolls.length)} />
        <InsetRow key="frames" label="Frames" value={String(frames)} />
        <InsetRow key="gear" label="Cameras and lenses" value={String(gear)} />
        <InsetRow
          key="photos"
          label="Photos"
          value={
            photos === undefined
              ? '…'
              : hasPhotos
                ? `${photos.count}, ${formatBytes(photos.bytes)}`
                : 'None'
          }
        />
        {hasPhotos && step.kind === 'ready' ? (
          <ToggleRow
            key="include"
            grouped
            label="Include photos"
            value={includePhotos}
            onChange={setIncludePhotos}
          />
        ) : null}
      </LabeledGroup>

      {message ? <StatusMessage text={message} /> : null}

      {step.kind === 'working' ? (
        <BackupProgress
          action="backup"
          progress={step.progress}
          onCancel={cancel}
        />
      ) : step.kind === 'done' ? (
        <View className="gap-3">
          <StatusMessage text={backupDoneText(step.file.bytes, step.saved)} />
          {canSaveToFolder ? (
            <Button
              variant={step.saved ? 'secondary' : 'commit'}
              label={step.saved ? 'Save to another folder' : 'Save to a folder'}
              onPress={() => void save(step.file)}
            />
          ) : null}
          <Button
            variant={canSaveToFolder ? 'secondary' : 'commit'}
            label="Share backup"
            onPress={() => void share(step.file)}
          />
        </View>
      ) : (
        <View className="gap-3">
          {empty ? (
            <Text className="px-1 text-base text-ink-80">
              There is nothing in your film log yet.
            </Text>
          ) : null}
          <Button
            variant={empty ? 'secondary' : 'commit'}
            label="Back up"
            onPress={() => void start(includePhotos)}
          />
        </View>
      )}

      <Text className="px-1 text-sm text-ink-50">
        Not in the backup: settings, the light meter’s calibration, calculator
        entries and the photo open in the Inverter.
      </Text>
    </Screen>
  );
}
