import { getRouteAccent, getRouteIcon, StatusAlert } from '@dorkroom/ui';
import { CalculatorCard, CalculatorLayout } from '@dorkroom/ui/calculator';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { ConnectPanel } from './connect-panel';
import { DustCard, ResolutionCard, ScannerCard } from './ready-cards';
import { ResultPanel } from './result-panel';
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
  type ScanSession,
  scanSession,
  type ScanSessionState,
} from './scan-session';

type Step = 'connect' | 'ready' | 'scanning' | 'result';

function stepOf({ open, job, result }: ScanSessionState): Step {
  if (job) return 'scanning';
  if (result) return 'result';
  return open ? 'ready' : 'connect';
}

const STEP_TITLES = {
  connect: 'Connect your scanner',
  ready: 'Ready to scan',
  scanning: 'Scan in progress',
  result: 'Your scan',
} satisfies Record<Step, string>;

/** Said, not shown: the page itself shows a finished scan. */
function describeOutcome({ outcome, result }: ScanSessionState) {
  if (!outcome) return null;
  const dust = result?.document.image.dust;
  const message = OUTCOME_MESSAGES[outcome];
  return dust ? `${message}. ${describeDust(dust)}` : message;
}

interface ScanPageProps {
  /** Tests pass their own. */
  session?: ScanSession;
  /** Whether this browser can reach USB devices. */
  canUseUsb?: boolean;
}

export default function ScanPage({
  session = scanSession,
  canUseUsb = 'usb' in navigator,
}: ScanPageProps) {
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const { open, job, result, dpi } = state;
  const step = stepOf(state);
  const isDemo = (open ?? result)?.source === 'demo';

  // Each step replaces the button that led to it. Move keyboard focus to the
  // new step rather than letting it fall back to the top of the page, and
  // bring the step back into view when it starts above it.
  const stageRef = useRef<HTMLFieldSetElement>(null);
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
    if (!active || active === document.body) {
      stage?.focus({ preventScroll: true });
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
          <BeforeYouConnect canUseUsb={canUseUsb} />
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
          <output className={state.problem ? 'block' : 'sr-only'}>
            {state.problem ? (
              <StatusAlert
                omitRole
                action={state.problem === 'picker-closed' ? 'warning' : 'error'}
                message={PROBLEM_MESSAGES[state.problem]}
              />
            ) : job ? (
              `${describeJob(job)}. ${adviseDuring(job, isDemo)}`
            ) : (
              describeOutcome(state)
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
    </CalculatorLayout>
  );
}
