import { cn, StatusAlert } from '@dorkroom/ui';
import { CalculatorCard } from '@dorkroom/ui/calculator';
import { useNavigate } from '@tanstack/react-router';
import {
  Check,
  Contrast,
  Download,
  FileText,
  Plus,
  ScanLine,
  SkipForward,
  TriangleAlert,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { offerScan } from '../../lib/scan/scan-document';
import { ActionButton } from '../negative-inverter/controls';
import { FrameNumberField } from './frame-number-field';
import { PixelCanvas } from './pixel-canvas';
import {
  describeFrame,
  describeLogFrame,
  describeNotice,
  describeProblem,
  FRAME_STATES,
  placeOfProblem,
  summariseFrames,
} from './roll-copy';
import {
  type FrameState,
  hasUnsaved,
  type RollFrame,
  type RollSession,
  type RollSessionState,
} from './roll-session';

interface FramesCardProps {
  roll: RollSession;
  state: RollSessionState;
  /** Takes the keyboard, and the eye, to the scan button. */
  onMoveOn: () => void;
}

const secondary = { color: 'var(--color-text-secondary)' };
const tertiary = { color: 'var(--color-text-tertiary)' };
const errorColor = { color: 'var(--color-semantic-error)' };

/** Every frame so far. The details of one open right below it. */
export function FramesCard({ roll, state, onMoveOn }: FramesCardProps) {
  const { frames, selected, busy, problem, notice } = state;
  // A frame that changes its number gets a new tile, which takes the focus.
  const renumberedTo = useRef<number | null>(null);
  if (frames.length === 0) return null;
  const working = busy !== null;
  const filesProblem = problem && placeOfProblem(problem) === 'files';
  return (
    <CalculatorCard
      title="Frames"
      description={`${summariseFrames(frames)}. Choose a frame to invert it, scan it again or correct its number.`}
      actions={
        <ActionButton
          icon={Plus}
          className="whitespace-nowrap"
          disabled={working || hasUnsaved(state)}
          onClick={() => {
            roll.startNew();
            onMoveOn();
          }}
        >
          Start a new roll
        </ActionButton>
      }
    >
      {/* Dense, so that the tiles after the open one still fill its row. */}
      <ul className="grid grid-flow-row-dense grid-cols-3 gap-2 sm:grid-cols-4">
        {frames.map((frame) => (
          <Fragment key={frame.number}>
            <li>
              <FrameTile
                frame={frame}
                active={frame.number === selected}
                onSelect={roll.select}
                takesFocus={renumberedTo}
              />
            </li>
            {frame.number === selected && (
              <li className="col-span-full">
                <FrameDetail
                  frame={frame}
                  roll={roll}
                  state={state}
                  onMoveOn={onMoveOn}
                  onRenumber={(number) => {
                    renumberedTo.current = number;
                    return roll.renumber(frame.number, number);
                  }}
                />
              </li>
            )}
          </Fragment>
        ))}
      </ul>
      {frames.some(({ file }) => file) && (
        <div className="space-y-2">
          <ActionButton
            icon={FileText}
            disabled={working}
            onClick={roll.rewriteDetails}
          >
            {busy === 'rewriting'
              ? 'Writing details…'
              : 'Write details into saved files'}
          </ActionButton>
          {filesProblem && (
            <StatusAlert
              omitRole
              action="error"
              message={describeProblem(problem)}
            />
          )}
          {notice?.kind === 'rewritten' && (
            <p className="text-sm font-medium">{describeNotice(notice)}</p>
          )}
          <p className="text-xs" style={tertiary}>
            Puts the roll card and film log, as they are now, into the files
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
  onSelect: (number: number | null) => void;
  /** The frame whose tile should have the focus once it is there. */
  takesFocus: { current: number | null };
}

/** The usual case is quiet, and the ones to look into stand out. */
function FrameTile({ frame, active, onSelect, takesFocus }: FrameTileProps) {
  const { number, state, thumbnail } = frame;
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takesFocus.current !== number) return;
    takesFocus.current = null;
    button.current?.focus({ preventScroll: true });
  }, [number, takesFocus]);
  return (
    <button
      ref={button}
      type="button"
      aria-pressed={active}
      onClick={() => onSelect(active ? null : number)}
      className={cn(
        'block w-full overflow-hidden rounded-xl border text-left transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]',
        state === 'skipped' && 'border-dashed',
        active
          ? 'border-[color:var(--accent-sky-text)]'
          : state === 'unsaved'
            ? 'border-[color:var(--color-semantic-error)]'
            : 'border-[color:var(--color-border-secondary)] hover:border-[color:var(--color-border-primary)]'
      )}
    >
      <span
        className="flex aspect-[3/2] items-center justify-center overflow-hidden"
        style={{ backgroundColor: 'rgba(var(--color-background-rgb), 0.3)' }}
      >
        {thumbnail ? (
          // The picture alone: the film's edge and holes fall outside.
          <PixelCanvas
            pixels={thumbnail}
            className="size-full scale-[1.2] object-cover"
          />
        ) : (
          state === 'skipped' && (
            <SkipForward
              className="size-5"
              aria-hidden="true"
              style={tertiary}
            />
          )
        )}
      </span>
      <span className="flex flex-wrap items-center justify-between gap-x-2 px-2 py-1.5">
        <span
          className="text-sm font-semibold tabular-nums"
          style={{ color: 'var(--color-text-primary)' }}
        >
          <span className="sr-only">Frame </span>
          {number}{' '}
        </span>
        <StateMark state={state} />
      </span>
    </button>
  );
}

function StateMark({ state }: { state: FrameState }) {
  const label = FRAME_STATES[state];
  if (state === 'saved' || state === 'downloaded') {
    const Icon = state === 'saved' ? Check : Download;
    return (
      <span style={secondary}>
        <Icon className="size-3.5" aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    <span
      className="flex items-center gap-1 text-xs font-medium"
      style={state === 'unsaved' ? errorColor : secondary}
    >
      {state === 'unsaved' && (
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      {label}
    </span>
  );
}

interface FrameDetailProps extends FramesCardProps {
  frame: RollFrame;
  onRenumber: (number: number) => Promise<void>;
}

function FrameDetail({
  frame,
  roll,
  state,
  onMoveOn,
  onRenumber,
}: FrameDetailProps) {
  const { number, file, scan, thumbnail } = frame;
  const { busy, inMemory, log, nextFrame, problem, notice } = state;
  const navigate = useNavigate();
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    section.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const working = busy !== null;
  // That one is up in the bed already.
  const held = number === inMemory;

  const invert = async () => {
    const document = await roll.openFrame(number);
    if (!document) return;
    offerScan(document);
    await navigate({ to: '/negative-inverter' });
  };

  return (
    <section
      ref={section}
      aria-label={`Frame ${number}`}
      className="scroll-mb-4 scroll-mt-24 space-y-3 rounded-xl border p-3"
      style={{ borderColor: 'var(--accent-sky-text)' }}
    >
      {!held && thumbnail && (
        <div
          className="flex h-[min(40vh,55vw,17rem)] items-center justify-center overflow-hidden rounded-lg"
          style={{ backgroundColor: 'rgba(var(--color-background-rgb), 0.3)' }}
        >
          <PixelCanvas
            pixels={thumbnail}
            className="size-full object-contain"
          />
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
          {describeFrame(frame, held)}
          {log &&
            ` ${describeLogFrame(log.frames.find((entry) => entry.number === number))}`}
        </p>
      </div>
      {problem && placeOfProblem(problem) === 'frame' && (
        <StatusAlert
          omitRole
          action="error"
          message={describeProblem(problem)}
        />
      )}
      {notice?.kind === 'renumbered' && notice.number === number && (
        <p className="break-words text-sm font-medium">
          {describeNotice(notice)}
        </p>
      )}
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
            onClick={() => {
              roll.goTo(number);
              onMoveOn();
            }}
          >
            {scan ? 'Scan it again next' : 'Scan it next'}
          </ActionButton>
        )}
      </div>
      <WrongNumber number={number} disabled={working} onChange={onRenumber} />
    </section>
  );
}

interface WrongNumberProps {
  number: number;
  disabled: boolean;
  onChange: (number: number) => Promise<void>;
}

/** Rarely needed, so the field waits behind a question. */
function WrongNumber({ number, disabled, onChange }: WrongNumberProps) {
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState(number);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="min-h-11 rounded text-sm underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]"
        style={secondary}
      >
        Wrong number?
      </button>
      {open && (
        <>
          <FrameNumberField
            label="Frame number"
            value={wanted}
            onChange={setWanted}
          />
          <ActionButton
            disabled={disabled || wanted === number}
            onClick={() => onChange(wanted)}
          >
            Change number
          </ActionButton>
        </>
      )}
    </div>
  );
}
