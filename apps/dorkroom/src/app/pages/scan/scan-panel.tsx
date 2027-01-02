import { ScanLine, X } from 'lucide-react';
import { ActionButton } from '../negative-inverter/controls';
import { ScanBed } from './scan-bed';
import { adviseDuring, describeJob, describeResolution } from './scan-copy';
import { isPastPicture, type ScanJob } from './scan-session';

interface ScanPanelProps {
  dpi: number;
  isDemo: boolean;
  /** The running scan, or null before one. */
  job: ScanJob | null;
  onScan: () => void;
  onCancel: () => void;
}

/** How much of the bed the light bar has crossed. */
function scannedShare({ phase, fraction }: ScanJob['progress']): number {
  if (phase === 'scanning' || phase === 'infrared') return fraction ?? 0;
  return phase === 'returning' || phase === 'cleaning' ? 1 : 0;
}

function cancelLabel(job: ScanJob): string {
  if (job.cancelling === 'scan') return 'Cancelling…';
  if (job.cancelling === 'dust') return 'Skipping…';
  return isPastPicture(job) ? 'Skip dust removal' : 'Cancel';
}

const secondary = { color: 'var(--color-text-secondary)' };

/** The bed before and during a scan, with the one button that applies. */
export function ScanPanel({
  dpi,
  isDemo,
  job,
  onScan,
  onCancel,
}: ScanPanelProps) {
  const info = describeResolution(dpi);
  return (
    <>
      <ScanBed
        dpi={dpi}
        active={job !== null}
        scanned={job && !job.cancelling ? scannedShare(job.progress) : 0}
      >
        {job ? (
          <JobPlate job={job} />
        ) : (
          <p
            className="text-xl font-bold tabular-nums sm:text-2xl"
            style={{ color: 'var(--color-text-primary)' }}
          >
            {info.width} × {info.height} px
          </p>
        )}
      </ScanBed>
      <p className="text-sm tabular-nums" style={secondary}>
        {dpi} dpi, about {info.fileSize}
      </p>
      {job ? (
        <>
          <p className="text-sm" style={secondary}>
            {adviseDuring(job, isDemo)}
          </p>
          <ActionButton
            icon={X}
            disabled={job.cancelling !== null}
            onClick={onCancel}
            className="w-full"
          >
            {cancelLabel(job)}
          </ActionButton>
        </>
      ) : (
        <>
          <p className="text-sm" style={secondary}>
            {isDemo
              ? 'The demo scans one recorded frame.'
              : 'Slide the holder in until your frame clicks into place, then scan.'}
          </p>
          {!isDemo && (
            <p
              className="text-sm font-medium"
              style={{ color: 'var(--color-text-primary)' }}
            >
              This driver has not been tried on a real scanner yet. Stay beside
              it while it scans, and keep this tab in front.
            </p>
          )}
          <ActionButton
            variant="primary"
            icon={ScanLine}
            onClick={onScan}
            className="w-full"
          >
            Scan
          </ActionButton>
        </>
      )}
    </>
  );
}

/** The phase, and how far it has got, where the eye already is. */
function JobPlate({ job }: { job: ScanJob }) {
  const { fraction } = job.progress;
  const percent =
    fraction === null || job.cancelling ? null : Math.round(fraction * 100);
  const label = describeJob(job);
  return (
    <>
      <p
        className="font-semibold"
        style={{ color: 'var(--color-text-primary)' }}
      >
        {label}
      </p>
      {percent !== null && (
        <p
          className="text-xl font-bold tabular-nums sm:text-2xl"
          style={{ color: 'var(--accent-sky-text)' }}
        >
          {percent}%
        </p>
      )}
      <progress
        className="sr-only"
        aria-label={label}
        max={100}
        value={percent ?? undefined}
      />
    </>
  );
}
