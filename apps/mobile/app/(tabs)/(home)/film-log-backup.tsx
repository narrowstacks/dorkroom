import { BackupScreen } from '@/screens/film-log/backup-screen';
import { PhaseProvider } from '@/theme/phase-context';

// The same screen as /shoot/film-log/backup, in the Search tab's stack, so Back
// returns to Settings. It belongs to no phase there, like Settings.
export default function SettingsBackupRoute() {
  return (
    <PhaseProvider value={null}>
      <BackupScreen />
    </PhaseProvider>
  );
}
