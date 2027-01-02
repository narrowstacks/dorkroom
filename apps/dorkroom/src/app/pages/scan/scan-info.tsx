import { CalculatorCard } from '@dorkroom/ui/calculator';

const SETUP = [
  {
    system: 'macOS and ChromeOS',
    text: 'Nothing to install. Use Chrome or Edge.',
  },
  {
    system: 'Windows',
    text: 'Chrome and Edge can only open a scanner that uses the WinUSB driver. Switch it once with the free tool Zadig. SilverFast will not see the scanner until you switch back.',
  },
  {
    system: 'Linux',
    text: 'Your user needs permission to open the scanner. Add a udev rule for USB 07b3:130d.',
  },
] as const;

/** What each system needs before the browser can open the scanner. */
export function BeforeYouConnect() {
  return (
    <CalculatorCard title="Before you connect">
      <dl className="space-y-3">
        {SETUP.map(({ system, text }) => (
          <div key={system}>
            <dt
              className="text-sm font-semibold"
              style={{ color: 'var(--color-text-primary)' }}
            >
              {system}
            </dt>
            <dd
              className="text-sm leading-relaxed"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              {text}
            </dd>
          </div>
        ))}
      </dl>
      <p
        className="text-sm leading-relaxed"
        style={{ color: 'var(--color-text-secondary)' }}
      >
        Close SilverFast first. Only one program can use the scanner at a time.
      </p>
    </CalculatorCard>
  );
}

const NOTES = [
  {
    title: 'Which scanners work',
    text: 'The first model is the original Plustek OpticFilm 8200i. Other models may look the same outside and need their own driver, so the page will not open them.',
  },
  {
    title: 'Why this exists',
    text: 'Plustek and SilverFast 9 still support the 8200i. The SilverFast 8 that came with it stops at macOS 12, and moving to version 9 is a paid upgrade. This page is another way to use the scanner you have.',
  },
  {
    title: 'What you get',
    text: 'Every pixel the scanner sends, 16 bits per channel, with no sharpening or colour changes. Dust removal is a choice, and it is off until you turn it on.',
  },
  {
    title: 'Privacy',
    text: 'The scanner talks to this tab and nothing else. Scans stay in memory until you save them or close the tab, and nothing is uploaded.',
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
