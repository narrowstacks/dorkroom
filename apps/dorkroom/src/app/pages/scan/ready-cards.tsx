import { cn, ToggleSwitch } from '@dorkroom/ui';
import { CalculatorCard } from '@dorkroom/ui/calculator';
import { Unplug } from 'lucide-react';
import { ActionButton } from '../negative-inverter/controls';
import { describeResolution } from './scan-copy';
import { textLinkClassName } from './text-link-class';

interface ResolutionCardProps {
  resolutions: readonly number[];
  dpi: number;
  disabled: boolean;
  onChange: (dpi: number) => void;
}

/** Resolutions as choices of what the scan is for. */
export function ResolutionCard({
  resolutions,
  dpi,
  disabled,
  onChange,
}: ResolutionCardProps) {
  return (
    <CalculatorCard
      title="Resolution"
      description="Sizes are for a full 36 × 24 mm frame, saved as a 16-bit TIFF."
    >
      <fieldset className="space-y-2" disabled={disabled}>
        <legend className="sr-only">Resolution</legend>
        {resolutions.map((value) => {
          const info = describeResolution(value);
          const active = value === dpi;
          return (
            <label
              key={value}
              className={cn(
                'grid grid-cols-[auto_1fr_auto] items-baseline gap-x-3 gap-y-0.5 rounded-xl border p-3 transition-colors',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:var(--color-focus-ring)]',
                disabled ? 'cursor-not-allowed' : 'cursor-pointer',
                disabled && !active && 'opacity-60',
                active
                  ? 'border-[color:var(--accent-sky-text)]'
                  : 'border-[color:var(--color-border-secondary)] hover:border-[color:var(--color-border-primary)]'
              )}
            >
              <input
                type="radio"
                name="scan-resolution"
                value={value}
                checked={active}
                onChange={() => onChange(value)}
                className="size-4 translate-y-0.5 focus-visible:outline-none"
                style={{ accentColor: 'var(--accent-sky-text)' }}
              />
              <span
                className="text-sm font-semibold"
                style={{ color: 'var(--color-text-primary)' }}
              >
                {info.label}
              </span>
              <span
                className="text-sm font-semibold tabular-nums"
                style={{ color: 'var(--color-text-primary)' }}
              >
                {value} dpi
              </span>
              <span
                className="col-span-2 col-start-2 text-sm"
                style={{ color: 'var(--color-text-secondary)' }}
              >
                {info.use}
              </span>
              <span
                className="col-span-2 col-start-2 text-xs tabular-nums"
                style={{ color: 'var(--color-text-tertiary)' }}
              >
                {info.width} × {info.height} px, {info.fileSize}. Sharp up to{' '}
                <span className="whitespace-nowrap">{info.print}</span>.
              </span>
            </label>
          );
        })}
      </fieldset>
    </CalculatorCard>
  );
}

interface DustCardProps {
  value: boolean;
  onChange: (value: boolean) => void;
}

/** The infrared pass, for film it can see through. */
export function DustCard({ value, onChange }: DustCardProps) {
  return (
    <CalculatorCard title="Dust">
      <ToggleSwitch
        label="Remove dust and scratches"
        value={value}
        onValueChange={onChange}
      />
      <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
        Takes a second pass in infrared light, so the scan takes longer. Works
        on colour film, not on black and white silver film or Kodachrome.
      </p>
    </CalculatorCard>
  );
}

interface ScannerCardProps {
  name: string;
  isDemo: boolean;
  disabled: boolean;
  onDisconnect: () => void;
}

export function ScannerCard({
  name,
  isDemo,
  disabled,
  onDisconnect,
}: ScannerCardProps) {
  return (
    <CalculatorCard title={isDemo ? 'Demo scanner' : 'Scanner'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
          {name}
        </p>
        <ActionButton icon={Unplug} disabled={disabled} onClick={onDisconnect}>
          {isDemo ? 'Leave the demo' : 'Disconnect'}
        </ActionButton>
      </div>
      {isDemo && (
        <p className="text-xs" style={{ color: 'var(--color-text-tertiary)' }}>
          Recording by{' '}
          <a
            href="https://github.com/jboneng/pyopticfilm_captures"
            target="_blank"
            rel="noreferrer"
            className={textLinkClassName}
          >
            jboneng
          </a>
          , GPL-3.0-or-later
        </p>
      )}
    </CalculatorCard>
  );
}
