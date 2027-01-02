import { cn } from '@dorkroom/ui';
import { CalculatorCard } from '@dorkroom/ui/calculator';
import { useNavigate } from '@tanstack/react-router';
import { Contrast, Download, FileText, Plus, ScanLine } from 'lucide-react';
import { useState } from 'react';
import { offerScan } from '../../lib/scan/scan-document';
import { ActionButton } from '../negative-inverter/controls';
import { FrameNumberField } from './frame-number-field';
import { PixelCanvas } from './pixel-canvas';
import {
  findFrame,
  hasUnsaved,
  type RollFrame,
  type RollSession,
  type RollSessionState,
} from './roll-session';
import { describeFrame, describeLogFrame, FRAME_STATES } from './scan-copy';

interface FramesCardProps {
  roll: RollSession;
  state: RollSessionState;
  /** The scan in memory, drawn larger than a thumbnail. */
  preview: ImageData | null;
}

const secondary = { color: 'var(--color-text-secondary)' };

/** Every frame so far, and one of them up close. */
export function FramesCard({ roll, state, preview }: FramesCardProps) {
  const { frames, selected, inMemory, busy } = state;
  const frame =
    (selected !== null && findFrame(frames, selected)) || frames.at(-1);
  if (!frame) return null;
  const working = busy !== null;
  const scanned = frames.filter(({ scan }) => scan).length;
  return (
    <CalculatorCard
      title="Frames"
      description={`${scanned} scanned. Shown as negatives, as the files are.`}
      actions={
        <ActionButton
          icon={Plus}
          disabled={working || hasUnsaved(state)}
          onClick={roll.startNew}
        >
          Start a new roll
        </ActionButton>
      }
    >
      <FrameDetail
        key={frame.number}
        frame={frame}
        picture={
          (frame.number === inMemory ? preview : null) ?? frame.thumbnail
        }
        roll={roll}
        state={state}
      />
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {frames.map((entry) => (
          <li key={entry.number}>
            <FrameTile
              frame={entry}
              active={entry.number === frame.number}
              onSelect={roll.select}
            />
          </li>
        ))}
      </ul>
      {frames.some(({ file }) => file) && (
        <div className="space-y-2">
          <ActionButton
            icon={FileText}
            disabled={working}
            onClick={roll.rewriteDetails}
          >
            {busy === 'rewriting' ? 'Updating files…' : 'Update saved files'}
          </ActionButton>
          <p
            className="text-xs"
            style={{ color: 'var(--color-text-tertiary)' }}
          >
            Writes the roll card and film log, as they are now, into the files
            already saved. File names and scans stay the same.
          </p>
        </div>
      )}
    </CalculatorCard>
  );
}

interface FrameTileProps {
  frame: RollFrame;
  active: boolean;
  onSelect: (number: number) => void;
}

function FrameTile({ frame, active, onSelect }: FrameTileProps) {
  const { number, state, thumbnail } = frame;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onSelect(number)}
      className={cn(
        'block w-full overflow-hidden rounded-xl border text-left transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]',
        active
          ? 'border-[color:var(--accent-sky-text)]'
          : 'border-[color:var(--color-border-secondary)] hover:border-[color:var(--color-border-primary)]'
      )}
    >
      <span
        className="flex aspect-[3/2] items-center justify-center"
        style={{ backgroundColor: 'rgba(var(--color-background-rgb), 0.3)' }}
      >
        {thumbnail && (
          <PixelCanvas
            pixels={thumbnail}
            className="size-full object-contain"
          />
        )}
      </span>
      <span className="block px-2 py-1.5 text-xs" style={secondary}>
        <span
          className="block text-sm font-semibold tabular-nums"
          style={{ color: 'var(--color-text-primary)' }}
        >
          <span className="sr-only">Frame </span>
          {number}
        </span>{' '}
        {FRAME_STATES[state]}
      </span>
    </button>
  );
}

interface FrameDetailProps {
  frame: RollFrame;
  picture: ImageData | null;
  roll: RollSession;
  state: RollSessionState;
}

function FrameDetail({ frame, picture, roll, state }: FrameDetailProps) {
  const { number, file, scan } = frame;
  const { busy, inMemory, log, nextFrame } = state;
  const [wanted, setWanted] = useState(number);
  const navigate = useNavigate();
  const working = busy !== null;
  const held = number === inMemory;

  const invert = async () => {
    const document = await roll.openFrame(number);
    if (!document) return;
    offerScan(document);
    await navigate({ to: '/negative-inverter' });
  };

  return (
    <section aria-label={`Frame ${number}`} className="space-y-3">
      {picture && (
        <div
          className="flex h-[min(50vh,60vw,20rem)] items-center justify-center overflow-hidden rounded-xl border"
          style={{
            borderColor: 'var(--color-border-secondary)',
            backgroundColor: 'rgba(var(--color-background-rgb), 0.3)',
          }}
        >
          <PixelCanvas pixels={picture} className="size-full object-contain" />
        </div>
      )}
      <div className="space-y-1">
        <h3
          className="font-semibold"
          style={{ color: 'var(--color-text-primary)' }}
        >
          Frame {number}
        </h3>
        <p className="break-words text-sm" style={secondary}>
          {describeFrame(frame)}
          {log &&
            ` ${describeLogFrame(log.frames.find((entry) => entry.number === number))}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {scan && (held || file) && (
          <ActionButton
            icon={Contrast}
            disabled={working || (!held && hasUnsaved(state))}
            onClick={invert}
          >
            {busy === 'opening' ? 'Opening…' : 'Invert this negative'}
          </ActionButton>
        )}
        {held && frame.state === 'downloaded' && (
          <ActionButton
            icon={Download}
            disabled={working}
            onClick={roll.saveAgain}
          >
            Download again
          </ActionButton>
        )}
        {number !== nextFrame && frame.state !== 'unsaved' && (
          <ActionButton
            icon={ScanLine}
            disabled={working || hasUnsaved(state)}
            onClick={() => roll.setNextFrame(number)}
          >
            {scan ? 'Scan it again next' : 'Scan it next'}
          </ActionButton>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FrameNumberField
          label="Frame number"
          value={wanted}
          onChange={setWanted}
        />
        <ActionButton
          disabled={working || wanted === number}
          onClick={() => roll.renumber(number, wanted)}
        >
          Change number
        </ActionButton>
      </div>
    </section>
  );
}
