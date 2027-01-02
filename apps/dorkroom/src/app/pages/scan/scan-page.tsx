import {
  getRouteAccent,
  getRouteIcon,
  StatusAlert,
  useBreakpoint,
} from '@dorkroom/ui';
import { CalculatorCard, CalculatorLayout } from '@dorkroom/ui/calculator';
import { useEffect, useReducer, useRef, useSyncExternalStore } from 'react';
import { ConnectPanel } from './connect-panel';
import { FramesCard } from './frames-card';
import { DustCard, ResolutionCard, ScannerCard } from './ready-cards';
import { ResultPanel } from './result-panel';
import { RollCard } from './roll-card';
import {
  describeNotice,
  describeProblem,
  namesNext,
  placeOfProblem,
} from './roll-copy';
import {
  hasUnsaved,
  type RollSession,
  rollSession,
  type RollSessionState,
} from './roll-session';
import { RollStage } from './roll-stage';
import {
  adviseDuring,
  describeDust,
  describeJob,
  OUTCOME_MESSAGES,
  PROBLEM_MESSAGES,
} from './scan-copy';
import { BeforeYouConnect, ScanInfo } from './scan-info';
import { ScanPanel } from './scan-panel';
import {
  type ScanJob,
  type ScanSession,
  scanSession,
  type ScanSessionState,
} from './scan-session';
import { useTabTitle } from './use-tab-title';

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

/** What the last step of a roll did, and what follows from it. */
function describeNews(
  { result }: ScanSessionState,
  { notice, nextFrame }: RollSessionState
) {
  if (!notice) return null;
  const isScan = notice.kind === 'saved' || notice.kind === 'downloaded';
  const dust = isScan && result?.document.image.dust;
  return [
    describeNotice(notice),
    dust && describeDust(dust),
    namesNext(notice) && `Next is frame ${nextFrame}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** How a scan ended. Said, not shown: the page itself shows the scan. */
function describeOutcome({ outcome, result }: ScanSessionState) {
  if (!outcome) return null;
  const dust = result?.document.image.dust;
  return [`${OUTCOME_MESSAGES[outcome]}.`, dust && describeDust(dust)]
    .filter(Boolean)
    .join(' ');
}

/** The advice is said as a scan starts and when it is cancelled. In between,
 *  each phase is only named. */
const announceJob = (job: ScanJob, isDemo: boolean) =>
  job.cancelling || job.progress.phase === 'starting'
    ? `${describeJob(job)}. ${adviseDuring(job, isDemo)}`
    : `${describeJob(job)}.`;

/** What the tab says while the page may be out of sight. */
function describeTab(
  job: ScanJob | null,
  { active, inMemory }: RollSessionState,
  unsaved: boolean
) {
  const what = active && inMemory !== null ? `frame ${inMemory}` : 'one frame';
  if (job) {
    const { fraction } = job.progress;
    return fraction === null || job.cancelling
      ? `${describeJob(job)}, ${what} - Dorkroom`
      : `${Math.round(fraction * 100)}%, ${what} - Dorkroom`;
  }
  return unsaved ? `Not saved: ${what} - Dorkroom` : null;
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
  const isRoll = rollState.active;
  const unsaved = isRoll && hasUnsaved(rollState);
  const source = (open ?? state.result)?.source ?? 'usb';
  const isDemo = source === 'demo';
  const isWide = useBreakpoint('md');
  useTabTitle(describeTab(job, rollState, unsaved && !rollState.busy));

  const scanProblem = state.problem && PROBLEM_MESSAGES[state.problem];
  const rollProblem =
    isRoll && rollState.problem ? describeProblem(rollState.problem) : null;
  // What belongs beside another part of the page is shown there.
  const stageProblem =
    scanProblem ??
    (rollState.problem && placeOfProblem(rollState.problem) === 'stage'
      ? rollProblem
      : null);
  const news = isRoll ? describeNews(state, rollState) : null;
  const onStage = isRoll && !result && (open !== null || unsaved);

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
    if (stage && stage.getBoundingClientRect().top < 0) showStage(stage);
    const active = document.activeElement;
    const isLost =
      !active ||
      active === document.body ||
      active === stage ||
      (active instanceof HTMLButtonElement && active.disabled);
    if (isLost) {
      // In a roll the next press should scan, or save, without a search.
      const action = step === 'scanning' ? null : rollActionRef.current;
      const target = action && !action.disabled ? action : stage;
      target?.focus({ preventScroll: true });
    }
  }, [step]);

  // Steps of a roll that leave the button they came from, such as skipping a
  // frame, ask for the same. They wait for the page to show their outcome.
  const [moves, moveOn] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    const stage = stageRef.current;
    if (moves === 0 || !stage) return;
    const action = rollActionRef.current;
    const { top } = stage.getBoundingClientRect();
    const bottom = (action ?? stage).getBoundingClientRect().bottom;
    if (top < 0 || bottom > window.innerHeight) showStage(stage);
    const target = action && !action.disabled ? action : stage;
    target.focus({ preventScroll: true });
  }, [moves]);

  const rollCard = (
    <RollCard
      roll={roll}
      state={rollState}
      source={source}
      collapsed={!isWide}
    />
  );
  // On a phone the card comes between the scan and its frames.
  const showsRollCard = open !== null || isRoll;

  return (
    <CalculatorLayout
      title="Dorkroom Scan"
      icon={getRouteIcon('/scan')}
      accentTone={getRouteAccent('/scan')}
      description="Scan film from your browser, without SilverFast. Works with the Plustek OpticFilm 8200i only, for now. Then invert the negative here, or save a 16-bit TIFF. Scans never leave this device."
      sidebar={
        open ? (
          <>
            {isWide && rollCard}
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
            {isWide && isRoll && rollCard}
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
            className={!isRoll && state.problem ? 'block space-y-2' : 'sr-only'}
          >
            {isRoll ? (
              job ? (
                announceJob(job, isDemo)
              ) : rollState.busy === 'scanning' ||
                rollState.busy === 'saving' ? null : (
                [
                  scanProblem,
                  rollProblem,
                  news ?? (rollProblem ? null : describeOutcome(state)),
                ]
                  .filter(Boolean)
                  .join(' ')
              )
            ) : scanProblem ? (
              <StatusAlert
                omitRole
                action={state.problem === 'picker-closed' ? 'warning' : 'error'}
                message={scanProblem}
              />
            ) : job ? (
              announceJob(job, isDemo)
            ) : (
              describeOutcome(state)
            )}
          </output>
          {/* The stage of a roll shows these right above its button. */}
          {isRoll && !onStage && stageProblem && (
            <StatusAlert
              omitRole
              action={state.problem === 'picker-closed' ? 'warning' : 'error'}
              message={stageProblem}
            />
          )}
          {isRoll && !onStage && news && (
            <p
              className="break-words text-sm font-medium"
              style={{ color: 'var(--color-text-primary)' }}
            >
              {news}
            </p>
          )}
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
          ) : onStage ? (
            <RollStage
              roll={roll}
              state={rollState}
              dpi={dpi}
              isDemo={isDemo}
              job={job}
              preview={state.result?.preview ?? null}
              problem={stageProblem}
              news={news}
              actionRef={rollActionRef}
              onCancel={session.cancel}
              onMoveOn={moveOn}
            />
          ) : open ? (
            <ScanPanel
              dpi={dpi}
              isDemo={isDemo}
              job={job}
              onScan={session.scan}
              onCancel={session.cancel}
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
      {!isWide && showsRollCard && rollCard}
      {isRoll && <FramesCard roll={roll} state={rollState} onMoveOn={moveOn} />}
    </CalculatorLayout>
  );
}

function showStage(stage: HTMLElement) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  stage.scrollIntoView({
    block: 'start',
    behavior: still ? 'auto' : 'smooth',
  });
}
