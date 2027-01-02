import { StatusAlert } from '@dorkroom/ui';
import {
  Download,
  FolderOpen,
  RotateCcw,
  Save,
  ScanLine,
  SkipForward,
} from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { ActionButton } from '../negative-inverter/controls';
import { FrameNumberField } from './frame-number-field';
import { describeLogFrame } from './roll-copy';
import {
  findFrame,
  freeNumberAfter,
  hasUnsaved,
  type RollSession,
  type RollSessionState,
} from './roll-session';
import { ScanBed } from './scan-bed';
import { adviseDuring, describeResolution } from './scan-copy';
import { CancelButton, JobPlate, SizePlate, UntriedNote } from './scan-panel';
import { type ScanJob, scannedShare } from './scan-session';

interface RollStageProps {
  roll: RollSession;
  state: RollSessionState;
  dpi: number;
  isDemo: boolean;
  job: ScanJob | null;
  /** The scan in memory, to look at between frames. */
  preview: ImageData | null;
  /** What went wrong last, in words. */
  problem: string | null;
  /** What the last step did, in words. */
  news: string | null;
  /** The one thing to do next, so that the keyboard can go to it. */
  actionRef: Ref<HTMLButtonElement>;
  onCancel: () => void;
  /** Takes the keyboard, and the eye, to that one thing. */
  onMoveOn: () => void;
}

const primary = { color: 'var(--color-text-primary)' };
const secondary = { color: 'var(--color-text-secondary)' };

/**
 * Scanning a roll, from the first frame to the last. The bed, one line of
 * words and the big button share a fixed height, so the button stays in one
 * place whether a frame is next, on the way or still to be saved: a longer
 * message takes its room from the bed.
 */
export function RollStage(props: RollStageProps) {
  const { state, dpi, job, preview, problem, actionRef } = props;
  const inTab = job ? null : state.inMemory;
  return (
    <>
      <div className="flex min-h-[min(46vh,24rem)] flex-col gap-3">
        <ScanBed
          fill
          dpi={dpi}
          active={job !== null}
          scanned={job ? scannedShare(job) : 0}
          picture={inTab === null ? null : preview}
        >
          {job ? (
            <JobPlate job={job} />
          ) : inTab === null ? (
            <SizePlate dpi={dpi} />
          ) : (
            <p className="font-semibold" style={primary}>
              {describeInTab(state, inTab)}
            </p>
          )}
        </ScanBed>
        <div className="flex min-h-11 flex-col justify-center">
          {problem ? (
            <StatusAlert omitRole action="error" message={problem} />
          ) : (
            <p className="break-words text-sm" style={secondary}>
              {describeStatus(props)}
            </p>
          )}
        </div>
      </div>
      <MainButton {...props} actionRef={actionRef} />
      <OtherSteps {...props} />
      <Surroundings {...props} />
    </>
  );
}

/** The plate on the scan in memory. */
function describeInTab({ frames, busy }: RollSessionState, number: number) {
  if (busy === 'saving' || busy === 'scanning') return `Saving frame ${number}`;
  switch (findFrame(frames, number)?.state) {
    case 'saved':
      return `Frame ${number} saved`;
    case 'downloaded':
      return `Frame ${number} downloaded`;
    default:
      return `Frame ${number} not saved`;
  }
}

/** The line between the bed and the button. */
function describeStatus({
  state,
  isDemo,
  job,
  news,
}: RollStageProps): ReactNode {
  const { busy, saveTo, nextFrame, inMemory } = state;
  if (job) return adviseDuring(job, isDemo);
  if (busy === 'saving' || busy === 'scanning') {
    return 'Leave this tab open until the file is written.';
  }
  if (hasUnsaved(state)) {
    return `Save frame ${inMemory} before you scan the next one. Only one scan fits in this tab.`;
  }
  if (news) return <span style={primary}>{news}</span>;
  if (!saveTo) {
    return 'Each frame is saved as soon as it is scanned. Choose a folder once for the whole roll. Files already in it are never replaced.';
  }
  return isDemo
    ? 'The demo returns the same recorded frame every time.'
    : `Move the holder to frame ${nextFrame} until it clicks into place, then scan.`;
}

/** The big button. Only its words and what it does change. */
function MainButton({ roll, state, job, actionRef, onMoveOn }: RollStageProps) {
  const { busy, saveTo, nextFrame, inMemory, frames } = state;
  const unsaved = hasUnsaved(state);
  const choose = async () => {
    await roll.chooseFolder();
    onMoveOn();
  };
  const step =
    job || busy === 'scanning' || busy === 'saving'
      ? {
          icon: job ? ScanLine : Save,
          label: `${job ? 'Scanning' : 'Saving'} frame ${inMemory}…`,
          onClick: roll.saveAgain,
        }
      : unsaved
        ? {
            icon: Save,
            label: `Try saving frame ${inMemory} again`,
            onClick: roll.saveAgain,
          }
        : saveTo
          ? {
              icon: ScanLine,
              label: `Scan frame ${nextFrame}${findFrame(frames, nextFrame)?.scan ? ' again' : ''}`,
              onClick: roll.scanNext,
            }
          : { icon: FolderOpen, label: 'Choose a folder', onClick: choose };
  return (
    <ActionButton
      ref={actionRef}
      variant="primary"
      icon={step.icon}
      disabled={busy !== null}
      onClick={step.onClick}
      className="min-h-14 w-full text-base"
    >
      {step.label}
    </ActionButton>
  );
}

/** What else can be done at this point, below the big button. */
function OtherSteps({ roll, state, job, onCancel, onMoveOn }: RollStageProps) {
  const { busy, saveTo, canPickFolder, nextFrame, frames, inMemory } = state;
  const working = busy !== null;
  const unsaved = hasUnsaved(state);
  const toDownloads = async () => {
    await roll.saveToDownloads();
    onMoveOn();
  };

  if (job) {
    return (
      <div className="flex min-h-11 justify-end">
        <CancelButton job={job} onCancel={onCancel} />
      </div>
    );
  }
  if (unsaved || !saveTo) {
    return (
      <div className="flex min-h-11 flex-wrap items-center gap-2">
        {unsaved && canPickFolder && !working && (
          <ActionButton
            icon={FolderOpen}
            onClick={async () => {
              await roll.chooseFolder();
              onMoveOn();
            }}
          >
            {saveTo === 'folder' ? 'Choose another folder' : 'Choose a folder'}
          </ActionButton>
        )}
        {saveTo !== 'downloads' && !working && (
          <>
            <ActionButton icon={Download} onClick={toDownloads}>
              Save to downloads instead
            </ActionButton>
            <p className="min-w-0 flex-1 basis-56 text-xs" style={secondary}>
              {DOWNLOAD_CAVEAT}
            </p>
          </>
        )}
      </div>
    );
  }
  const again = findFrame(frames, nextFrame)?.scan != null;
  const last =
    inMemory !== null && inMemory !== nextFrame && findFrame(frames, inMemory);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <FrameNumberField
        label="Next frame"
        value={nextFrame}
        onChange={roll.setNextFrame}
      />
      <div className="flex flex-1 basis-full flex-wrap gap-2 sm:basis-0 sm:justify-end">
        {last && (
          <ActionButton
            icon={RotateCcw}
            className="whitespace-nowrap"
            disabled={working}
            onClick={() => roll.scanAgain(last.number)}
          >
            Scan frame {last.number} again
          </ActionButton>
        )}
        <ActionButton
          icon={SkipForward}
          className="whitespace-nowrap"
          disabled={working}
          onClick={() => {
            if (again) roll.keepAndGoOn();
            else roll.skip();
            onMoveOn();
          }}
        >
          {again
            ? `Keep frame ${nextFrame}, go to ${freeNumberAfter(frames, nextFrame)}`
            : `Skip frame ${nextFrame}`}
        </ActionButton>
      </div>
    </div>
  );
}

const DOWNLOAD_CAVEAT =
  'Each frame is a download. If the browser asks to allow several downloads, allow them, or frames go missing.';

/** What holds for every frame: where files go, how large they are. */
function Surroundings({ roll, state, dpi, isDemo, onMoveOn }: RollStageProps) {
  const { saveTo, folder, busy, nextFrame, log, resumed } = state;
  const toFolder = saveTo === 'folder' && folder;
  return (
    <>
      {log && (
        <p className="text-sm" style={secondary}>
          Frame {nextFrame}.{' '}
          {describeLogFrame(
            log.frames.find(({ number }) => number === nextFrame)
          )}
        </p>
      )}
      {resumed && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-56 text-sm" style={secondary}>
            Frame {nextFrame} follows on from your last visit. The list of
            frames starts empty after a reload. Files already saved are where
            you put them.
          </p>
          <ActionButton
            disabled={busy !== null}
            onClick={() => {
              roll.startAtOne();
              onMoveOn();
            }}
          >
            Start at frame 1
          </ActionButton>
        </div>
      )}
      {!isDemo && <UntriedNote />}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-t pt-3.5"
        style={{ borderColor: 'var(--color-border-secondary)' }}
      >
        <p className="min-w-0 flex-1 basis-56 text-sm" style={secondary}>
          {toFolder && (
            <>
              Saving to the folder{' '}
              <span className="break-words font-medium" style={primary}>
                {folder.name}
              </span>
              .{' '}
            </>
          )}
          {saveTo === 'downloads' && `Saving to downloads. ${DOWNLOAD_CAVEAT} `}
          <span className="tabular-nums">
            {dpi} dpi, about {describeResolution(dpi).fileSize} each.
          </span>
        </p>
        {state.canPickFolder && saveTo && (
          <ActionButton
            icon={FolderOpen}
            disabled={busy !== null || hasUnsaved(state)}
            onClick={async () => {
              await roll.chooseFolder();
              onMoveOn();
            }}
          >
            {toFolder ? 'Change folder' : 'Choose a folder'}
          </ActionButton>
        )}
      </div>
    </>
  );
}
