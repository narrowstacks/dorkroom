import { LicensesScreen } from '@/screens/licenses-screen';
import { PhaseProvider } from '@/theme/phase-context';

// Opened from Settings. It belongs to no phase, like Settings.
export default function LicensesRoute() {
  return (
    <PhaseProvider value={null}>
      <LicensesScreen />
    </PhaseProvider>
  );
}
