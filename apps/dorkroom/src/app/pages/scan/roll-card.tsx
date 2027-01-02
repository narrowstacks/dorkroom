import { Select, TextInput, ToggleSwitch } from '@dorkroom/ui';
import { CalculatorCard } from '@dorkroom/ui/calculator';
import { FileText, X } from 'lucide-react';
import { type ChangeEvent, useId, useRef } from 'react';
import { hasPlaces } from '../../lib/scan/film-log';
import { parseIso } from '../../lib/scan/photo-tags';
import { ActionButton } from '../negative-inverter/controls';
import { FrameNumberField } from './frame-number-field';
import type { RollSession, RollSessionState } from './roll-session';

interface RollCardProps {
  roll: RollSession;
  state: RollSessionState;
}

const secondary = { color: 'var(--color-text-secondary)' };
const tertiary = { color: 'var(--color-text-tertiary)' };

const fieldClassName =
  'w-full rounded-lg border border-[color:var(--color-border-secondary)] bg-[color:var(--color-surface-muted)] px-3 py-2 text-[color:var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]';

/** Turns scanning a roll on, and holds what its files should say. */
export function RollCard({ roll, state }: RollCardProps) {
  const { active, card, busy, frames, nextFrame } = state;
  const id = useId();
  const badIso = card.iso.trim() !== '' && parseIso(card.iso) === undefined;
  return (
    <CalculatorCard title="Roll">
      <fieldset disabled={busy !== null}>
        <legend className="sr-only">Roll</legend>
        <ToggleSwitch
          label="Scan a whole roll"
          value={active}
          onValueChange={roll.setActive}
        />
      </fieldset>
      {active ? (
        <>
          <p className="text-sm" style={secondary}>
            All optional. The film names the files, and the rest is written into
            them. Changes apply to the next frame you save. Kept in this browser
            only.
          </p>
          <TextInput
            label="Film"
            value={card.film}
            placeholder="Portra 400"
            onValueChange={(film) => roll.setCard({ film })}
          />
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
      ) : (
        <p className="text-sm" style={secondary}>
          Saves each frame as soon as it is scanned, names the files by frame
          number, and gets ready for the next one.
        </p>
      )}
    </CalculatorCard>
  );
}

/** A film log from the iOS app, to fill the card and match the frames. */
function FilmLog({ roll, state }: RollCardProps) {
  const { log, logRolls, includeLocation } = state;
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
      {log ? (
        <>
          {logRolls.length > 1 && (
            <Select
              label="Roll in the log"
              selectedValue={log.id}
              onValueChange={roll.chooseLogRoll}
              items={logRolls.map(({ id, label }) => ({ value: id, label }))}
            />
          )}
          <p className="text-sm" style={secondary}>
            {log.frames.length === 0
              ? 'This roll has no frames in the log, so only the card was filled in.'
              : `Matches by frame number: ${log.frames.length} in the log, from ${log.frames[0].number} to ${log.frames[log.frames.length - 1].number}. Exposure, lens and time go into each file.`}
          </p>
          {hasPlaces(log) && (
            <>
              <ToggleSwitch
                label="Write locations into files"
                value={includeLocation}
                onValueChange={roll.setIncludeLocation}
              />
              <p className="text-xs" style={tertiary}>
                Off, files say nothing about where a frame was taken. On, anyone
                you send a file to can see the place. Notes are always written.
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
