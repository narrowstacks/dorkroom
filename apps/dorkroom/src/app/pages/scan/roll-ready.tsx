import {
  Download,
  FolderOpen,
  Save,
  ScanLine,
  SkipForward,
} from 'lucide-react';
import type { Ref } from 'react';
import { ActionButton } from '../negative-inverter/controls';
import { FrameNumberField } from './frame-number-field';
import {
  findFrame,
  hasUnsaved,
  type RollSession,
  type RollSessionState,
} from './roll-session';
import { describeLogFrame } from './scan-copy';
import { UntriedNote } from './scan-panel';

interface RollReadyProps {
  roll: RollSession;
  state: RollSessionState;
  isDemo: boolean;
  /** The one thing to do next, so that the keyboard can go to it. */
  actionRef: Ref<HTMLButtonElement>;
}

const secondary = { color: 'var(--color-text-secondary)' };
const bigButton = 'min-h-14 w-full text-base';

/** Between two frames of a roll: one big button, and what it will scan. */
export function RollReady({ roll, state, isDemo, actionRef }: RollReadyProps) {
  const { nextFrame, frames, busy, saveTo, log } = state;

  if (hasUnsaved(state)) return <UnsavedScan {...{ roll, state, actionRef }} />;
  if (!saveTo) {
    return (
      <>
        <p className="text-sm" style={secondary}>
          Each frame is saved as soon as it is scanned. Choose a folder once,
          and every frame of the roll goes there. Files already in it are never
          replaced.
        </p>
        <ActionButton
          ref={actionRef}
          variant="primary"
          icon={FolderOpen}
          onClick={roll.chooseFolder}
          className={bigButton}
        >
          Choose a folder
        </ActionButton>
        <ActionButton
          icon={Download}
          onClick={roll.saveToDownloads}
          className="w-full"
        >
          Save to downloads instead
        </ActionButton>
      </>
    );
  }

  const again = findFrame(frames, nextFrame)?.scan != null;
  const working = busy !== null;
  return (
    <>
      <p className="text-sm" style={secondary}>
        {isDemo
          ? 'The demo returns the same recorded frame every time.'
          : `Move the holder to frame ${nextFrame} until it clicks into place, then scan.`}
        {log &&
          ` ${describeLogFrame(log.frames.find(({ number }) => number === nextFrame))}`}
      </p>
      {!isDemo && <UntriedNote />}
      <ActionButton
        ref={actionRef}
        variant="primary"
        icon={ScanLine}
        disabled={working}
        onClick={roll.scanNext}
        className={bigButton}
      >
        {busy === 'saving' || busy === 'scanning'
          ? 'Saving…'
          : `Scan frame ${nextFrame}${again ? ' again' : ''}`}
      </ActionButton>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FrameNumberField
          label="Next frame"
          value={nextFrame}
          onChange={roll.setNextFrame}
        />
        <ActionButton
          icon={SkipForward}
          disabled={working}
          onClick={again ? roll.keepAndGoOn : roll.skip}
        >
          {again ? 'Keep it and go on' : `Skip frame ${nextFrame}`}
        </ActionButton>
      </div>
      <SaveTarget roll={roll} state={state} />
    </>
  );
}

/** Where frames go, and the way to change it. */
function SaveTarget({ roll, state }: Pick<RollReadyProps, 'roll' | 'state'>) {
  const { saveTo, folder, busy } = state;
  const toFolder = saveTo === 'folder' && folder;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-t pt-3.5"
      style={{ borderColor: 'var(--color-border-secondary)' }}
    >
      <p className="min-w-0 flex-1 basis-56 text-sm" style={secondary}>
        {toFolder ? (
          <>
            Saving to the folder{' '}
            <span
              className="break-words font-medium"
              style={{ color: 'var(--color-text-primary)' }}
            >
              {folder.name}
            </span>
            .
          </>
        ) : (
          'Saving to your downloads. If the browser asks to allow several downloads, allow them, or frames go missing.'
        )}
      </p>
      {state.canPickFolder && (
        <ActionButton
          icon={FolderOpen}
          disabled={busy !== null}
          onClick={roll.chooseFolder}
        >
          {toFolder ? 'Change folder' : 'Choose a folder'}
        </ActionButton>
      )}
    </div>
  );
}

/** A scan that has no file yet comes first: the next would replace it. */
function UnsavedScan({
  roll,
  state: { inMemory, busy, canPickFolder, saveTo },
  actionRef,
}: Omit<RollReadyProps, 'isDemo'>) {
  const working = busy !== null;
  return (
    <>
      <p className="text-sm" style={secondary}>
        {working
          ? 'Leave this tab open until the file is written.'
          : `Save frame ${inMemory} before you scan the next one. Only one scan fits in this tab.`}
      </p>
      <ActionButton
        ref={actionRef}
        variant="primary"
        icon={Save}
        disabled={working}
        onClick={roll.saveAgain}
        className={bigButton}
      >
        {working ? `Saving frame ${inMemory}…` : `Save frame ${inMemory} again`}
      </ActionButton>
      {!working && (
        <div className="flex flex-col gap-2 sm:flex-row">
          {canPickFolder && (
            <ActionButton icon={FolderOpen} onClick={roll.chooseFolder}>
              Choose another folder
            </ActionButton>
          )}
          {saveTo === 'folder' && (
            <ActionButton icon={Download} onClick={roll.saveToDownloads}>
              Save to downloads instead
            </ActionButton>
          )}
        </div>
      )}
    </>
  );
}
