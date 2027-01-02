import { Select, StatusAlert, TextInput, ToggleSwitch } from '@dorkroom/ui';
import { CalculatorCard } from '@dorkroom/ui/calculator';
import { FileText, Pencil, X } from 'lucide-react';
import { type ChangeEvent, useId, useRef, useState } from 'react';
import { hasPlaces } from '../../lib/scan/film-log';
import { parseIso } from '../../lib/scan/photo-tags';
import { ActionButton } from '../negative-inverter/controls';
import { FrameNumberField } from './frame-number-field';
import { describeProblem, placeOfProblem } from './roll-copy';
import {
  hasUnsaved,
  type RollSession,
  type RollSessionState,
  scanFileStem,
} from './roll-session';
import type { ScannerSource } from './scan-session';

interface RollCardProps {
  roll: RollSession;
  state: RollSessionState;
  /** Where the next scan comes from, which its file name says for a demo. */
  source: ScannerSource;
  /** Keeps the fields behind one line and an Edit button. */
  collapsed: boolean;
}

const secondary = { color: 'var(--color-text-secondary)' };
const tertiary = { color: 'var(--color-text-tertiary)' };

const fieldClassName =
  'w-full rounded-lg border border-[color:var(--color-border-secondary)] bg-[color:var(--color-surface-muted)] px-3 py-2 text-[color:var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]';

/** The card in one line. */
function summariseCard({ card, log, includeLocation }: RollSessionState) {
  const iso = card.iso.trim();
  return (
    [
      card.film.trim(),
      card.camera.trim(),
      iso && `ISO ${iso}`,
      card.date,
      log && 'film log open',
      includeLocation && 'locations on',
    ]
      .filter(Boolean)
      .join(', ') || 'No film or camera yet'
  );
}

/** Turns scanning a roll on, and holds what its files should say. */
export function RollCard({ roll, state, source, collapsed }: RollCardProps) {
  const { active, busy, inMemory } = state;
  const [editing, setEditing] = useState(false);
  const unsaved = hasUnsaved(state);
  return (
    <CalculatorCard title="Roll">
      <fieldset
        disabled={busy !== null || unsaved}
        className="space-y-1.5 disabled:opacity-60"
      >
        <legend className="sr-only">Roll</legend>
        <ToggleSwitch
          label="Scan a whole roll"
          value={active}
          onValueChange={roll.setActive}
        />
      </fieldset>
      {unsaved && !busy && (
        <p className="text-sm" style={secondary}>
          Save frame {inMemory} first.
        </p>
      )}
      {!active && (
        <p className="text-sm" style={secondary}>
          Saves each frame as soon as it is scanned, names the files by frame
          number, and gets ready for the next one.
        </p>
      )}
      {active && collapsed && (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 break-words text-sm" style={secondary}>
            {summariseCard(state)}
          </p>
          <ActionButton
            icon={editing ? undefined : Pencil}
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Done' : 'Edit'}
          </ActionButton>
        </div>
      )}
      {active && (editing || !collapsed) && (
        <fieldset
          // What goes into the files must not change while they are written.
          disabled={busy === 'rewriting'}
          className="flex min-w-0 flex-col gap-3.5 disabled:opacity-60"
        >
          <legend className="sr-only">Roll details</legend>
          <RollFields roll={roll} state={state} source={source} />
        </fieldset>
      )}
    </CalculatorCard>
  );
}

function RollFields({ roll, state, source }: Omit<RollCardProps, 'collapsed'>) {
  const { card, busy, frames, nextFrame } = state;
  const id = useId();
  const badIso = card.iso.trim() !== '' && parseIso(card.iso) === undefined;
  return (
    <>
      <p className="text-sm" style={secondary}>
        All optional. The details are written into the files. Changes apply to
        the next frame you save. Kept in this browser only.
      </p>
      <TextInput
        label="Film"
        value={card.film}
        placeholder="Portra 400"
        onValueChange={(film) => roll.setCard({ film })}
      />
      <p className="break-words text-xs" style={tertiary}>
        The next file is {scanFileStem(source, card.film, nextFrame)}.tif
      </p>
      <TextInput
        label="Camera"
        value={card.camera}
        placeholder="Nikon FM2"
        onValueChange={(camera) => roll.setCard({ camera })}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextInput
          label="ISO"
          inputMode="numeric"
          value={card.iso}
          placeholder="400"
          onValueChange={(iso) => roll.setCard({ iso })}
        />
        <div className="space-y-2">
          <label
            htmlFor={`${id}-date`}
            className="block text-sm font-medium"
            style={secondary}
          >
            Date
          </label>
          <input
            id={`${id}-date`}
            type="date"
            value={card.date}
            onChange={(event) => roll.setCard({ date: event.target.value })}
            className={fieldClassName}
          />
        </div>
      </div>
      {badIso && (
        <p className="text-sm" style={secondary}>
          The ISO is not a whole number, so it is left out of the files.
        </p>
      )}
      <div className="space-y-2">
        <label
          htmlFor={`${id}-notes`}
          className="block text-sm font-medium"
          style={secondary}
        >
          Notes
        </label>
        <textarea
          id={`${id}-notes`}
          rows={2}
          value={card.notes}
          onChange={(event) => roll.setCard({ notes: event.target.value })}
          className={fieldClassName}
        />
      </div>
      {frames.length === 0 && !busy && (
        <FrameNumberField
          label="Starting frame"
          value={nextFrame}
          onChange={roll.setNextFrame}
        />
      )}
      <FilmLog roll={roll} state={state} />
    </>
  );
}

/** A film log from the iOS app, to fill the card and match the frames. */
function FilmLog({ roll, state }: Pick<RollCardProps, 'roll' | 'state'>) {
  const { log, logRolls, includeLocation, frames, problem } = state;
  const input = useRef<HTMLInputElement>(null);
  const open = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So that choosing the same file again counts as a change.
    event.target.value = '';
    if (file) void roll.openLog(file);
  };
  return (
    <div
      className="space-y-3 border-t pt-3.5"
      style={{ borderColor: 'var(--color-border-secondary)' }}
    >
      <h3
        className="text-sm font-semibold"
        style={{ color: 'var(--color-text-primary)' }}
      >
        Film log
      </h3>
      {logRolls.length > 0 ? (
        <>
          {logRolls.length > 1 && (
            <Select
              label="Roll in the log"
              placeholder="Choose a roll"
              selectedValue={log?.id ?? ''}
              onValueChange={roll.chooseLogRoll}
              items={logRolls.map(({ id, label }) => ({ value: id, label }))}
            />
          )}
          {log && (
            <p className="text-sm" style={secondary}>
              {log.frames.length === 0
                ? 'This roll has no frames in the log, so only the card was filled in.'
                : `Matches by frame number: ${log.frames.length} in the log, from ${log.frames[0].number} to ${log.frames[log.frames.length - 1].number}. Exposure, lens and time go into each file.${log.hasTimeZones ? '' : " Times are in this computer's time zone, as the log has none."}`}
            </p>
          )}
          {log && hasPlaces(log) && (
            <>
              <ToggleSwitch
                label="Write locations into files"
                value={includeLocation}
                onValueChange={roll.setIncludeLocation}
              />
              <p className="text-xs" style={tertiary}>
                Off, files say nothing about where a frame was taken. On, anyone
                you send a file to can see the place. Notes are always written.
                {frames.some(({ file }) => file) &&
                  ' Files already saved stay as they are until you choose Write details into saved files.'}
              </p>
            </>
          )}
          <ActionButton icon={X} onClick={roll.closeLog}>
            Close film log
          </ActionButton>
        </>
      ) : (
        <>
          <p className="text-sm" style={secondary}>
            Open a JSON or CSV export from the Dorkroom iOS app to fill this
            card and give each frame its exposure. It is read here and never
            uploaded.
          </p>
          <ActionButton icon={FileText} onClick={() => input.current?.click()}>
            Open film log
          </ActionButton>
          {problem && placeOfProblem(problem) === 'log' && (
            <StatusAlert
              omitRole
              action="error"
              message={describeProblem(problem)}
            />
          )}
        </>
      )}
      <input
        ref={input}
        type="file"
        accept=".json,.csv,.txt,application/json,text/csv,text/plain"
        aria-label="Choose a film log"
        className="hidden"
        onChange={open}
      />
    </div>
  );
}
