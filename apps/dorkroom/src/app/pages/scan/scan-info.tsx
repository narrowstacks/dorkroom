import { CalculatorCard } from '@dorkroom/ui/calculator';
import { Copy } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { ActionButton } from '../negative-inverter/controls';
import { textLinkClassName } from './text-link-class';

/** Lets the person at the computer open the scanner, and nobody else. */
const UDEV_RULE =
  'SUBSYSTEM=="usb", ATTR{idVendor}=="07b3", ATTR{idProduct}=="130d", TAG+="uaccess"';
const UDEV_FILE = '/etc/udev/rules.d/60-opticfilm-8200i.rules';

interface BeforeYouConnectProps {
  /** False when this browser cannot reach USB devices, as on a phone. */
  canUseUsb: boolean;
}

/** What each system needs before the browser can open the scanner. */
export function BeforeYouConnect({ canUseUsb }: BeforeYouConnectProps) {
  return (
    <CalculatorCard
      title={canUseUsb ? 'Before you connect' : 'On your computer'}
    >
      <dl className="space-y-3">
        <SetupStep title="Close SilverFast first">
          Only one program can use the scanner at a time. If a tab was closed
          during a scan, switch the scanner off and on first.
        </SetupStep>
        <SetupStep title="macOS and ChromeOS">
          Nothing to install. Use Chrome or Edge.
        </SetupStep>
        <SetupStep title="Windows">
          Chrome and Edge can only open a scanner that uses the WinUSB driver.
          Switch it once with the free tool{' '}
          <a
            href="https://zadig.akeo.ie"
            target="_blank"
            rel="noreferrer"
            className={textLinkClassName}
          >
            Zadig
          </a>
          . SilverFast will not see the scanner until you switch back.
        </SetupStep>
        <SetupStep title="Linux">
          Your user needs permission to open the scanner. Save this rule as{' '}
          <code className="break-all text-xs">{UDEV_FILE}</code>, restart the
          computer, then plug the scanner in.
          <UdevRule />
        </SetupStep>
      </dl>
    </CalculatorCard>
  );
}

function SetupStep({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt
        className="text-sm font-semibold"
        style={{ color: 'var(--color-text-primary)' }}
      >
        {title}
      </dt>
      <dd
        className="text-sm leading-relaxed"
        style={{ color: 'var(--color-text-secondary)' }}
      >
        {children}
      </dd>
    </div>
  );
}

function UdevRule() {
  const [label, setLabel] = useState('Copy rule');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(UDEV_RULE);
      setLabel('Rule copied');
    } catch {
      setLabel('Could not copy. Select the rule instead');
    }
  };
  return (
    <div className="mt-2 space-y-2">
      <pre
        className="select-all whitespace-pre-wrap break-all rounded-lg border p-3 text-xs"
        style={{
          color: 'var(--color-text-primary)',
          borderColor: 'var(--color-border-secondary)',
        }}
      >
        <code>{UDEV_RULE}</code>
      </pre>
      <ActionButton icon={Copy} onClick={copy}>
        {label}
      </ActionButton>
    </div>
  );
}

const NOTES = [
  {
    title: 'Why this exists',
    text: 'Plustek and SilverFast 9 still support the 8200i. The SilverFast 8 that came with it stops at macOS 12, and moving to version 9 is a paid upgrade. This page is another way to use the scanner you have.',
  },
  {
    title: 'Which scanners work',
    text: 'The first model is the original Plustek OpticFilm 8200i. Other models may look the same outside and need their own driver, so the page will not open them.',
  },
  {
    title: 'What you get',
    text: 'Every pixel the scanner sends, 16 bits per channel, with no sharpening or colour changes. Dust removal is a choice, and it is off until you turn it on.',
  },
  {
    title: 'Scanning a whole roll',
    text: 'Turn on Scan a whole roll once a scanner is connected. You still move the holder by hand, but each frame is saved and numbered for you. In Chrome and Edge, frames go straight into a folder that you choose, and files already there are never replaced. Elsewhere, each frame is a download.',
  },
  {
    title: 'Details in the files',
    text: 'The film, camera, ISO, date and notes go into each TIFF as standard tags that photo programs read. Open a film log exported from the Dorkroom iOS app to add the exposure, lens and time of each frame. Locations are left out unless you turn them on.',
  },
  {
    title: 'Privacy',
    text: 'The scanner talks to this tab and nothing else. Scans stay in memory until you save them or close the tab. What you type about a roll is kept in this browser only, film logs are read here, and nothing is uploaded.',
  },
] as const;

export function ScanInfo() {
  return (
    <CalculatorCard
      title="Good to know"
      className="mt-4 bg-surface-muted/80 md:mt-5"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        {NOTES.map(({ title, text }) => (
          <div key={title} className="space-y-1.5">
            <h3
              className="text-sm font-semibold"
              style={{ color: 'var(--color-text-primary)' }}
            >
              {title}
            </h3>
            <p
              className="text-sm leading-relaxed"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              {text}
            </p>
          </div>
        ))}
      </div>
    </CalculatorCard>
  );
}
