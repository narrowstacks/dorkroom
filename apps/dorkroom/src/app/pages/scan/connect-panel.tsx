import { StatusAlert } from '@dorkroom/ui';
import { Play, ShieldCheck, Usb } from 'lucide-react';
import { ActionButton } from '../negative-inverter/controls';
import type { ScannerSource } from './scan-session';

interface ConnectPanelProps {
  connecting: ScannerSource | null;
  canUseUsb: boolean;
  onConnect: (source: ScannerSource) => void;
}

const secondary = { color: 'var(--color-text-secondary)' };

export function ConnectPanel({
  connecting,
  canUseUsb,
  onConnect,
}: ConnectPanelProps) {
  return (
    <div className="space-y-4">
      <div className="max-w-prose space-y-2 text-base" style={secondary}>
        <p>
          This tab can run your film scanner over USB. Plug in a Plustek
          OpticFilm 8200i, pick a resolution, and take the scan straight to the
          negative inverter or save it as a 16-bit TIFF.
        </p>
      </div>
      {canUseUsb ? (
        <StatusAlert
          omitRole
          message="Not tried on a real scanner yet. The driver was written from recordings of one at work, so stay beside the scanner and switch it off if it grinds or stalls."
        />
      ) : (
        <StatusAlert
          omitRole
          message="This browser cannot reach USB devices. To use your scanner, open this page in Chrome or Edge on a computer. The demo works here."
        />
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        {canUseUsb && (
          <ActionButton
            variant="primary"
            icon={Usb}
            disabled={connecting !== null}
            onClick={() => onConnect('usb')}
          >
            {connecting === 'usb' ? 'Connecting…' : 'Connect scanner'}
          </ActionButton>
        )}
        <ActionButton
          variant={canUseUsb ? 'secondary' : 'primary'}
          icon={Play}
          disabled={connecting !== null}
          onClick={() => onConnect('demo')}
        >
          {connecting === 'demo'
            ? 'Opening the demo…'
            : 'Try it without a scanner'}
        </ActionButton>
      </div>
      <p
        className="flex items-start gap-2 text-xs"
        style={{ color: 'var(--color-text-tertiary)' }}
      >
        <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
        Your scans stay on this device. Nothing is uploaded.
      </p>
    </div>
  );
}
