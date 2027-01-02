import { RestoreScreen } from '@/screens/film-log/restore-screen';
import { PhaseProvider } from '@/theme/phase-context';

// The same screen as /shoot/film-log/restore, in the Search tab's stack, so Back
// returns to Settings. It belongs to no phase there, like Settings.
export default function SettingsRestoreRoute() {
  return (
    <PhaseProvider value={null}>
      <RestoreScreen />
    </PhaseProvider>
  );
}
