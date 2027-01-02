import { cn } from '@dorkroom/ui';
import type { ReactNode } from 'react';
import { PixelCanvas } from './pixel-canvas';

interface ScanBedProps {
  dpi: number;
  /** How far the scan has got, 0..1. */
  scanned: number;
  /** True while the scanner works. */
  active: boolean;
  /** A finished scan to show in place of the dots. */
  picture?: ImageData | null;
  /** Takes the height it is given, rather than the shape of a frame. */
  fill?: boolean;
  children: ReactNode;
}

const CORNERS = [
  'left-3 top-3 border-l-2 border-t-2 rounded-tl-lg',
  'right-3 top-3 border-r-2 border-t-2 rounded-tr-lg',
  'bottom-3 left-3 border-b-2 border-l-2 rounded-bl-lg',
  'bottom-3 right-3 border-b-2 border-r-2 rounded-br-lg',
];

/** Dots across the bed get closer as the resolution rises. */
const dotSpacing = (dpi: number) => `${Math.max(4, 14_400 / dpi)}px`;

/**
 * The frame being scanned, drawn as the scanner sees it: a 3:2 area whose dot
 * grid tightens with the resolution, and a light bar that crosses it. Between
 * the frames of a roll it holds the scan just made. It is decoration; the words inside and the progress below carry the state.
 */
export function ScanBed({
  dpi,
  scanned,
  active,
  picture,
  fill = false,
  children,
}: ScanBedProps) {
  const spacing = dotSpacing(dpi);
  const accent = 'var(--accent-sky-text)';
  return (
    <div
      className={cn(
        'relative flex w-full justify-center overflow-hidden rounded-2xl border',
        fill ? 'min-h-32 flex-1' : 'aspect-[3/2]',
        picture ? 'items-end p-3' : 'items-center p-8'
      )}
      style={{
        borderColor: 'var(--color-border-secondary)',
        backgroundColor: 'rgba(var(--color-background-rgb), 0.3)',
      }}
    >
      {picture ? (
        <PixelCanvas
          pixels={picture}
          className="absolute inset-0 size-full object-contain"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage: `radial-gradient(circle, ${accent} 1px, transparent 1.2px)`,
            backgroundSize: `${spacing} ${spacing}`,
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 transition-[width] duration-300 ease-linear"
        style={{
          width: `${scanned * 100}%`,
          background: 'var(--accent-sky-gradient)',
        }}
      />
      {active && (
        <div
          aria-hidden="true"
          className={cn(
            'absolute inset-y-0 w-1 transition-[left] duration-300 ease-linear',
            scanned === 0 && 'motion-safe:animate-pulse'
          )}
          style={{
            left: `min(${scanned * 100}%, calc(100% - 4px))`,
            backgroundColor: accent,
            boxShadow: `0 0 24px 4px ${accent}`,
          }}
        />
      )}
      {!picture &&
        CORNERS.map((corner) => (
          <div
            key={corner}
            aria-hidden="true"
            className={cn('absolute size-6', corner)}
            style={{ borderColor: accent }}
          />
        ))}
      <div
        className="relative rounded-xl px-4 py-3 text-center"
        style={{ backgroundColor: 'var(--color-surface)' }}
      >
        {children}
      </div>
    </div>
  );
}
