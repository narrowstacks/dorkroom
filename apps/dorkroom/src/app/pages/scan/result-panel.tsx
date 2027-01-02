import { useNavigate } from '@tanstack/react-router';
import { Contrast, Download, RotateCw, ScanLine } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { offerScan } from '../../lib/scan/scan-document';
import { scanTiff } from '../../lib/scan/scan-tiff';
import { ActionButton } from '../negative-inverter/controls';
import { downloadBlob } from '../negative-inverter/export-positive';
import { describeDust, formatFileSize } from './scan-copy';
import type { ScanResult } from './scan-session';

interface ResultPanelProps {
  result: ScanResult;
  /** False once the scanner is gone; the next scan starts by connecting. */
  canScan: boolean;
  rotating: boolean;
  onRotate: () => void;
  onScanAnother: () => void;
}

export function ResultPanel({
  result: { document: scan, preview },
  canScan,
  rotating,
  onRotate,
  onScanAnother,
}: ResultPanelProps) {
  const [saved, setSaved] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!preview) return;
    canvasRef.current?.getContext('2d')?.putImageData(preview, 0, 0);
  }, [preview]);

  const { width, height, dpi, dust } = scan.image;

  // A button, not a link: the scan is only in this tab's memory, so a new tab
  // would open an empty inverter.
  const navigate = useNavigate();
  const invert = () => {
    offerScan(scan);
    void navigate({ to: '/negative-inverter' });
  };

  const save = () => {
    const blob = scanTiff(scan);
    const fileName = `${scan.name}-linear.tif`;
    downloadBlob(blob, fileName);
    setSaved(`Saved ${fileName}, ${formatFileSize(blob.size)}.`);
  };

  return (
    <>
      <figure aria-label="Scanned negative" className="space-y-2">
        <figcaption
          className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums"
          style={{ color: 'var(--color-text-secondary)' }}
        >
          <span>
            {width} × {height} px at {dpi} dpi, 16 bits per channel.
          </span>
          <ActionButton icon={RotateCw} disabled={rotating} onClick={onRotate}>
            {rotating ? 'Rotating…' : 'Rotate right'}
          </ActionButton>
        </figcaption>
        {/* One height for both orientations, so nothing below moves. */}
        <div
          className="flex h-[min(50vh,75vw,26rem)] items-center justify-center overflow-hidden rounded-xl border"
          style={{
            borderColor: 'var(--color-border-secondary)',
            backgroundColor: 'rgba(var(--color-background-rgb), 0.3)',
          }}
        >
          {preview ? (
            <canvas
              ref={canvasRef}
              width={preview.width}
              height={preview.height}
              aria-hidden="true"
              className="size-full object-contain"
            />
          ) : (
            <p
              className="max-w-prose p-4 text-center text-sm"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              There was not enough memory to draw a preview. The scan is
              complete, and you can still save it.
            </p>
          )}
        </div>
      </figure>
      {dust && (
        <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
          {describeDust(dust)}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <ActionButton variant="primary" icon={Contrast} onClick={invert}>
          Invert this negative
        </ActionButton>
        <ActionButton icon={Download} onClick={save}>
          Save 16-bit TIFF
        </ActionButton>
        <ActionButton icon={ScanLine} onClick={onScanAnother}>
          {canScan ? 'Scan another' : 'Start again'}
        </ActionButton>
      </div>
      <p
        aria-live="polite"
        className="text-sm font-medium empty:hidden"
        style={{ color: 'var(--color-text-primary)' }}
      >
        {saved}
      </p>
      <p className="text-xs" style={{ color: 'var(--color-text-tertiary)' }}>
        The TIFF is the scan itself, still a negative and in linear light, with
        a matching colour profile. This tab holds one scan at a time, so save
        this one before the next if you want to keep it.
      </p>
    </>
  );
}
