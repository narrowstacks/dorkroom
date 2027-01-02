import { cn, getRouteAccent, getRouteIcon, StatusAlert } from '@dorkroom/ui';
import { CalculatorCard, CalculatorLayout } from '@dorkroom/ui/calculator';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { ConnectPanel } from './connect-panel';
import { FramesCard } from './frames-card';
import { DustCard, ResolutionCard, ScannerCard } from './ready-cards';
import { ResultPanel } from './result-panel';
import { RollCard } from './roll-card';
import { RollReady } from './roll-ready';
import {
  hasUnsaved,
  type RollSession,
  rollSession,
  type RollSessionState,
} from './roll-session';
import {
  adviseDuring,
  describeDust,
  describeJob,
  describeNotice,
  OUTCOME_MESSAGES,
  PROBLEM_MESSAGES,
  ROLL_PROBLEMS,
} from './scan-copy';
import { BeforeYouConnect, ScanInfo } from './scan-info';
import { ScanPanel, SingleScan } from './scan-panel';
import {
  type ScanSession,
  scanSession,
  type ScanSessionState,
} from './scan-session';

type Step = 'connect' | 'ready' | 'scanning' | 'saving' | 'unsaved' | 'result';

/** The scan to show by itself. Those of a roll are in its list of frames. */
const singleResult = (
  { result }: ScanSessionState,
  { active, inMemory }: RollSessionState
) => (active && inMemory !== null ? null : result);

function stepOf(state: ScanSessionState, roll: RollSessionState): Step {
  if (state.job) return 'scanning';
  if (singleResult(state, roll)) return 'result';
  if (roll.active && (roll.busy === 'scanning' || roll.busy === 'saving')) {
    return 'saving';
  }
  if (roll.active && hasUnsaved(roll)) return 'unsaved';
  return state.open ? 'ready' : 'connect';
}

const STEP_TITLES = {
  connect: 'Connect your scanner',
  ready: 'Ready to scan',
  scanning: 'Scan in progress',
  saving: 'One moment',
  unsaved: 'Save this frame',
  result: 'Your scan',
} satisfies Record<Step, string>;

/** Said, not shown: the page itself shows a finished scan. */
function describeOutcome(
  { outcome, result }: ScanSessionState,
  { active, notice, nextFrame }: RollSessionState
) {
  const dust = result?.document.image.dust;
  const done =
    active && notice
      ? describeNotice(notice)
      : outcome && `${OUTCOME_MESSAGES[outcome]}.`;
  if (!done) return null;
  const saved = notice?.kind === 'saved' || notice?.kind === 'downloaded';
  return [
    done,
    dust && describeDust(dust),
    active && saved && `Next is frame ${nextFrame}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

interface ScanPageProps {
  /** Tests pass their own. */
  session?: ScanSession;
  /** The roll that sits on top of `session`. */
  roll?: RollSession;
  /** Whether this browser can reach USB devices. */
  canUseUsb?: boolean;
}

export default function ScanPage({
  session = scanSession,
  roll = rollSession,
  canUseUsb = 'usb' in navigator,
}: ScanPageProps) {
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const rollState = useSyncExternalStore(roll.subscribe, roll.getState);
  const { open, job, dpi } = state;
  const result = singleResult(state, rollState);
  const step = stepOf(state, rollState);
  const rollProblem = rollState.active ? rollState.problem : null;
  const rollNotice = rollState.active && !job ? rollState.notice : null;
  const unsaved = rollState.active && hasUnsaved(rollState);
  const isDemo = (open ?? state.result)?.source === 'demo';

  // Each step replaces the button that led to it. Move keyboard focus to the
  // new step rather than letting it fall back to the top of the page, and
  // bring the step back into view when it starts above it.
  const stageRef = useRef<HTMLFieldSetElement>(null);
  const rollActionRef = useRef<HTMLButtonElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    const stage = stageRef.current;
    if (stage && stage.getBoundingClientRect().top < 0) {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      stage.scrollIntoView({
        block: 'start',
        behavior: still ? 'auto' : 'smooth',
      });
    }
    const active = document.activeElement;
    if (!active || active === document.body || active === stage) {
      // In a roll the next press should scan, or save, without a search.
      const action = step === 'scanning' ? null : rollActionRef.current;
      const target = action && !action.disabled ? action : stage;
      target?.focus({ preventScroll: true });
    }
  }, [step]);

  return (
    <CalculatorLayout
      title="Dorkroom Scan"
      icon={getRouteIcon('/scan')}
      accentTone={getRouteAccent('/scan')}
      description="Scan film from your browser, without SilverFast. Works with the Plustek OpticFilm 8200i only, for now. Then invert the negative here, or save a 16-bit TIFF. Scans never leave this device."
      sidebar={
        open ? (
          <>
            <RollCard roll={roll} state={rollState} />
            <ResolutionCard
              resolutions={open.scanner.model.resolutions}
              dpi={dpi}
              disabled={job !== null}
              onChange={session.setDpi}
            />
            {open.scanner.model.infrared && !job && (
              <DustCard
                value={state.cleanDust}
                onChange={session.setCleanDust}
              />
            )}
            <ScannerCard
              name={open.scanner.model.name}
              isDemo={open.source === 'demo'}
              disabled={job !== null}
              onDisconnect={session.disconnect}
            />
          </>
        ) : (
          <>
            {rollState.active && <RollCard roll={roll} state={rollState} />}
            <BeforeYouConnect canUseUsb={canUseUsb} />
          </>
        )
      }
      footer={<ScanInfo />}
    >
      <fieldset
        ref={stageRef}
        aria-label={STEP_TITLES[step]}
        tabIndex={-1}
        className="min-w-0 scroll-mt-24 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
      >
        <CalculatorCard title={STEP_TITLES[step]}>
          {/* The page's one live region, mounted from the start so that
              screen readers hear every change. */}
          <output
            className={cn(
              'space-y-2',
              state.problem || rollProblem || rollNotice ? 'block' : 'sr-only'
            )}
          >
            {state.problem && (
              <StatusAlert
                omitRole
                action={state.problem === 'picker-closed' ? 'warning' : 'error'}
                message={PROBLEM_MESSAGES[state.problem]}
              />
            )}
            {rollProblem && (
              <StatusAlert
                omitRole
                action="error"
                message={ROLL_PROBLEMS[rollProblem]}
              />
            )}
            {job
              ? `${describeJob(job)}. ${adviseDuring(job, isDemo)}`
              : !state.problem &&
                !rollProblem && (
                  <p
                    className="break-words text-sm font-medium"
                    style={{ color: 'var(--color-text-primary)' }}
                  >
                    {describeOutcome(state, rollState)}
                  </p>
                )}
          </output>
          {isDemo && (
            <p
              className="text-sm"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              Demo: a recorded scan, no scanner connected.
            </p>
          )}
          {result ? (
            <ResultPanel
              result={result}
              onScanAnother={session.clearResult}
              canScan={open !== null}
              rotating={state.rotating}
              onRotate={session.rotate}
            />
          ) : open ? (
            <ScanPanel
              dpi={dpi}
              isDemo={isDemo}
              job={job}
              frame={
                rollState.active
                  ? ((rollState.busy || unsaved ? rollState.inMemory : null) ??
                    rollState.nextFrame)
                  : undefined
              }
              onCancel={session.cancel}
            >
              {rollState.active ? (
                <RollReady
                  roll={roll}
                  state={rollState}
                  isDemo={isDemo}
                  actionRef={rollActionRef}
                />
              ) : (
                <SingleScan isDemo={isDemo} onScan={session.scan} />
              )}
            </ScanPanel>
          ) : unsaved ? (
            <RollReady
              roll={roll}
              state={rollState}
              isDemo={isDemo}
              actionRef={rollActionRef}
            />
          ) : (
            <ConnectPanel
              connecting={state.connecting}
              canUseUsb={canUseUsb}
              onConnect={session.connect}
            />
          )}
        </CalculatorCard>
      </fieldset>
      {rollState.active && (
        <FramesCard
          roll={roll}
          state={rollState}
          preview={state.result?.preview ?? null}
        />
      )}
    </CalculatorLayout>
  );
}
