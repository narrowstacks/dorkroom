import { ScanLine, X } from 'lucide-react';
import { useState } from 'react';
import { ActionButton } from '../negative-inverter/controls';
import { ScanBed } from './scan-bed';
import { adviseDuring, describeJob, describeResolution } from './scan-copy';
import { isPastPicture, type ScanJob, scannedShare } from './scan-session';

interface ScanPanelProps {
  dpi: number;
  isDemo: boolean;
  /** The running scan, or null before one. */
  job: ScanJob | null;
  onScan: () => void;
  onCancel: () => void;
}

function cancelLabel(job: ScanJob): string {
  if (job.cancelling === 'scan') return 'Cancelling…';
  if (job.cancelling === 'dust') return 'Skipping…';
  return isPastPicture(job) ? 'Skip dust removal' : 'Cancel';
}

const secondary = { color: 'var(--color-text-secondary)' };

/** The second click of a double click on the scan button must not cancel. */
const CANCEL_AFTER_MS = 600;

interface CancelButtonProps {
  job: ScanJob;
  onCancel: () => void;
  className?: string;
}

/** Stops the scan. It is never where the button that started it was. */
export function CancelButton({ job, onCancel, className }: CancelButtonProps) {
  const [shownAt] = useState(() => performance.now());
  return (
    <ActionButton
      icon={X}
      disabled={job.cancelling !== null}
      onClick={() => {
        if (performance.now() - shownAt >= CANCEL_AFTER_MS) onCancel();
      }}
      className={className}
    >
      {cancelLabel(job)}
    </ActionButton>
  );
}

/** A single scan: the bed before and during it, and what applies then. */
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
        scanned={job ? scannedShare(job) : 0}
      >
        {job ? <JobPlate job={job} /> : <SizePlate dpi={dpi} />}
      </ScanBed>
      <p className="text-sm tabular-nums" style={secondary}>
        {dpi} dpi, about {info.fileSize}
      </p>
      <p className="text-sm" style={secondary}>
        {job
          ? adviseDuring(job, isDemo)
          : isDemo
            ? 'The demo scans one recorded frame.'
            : 'Slide the holder in until your frame clicks into place, then scan.'}
      </p>
      {!isDemo && <UntriedNote />}
      <ActionButton
        variant="primary"
        icon={ScanLine}
        disabled={job !== null}
        onClick={onScan}
        className="w-full"
      >
        {job ? 'Scanning…' : 'Scan'}
      </ActionButton>
      {job && <CancelButton job={job} onCancel={onCancel} className="w-full" />}
    </>
  );
}

/** What the next scan will measure. */
export function SizePlate({ dpi }: { dpi: number }) {
  const { width, height } = describeResolution(dpi);
  return (
    <p
      className="text-xl font-bold tabular-nums sm:text-2xl"
      style={{ color: 'var(--color-text-primary)' }}
    >
      {width} × {height} px
    </p>
  );
}

export function UntriedNote() {
  return (
    <p
      className="text-sm font-medium"
      style={{ color: 'var(--color-text-primary)' }}
    >
      This driver has not been tried on a real scanner yet. Stay beside it while
      it scans, and keep this tab in front.
    </p>
  );
}

/** The phase, and how far it has got, where the eye already is. */
export function JobPlate({ job }: { job: ScanJob }) {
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
