import { ScanLine, X } from 'lucide-react';
import type { ScanPhase } from '../../lib/scanner/types';
import { ActionButton } from '../negative-inverter/controls';
import { ScanBed } from './scan-bed';
import { describeResolution, PHASE_LABELS } from './scan-copy';
import type { ScanJob } from './scan-session';

type ScanPanelProps =
  | { dpi: number; job: null; onScan: () => void }
  | { dpi: number; job: ScanJob; onCancel: () => void };

const PHASES: readonly ScanPhase[] = [
  'starting',
  'calibrating',
  'moving',
  'scanning',
  'returning',
];

/** How much of the bed the light bar has crossed. */
function scannedShare({ phase, fraction }: ScanJob['progress']): number {
  if (phase === 'scanning') return fraction ?? 0;
  return phase === 'returning' ? 1 : 0;
}

/** Before the scan itself starts, the only way home is through it. */
function cancelNote(phase: ScanPhase): string {
  return phase === 'scanning' || phase === 'returning'
    ? 'The carriage is going home. Leave the scanner on until it stops.'
    : 'The scanner has to finish measuring its lamp first, about half a minute. Then the carriage goes home. Leave the scanner on.';
}

/** The bed before and during a scan, with the one button that applies. */
export function ScanPanel(props: ScanPanelProps) {
  const { dpi, job } = props;
  const info = describeResolution(dpi);
  return (
    <>
      <ScanBed
        dpi={dpi}
        active={job !== null}
        scanned={job && !job.cancelling ? scannedShare(job.progress) : 0}
      >
        <p
          className="text-xl font-bold tabular-nums sm:text-2xl"
          style={{ color: 'var(--color-text-primary)' }}
        >
          {info.width} × {info.height} px
        </p>
        <p
          className="text-sm tabular-nums"
          style={{ color: 'var(--color-text-secondary)' }}
        >
          {dpi} dpi, about {info.fileSize}
        </p>
      </ScanBed>
      {props.job ? (
        <JobStatus job={props.job} onCancel={props.onCancel} />
      ) : (
        <>
          <p
            className="text-sm"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            Slide the holder in until your frame clicks into place, then scan.
          </p>
          <ActionButton
            variant="primary"
            icon={ScanLine}
            onClick={props.onScan}
            className="w-full"
          >
            Scan
          </ActionButton>
        </>
      )}
    </>
  );
}

function JobStatus({
  job: { progress, cancelling },
  onCancel,
}: {
  job: ScanJob;
  onCancel: () => void;
}) {
  const { phase, fraction } = progress;
  const percent = fraction === null ? null : Math.round(fraction * 100);
  const label = cancelling ? 'Cancelling' : PHASE_LABELS[phase];
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div aria-live="polite">
          <p
            className="font-semibold"
            style={{ color: 'var(--color-text-primary)' }}
          >
            {label}
          </p>
          <p
            className="text-sm"
            style={{ color: 'var(--color-text-secondary)' }}
          >
            {cancelling
              ? cancelNote(phase)
              : `Step ${PHASES.indexOf(phase) + 1} of ${PHASES.length}. Leave the holder where it is.`}
          </p>
        </div>
        {percent !== null && !cancelling && (
          <p
            className="text-xl font-bold tabular-nums"
            style={{ color: 'var(--accent-sky-text)' }}
          >
            {percent}%
          </p>
        )}
      </div>
      <progress
        className="sr-only"
        aria-label={label}
        max={100}
        value={cancelling ? undefined : (percent ?? undefined)}
      />
      <ActionButton
        icon={X}
        disabled={cancelling}
        onClick={onCancel}
        className="w-full"
      >
        {cancelling ? 'Cancelling…' : 'Cancel'}
      </ActionButton>
    </div>
  );
}
