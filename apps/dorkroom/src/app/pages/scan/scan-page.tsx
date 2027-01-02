import { getRouteAccent, getRouteIcon, LiveStatusAlert } from '@dorkroom/ui';
import { CalculatorCard, CalculatorLayout } from '@dorkroom/ui/calculator';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { ConnectPanel } from './connect-panel';
import { DustCard, ResolutionCard, ScannerCard } from './ready-cards';
import { ResultPanel } from './result-panel';
import { PROBLEM_MESSAGES } from './scan-copy';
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
  // new step rather than letting it fall back to the top of the page.
  const stageRef = useRef<HTMLDivElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    const active = document.activeElement;
    if (!active || active === document.body) {
      stageRef.current?.focus({ preventScroll: true });
    }
  }, [step]);

  return (
    <CalculatorLayout
      title="Dorkroom Scan"
      icon={getRouteIcon('/scan')}
      accentTone={getRouteAccent('/scan')}
      description="Run a USB film scanner from this browser tab, then invert the negative or save a 16-bit TIFF. The first model is the Plustek OpticFilm 8200i. Scans never leave this device."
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
          <BeforeYouConnect />
        )
      }
      footer={<ScanInfo />}
    >
      <div
        ref={stageRef}
        tabIndex={-1}
        className="rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
      >
        <CalculatorCard title={STEP_TITLES[step]}>
          <LiveStatusAlert
            action={state.problem === 'picker-closed' ? 'warning' : 'error'}
            message={state.problem && PROBLEM_MESSAGES[state.problem]}
          />
          {isDemo && (
            <p
              className="rounded-xl border px-3 py-2 text-sm"
              style={{
                color: 'var(--color-text-secondary)',
                borderColor: 'var(--accent-sky-border)',
              }}
            >
              Demo. This replays a recording of a real scan through the scanner
              driver, and no scanner is connected. Recorded by{' '}
              <a
                href="https://github.com/jboneng/pyopticfilm_captures"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)]"
              >
                jboneng
              </a>
              , GPL-3.0-or-later.
            </p>
          )}
          {job ? (
            <ScanPanel dpi={dpi} job={job} onCancel={session.cancel} />
          ) : result ? (
            <ResultPanel
              result={result}
              onScanAnother={session.clearResult}
              canScan={open !== null}
              rotating={state.rotating}
              onRotate={session.rotate}
            />
          ) : open ? (
            <ScanPanel dpi={dpi} job={null} onScan={session.scan} />
          ) : (
            <ConnectPanel
              connecting={state.connecting}
              canUseUsb={canUseUsb}
              onConnect={session.connect}
            />
          )}
        </CalculatorCard>
      </div>
    </CalculatorLayout>
  );
}
