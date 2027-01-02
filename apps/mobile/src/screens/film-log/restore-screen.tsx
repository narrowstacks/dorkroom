import { useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { BackupProgress } from '@/components/film-log/backup-progress';
import { StatusMessage } from '@/components/film-log/status-message';
import { LabeledGroup } from '@/components/labeled-group';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { Surface } from '@/components/surface';
import { WarningsCard } from '@/components/warnings-card';
import {
  type RestoreChoice,
  useFilmLogRestore,
} from '@/hooks/use-film-log-restore';
import type { UndoInfo } from '@/lib/backup/backup-run';
import {
  backupDate,
  type DetailRow,
  MODE_NOTES,
  NOTHING_TO_RESTORE,
  planRows,
  planWarnings,
  runFailureText,
  undoQuestion,
} from '@/lib/backup/backup-text';
import type { ImportMode } from '@/lib/backup/import-plan';
import { isFilmLogReadOnly, isRestoreUnfinished } from '@/lib/film-log-storage';

function PlanRow({ label, detail }: DetailRow) {
  return (
    <View accessible className="min-h-touch justify-center px-4 py-3">
      <Text className="text-base text-white">{label}</Text>
      <Text className="text-sm text-ink-60">{detail}</Text>
    </View>
  );
}

interface RestoreSummaryProps {
  choice: RestoreChoice;
  onRestore: (mode: ImportMode) => void;
  onChooseOther: () => void;
}

/** What the chosen file holds and what each way of restoring it does. Nothing
 * has been written yet. */
function RestoreSummary({
  choice,
  onRestore,
  onChooseOther,
}: RestoreSummaryProps) {
  const [mode, setMode] = useState<ImportMode>('merge');
  const { opened, plans } = choice;
  const plan = plans[mode];
  const made = backupDate(opened.backup.createdAt);
  const rows = planRows(plan);

  const confirmReplace = () =>
    Alert.alert(
      'Replace the film log?',
      'The film log on this phone becomes the one in the backup. You can undo this from this screen for 30 days.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          style: 'destructive',
          onPress: () => onRestore('replace'),
        },
      ]
    );

  return (
    <>
      <LabeledGroup
        title={made ? `Backup from ${made}` : 'Backup'}
        footer={choice.fileName}
      >
        {rows.length === 0 ? (
          <Text key="empty" className="px-4 py-3 text-base text-ink-60">
            This backup is empty.
          </Text>
        ) : (
          rows.map((row) => <PlanRow key={row.label} {...row} />)
        )}
      </LabeledGroup>

      {rows.length === 0 ? null : (
        <View className="gap-2">
          <SegmentedControl
            options={[
              { label: 'Merge', value: 'merge' },
              { label: 'Replace', value: 'replace' },
            ]}
            value={mode}
            onChange={setMode}
            accessibilityLabel="How to restore"
          />
          <Text className="px-1 text-sm text-ink-50">{MODE_NOTES[mode]}</Text>
        </View>
      )}

      <WarningsCard warnings={planWarnings(opened, plan)} />

      {rows.length === 0 ? null : plan.hasChanges ? (
        <Button
          variant="commit"
          label={mode === 'merge' ? 'Merge into film log' : 'Replace film log'}
          onPress={() =>
            mode === 'merge' ? onRestore('merge') : confirmReplace()
          }
        />
      ) : (
        <StatusMessage text={NOTHING_TO_RESTORE} />
      )}
      <Button label="Choose another file" onPress={onChooseOther} />
    </>
  );
}

function LastRestore({ undo, onUndo }: { undo: UndoInfo; onUndo: () => void }) {
  const date = backupDate(undo.takenAt);
  const confirm = () =>
    Alert.alert('Undo the last restore?', undoQuestion(undo), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Undo', style: 'destructive', onPress: onUndo },
    ]);
  return (
    <View className="gap-2">
      <Button
        variant="destructive"
        label="Undo last restore"
        onPress={confirm}
      />
      <Text className="px-1 text-sm text-ink-50">
        {`${date ? `Restored on ${date}. ` : ''}The film log from before it is kept on this phone for 30 days, or until the next restore.`}
      </Text>
    </View>
  );
}

/**
 * Restore a film log backup (#533): choose the file, read what it would do,
 * then merge or replace, with an undo. Opened from Settings, the Film Log's
 * More menu and the empty Film Log.
 */
export function RestoreScreen() {
  const { step, message, undo, choose, restore, undoLast, cancel } =
    useFilmLogRestore();
  const { on: safelight } = useSafelight();
  const readOnly = isFilmLogReadOnly();
  const unfinished = isRestoreUnfinished();

  return (
    <Screen>
      {message ? <StatusMessage text={message} /> : null}

      {unfinished ? (
        // The message of the run that just failed says the same.
        message ? null : (
          <StatusMessage text={runFailureText('waiting')} />
        )
      ) : readOnly ? (
        <Surface>
          <Text className="text-base text-ink-80">
            A newer version of Dorkroom saved the film log on this phone, so
            this version cannot change it. Update the app to restore a backup.
          </Text>
        </Surface>
      ) : step.kind === 'start' ? (
        <>
          <Text className="px-1 text-base text-ink-60">
            Brings back a film log from a backup made on this phone or any
            other. You see what is in it before anything changes.
          </Text>
          <Button
            variant="commit"
            label="Choose backup file"
            accessibilityHint="Opens the file picker"
            onPress={() => void choose()}
          />
          <Text className="px-1 text-sm text-ink-50">
            {`Takes a .zip backup, or the text that “Export all data” made in earlier versions, saved as a file.${safelight ? ' The file picker is not dimmed.' : ''}`}
          </Text>
        </>
      ) : step.kind === 'opening' ? (
        <View
          accessible
          accessibilityLabel="Reading the backup"
          className="items-center gap-3 py-10"
        >
          <ActivityIndicator color="#ffffff" />
          <Text className="text-base text-ink-60">Reading the backup</Text>
        </View>
      ) : step.kind === 'choose' ? (
        <RestoreSummary
          key={step.choice.fileName}
          choice={step.choice}
          onRestore={(mode) => void restore(step.choice, mode)}
          onChooseOther={() => void choose()}
        />
      ) : step.kind === 'working' ? (
        <BackupProgress
          action="restore"
          progress={step.progress}
          onCancel={cancel}
        />
      ) : (
        <StatusMessage text={step.text} />
      )}

      {undo && !readOnly && (step.kind === 'start' || step.kind === 'done') ? (
        <LastRestore undo={undo} onUndo={() => void undoLast()} />
      ) : null}
    </Screen>
  );
}
