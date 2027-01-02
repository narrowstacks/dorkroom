import '@testing-library/jest-dom/vitest';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type FilmScanner,
  type ScanImage,
  ScannerFault,
  type ScanRequest,
} from '../../../lib/scanner/types';
import {
  type FakeCanvasEnvironment,
  installFakeCanvas,
  syntheticNegative,
} from '../../negative-inverter/__tests__/fake-canvas';
import NegativeInverterPage from '../../negative-inverter/negative-inverter-page';
import ScanPage from '../scan-page';
import { createScanSession } from '../scan-session';

const WIDTH = 120;
const HEIGHT = 80;

/** Orange film with a clear strip, as a scanner sends it. */
function filmScan(dpi: number): ScanImage {
  const rgb = new Uint16Array(WIDTH * HEIGHT * 3);
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    const x = i % WIDTH;
    const t = 10 ** -(x < 12 ? 0 : 0.1 + (1.5 * x) / WIDTH);
    rgb.set([40_000 * t, 17_000 * t, 8000 * t].map(Math.round), i * 3);
  }
  return { width: WIDTH, height: HEIGHT, dpi, rgb };
}

/** A scanner whose one running scan the test drives by hand. */
function fakeScanner({ infrared = true } = {}) {
  const scans: {
    request: ScanRequest;
    finish: (image: ScanImage) => void;
    fail: (cause: Error) => void;
  }[] = [];
  const close = vi.fn(async () => {});
  const scanner: FilmScanner = {
    model: {
      id: 'opticfilm-8200i',
      name: 'Plustek OpticFilm 8200i',
      vendorId: 0x07_b3,
      productId: 0x13_0d,
      resolutions: [600, 900, 1200, 1800, 3600],
      infrared,
    },
    scan: (request) =>
      new Promise((resolve, reject) => {
        scans.push({ request, finish: resolve, fail: reject });
      }),
    close,
  };
  return { scanner, scans, close };
}

let env: FakeCanvasEnvironment;
let downloads: string[];

beforeEach(() => {
  env = installFakeCanvas(() => syntheticNegative(1, 1));
  downloads = [];
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: () => 'blob:scan',
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    downloads.push(this.download);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  env.restore();
});

async function openPage({
  connect = async () => fakeScanner().scanner,
  demo = connect,
  canUseUsb = true,
}: {
  connect?: () => Promise<FilmScanner>;
  demo?: () => Promise<FilmScanner>;
  canUseUsb?: boolean;
} = {}) {
  const session = createScanSession({ connect, demo });
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: '/scan',
        component: () => <ScanPage session={session} canUseUsb={canUseUsb} />,
      }),
      createRoute({
        getParentRoute: () => root,
        path: '/negative-inverter',
        component: NegativeInverterPage,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: ['/scan'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { level: 1, name: 'Dorkroom Scan' });
  return session;
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));

/** Connects a fake scanner and starts a scan. */
async function startScan() {
  const fake = fakeScanner();
  const session = await openPage({ connect: async () => fake.scanner });
  press('Connect scanner');
  fireEvent.click(await screen.findByRole('button', { name: 'Scan' }));
  await screen.findByText('Waking the scanner');
  return { ...fake, session };
}

describe('ScanPage', () => {
  it('says which browser to use when this one has no WebUSB', async () => {
    await openPage({ canUseUsb: false });
    expect(
      screen.getByText(/open this page in Chrome or Edge on a computer/)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Connect scanner' })
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Try it without a scanner' })
    ).toBeEnabled();
  });

  it('says plainly that the driver is untested and Windows needs WinUSB', async () => {
    await openPage();
    expect(
      screen.getByText(/Not tried on a real scanner yet/)
    ).toBeInTheDocument();
    expect(screen.getByText(/uses the WinUSB driver/)).toBeInTheDocument();
  });

  it('gives the Linux rule to copy', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await openPage();
    press('Copy rule');
    expect(
      await screen.findByRole('button', { name: 'Rule copied' })
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('ATTR{idVendor}=="07b3"')
    );
    vi.unstubAllGlobals();
  });

  it('brings a new step into view when it starts above the screen', async () => {
    await openPage();
    const stage = screen.getByRole('group', { name: 'Connect your scanner' });
    const scrollIntoView = vi.fn();
    stage.scrollIntoView = scrollIntoView;
    press('Connect scanner');
    await screen.findByRole('group', { name: 'Ready to scan' });
    expect(scrollIntoView).not.toHaveBeenCalled();
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, -200, 300, 600)
    );
    press('Scan');
    expect(scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ block: 'start' })
    );
  });

  it('takes a closed picker as no choice, not a failure', async () => {
    await openPage({
      connect: () =>
        Promise.reject(
          new DOMException('No device selected.', 'NotFoundError')
        ),
    });
    press('Connect scanner');
    expect(
      await screen.findByText(/No scanner was chosen/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Connect scanner' })
    ).toBeEnabled();
  });

  it('explains a scanner that another program holds', async () => {
    await openPage({
      connect: () =>
        Promise.reject(new ScannerFault('access-denied', 'claimed')),
    });
    press('Connect scanner');
    expect(await screen.findByRole('status')).toHaveTextContent(
      /Close SilverFast or any other scanning program/
    );
  });

  it('scans at the chosen resolution, rotates, saves, and scans again', async () => {
    const fake = fakeScanner();
    await openPage({ connect: async () => fake.scanner });
    press('Connect scanner');
    expect(
      await screen.findByRole('radio', { name: /3600 dpi/ })
    ).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: /1800 dpi/ }));
    expect(screen.getByText('2551 × 1701 px')).toBeInTheDocument();
    expect(screen.getByText(/Stay beside it while it scans/)).toBeVisible();
    press('Scan');

    const [scan] = fake.scans;
    expect(scan.request.dpi).toBe(1800);
    act(() => scan.request.onProgress?.({ phase: 'scanning', fraction: 0.42 }));
    expect(screen.getByText('Scanning')).toBeInTheDocument();
    expect(screen.getByText('42%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '42');
    expect(screen.getByRole('radio', { name: /Quick look/ })).toBeDisabled();

    scan.finish(filmScan(1800));
    expect(
      await screen.findByRole('figure', { name: 'Scanned negative' })
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Scan finished');
    expect(screen.getByText(/^120 × 80 px at 1800 dpi/)).toBeInTheDocument();
    press('Rotate right');
    expect(
      await screen.findByText(/^80 × 120 px at 1800 dpi/)
    ).toBeInTheDocument();

    press('Save 16-bit TIFF');
    expect(downloads).toEqual(['scan-1-1800dpi-linear.tif']);
    expect(
      screen.getByText(/^Saved scan-1-1800dpi-linear.tif/)
    ).toBeInTheDocument();

    press('Scan another');
    expect(
      await screen.findByRole('button', { name: 'Scan' })
    ).toBeInTheDocument();
  });

  it('cancels, and says the carriage is going home until it is', async () => {
    const { scans, close } = await startScan();
    act(() =>
      scans[0].request.onProgress?.({ phase: 'scanning', fraction: 0.2 })
    );
    press('Cancel');
    expect(scans[0].request.signal?.aborted).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Cancelling. The carriage is going home/
    );
    expect(screen.getByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    scans[0].fail(new DOMException('Cancelled.', 'AbortError'));
    expect(
      await screen.findByRole('button', { name: 'Scan' })
    ).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Scan cancelled');
  });

  it('warns that a cancel waits for the lamp to be measured', async () => {
    const { scans } = await startScan();
    act(() =>
      scans[0].request.onProgress?.({ phase: 'calibrating', fraction: null })
    );
    press('Cancel');
    expect(screen.getByRole('status')).toHaveTextContent(
      /finish measuring its lamp first, about half a minute/
    );
  });

  it('goes back to connecting when the scanner is unplugged mid-scan', async () => {
    const { scans, close } = await startScan();
    scans[0].fail(new ScannerFault('disconnected', 'gone'));
    expect(
      await screen.findByRole('button', { name: 'Connect scanner' })
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /switch the scanner off and on, then connect again/
    );
    expect(close).toHaveBeenCalled();
  });

  it('closes the connection after a failed calibration too', async () => {
    const { scans, close } = await startScan();
    scans[0].fail(new ScannerFault('calibration', 'dark'));
    await screen.findByRole('button', { name: 'Connect scanner' });
    expect(screen.getByRole('status')).toHaveTextContent(
      /nothing covers the light, switch the scanner off and on/
    );
    expect(close).toHaveBeenCalled();
  });

  it('removes dust only when asked, and says what it did', async () => {
    const fake = fakeScanner();
    await openPage({ connect: async () => fake.scanner });
    press('Connect scanner');
    const dust = await screen.findByRole('switch', {
      name: 'Remove dust and scratches',
    });
    expect(dust).toHaveAttribute('aria-checked', 'false');
    press('Scan');
    expect(fake.scans[0].request.cleanDust).toBe(false);
    fake.scans[0].finish(filmScan(600));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Scan another' })
    );

    fireEvent.click(screen.getByRole('switch'));
    press('Scan');
    const { request, finish } = fake.scans[1];
    expect(request.cleanDust).toBe(true);
    act(() => request.onProgress?.({ phase: 'infrared', fraction: 0.5 }));
    expect(
      screen.getByText('Pass 2 of 2: looking for dust')
    ).toBeInTheDocument();
    act(() => request.onProgress?.({ phase: 'scanning', fraction: 0.5 }));
    expect(screen.getByText('Pass 1 of 2: scanning')).toBeInTheDocument();
    finish({ ...filmScan(600), dust: { repaired: 0.0123, skipped: false } });
    expect(
      await screen.findByText(
        'Dust and scratches that the infrared pass found were removed.'
      )
    ).toBeInTheDocument();
  });

  it('keeps a scan whose dust pass failed, and closes the scanner', async () => {
    const { scans, close } = await startScan();
    scans[0].finish({
      ...filmScan(600),
      dust: { repaired: 0, skipped: false, problem: 'infrared-pass' },
    });
    expect(
      await screen.findByText('Dust was not removed from this scan.')
    ).toBeInTheDocument();
    expect(close).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(
      /The scan is good.*Switch the scanner off and on/
    );
    press('Start again');
    await screen.findByRole('button', { name: 'Connect scanner' });
    expect(screen.getByRole('status')).toHaveTextContent(
      /Switch the scanner off and on/
    );
  });

  it('keeps the scan when dust removal is skipped half way', async () => {
    const fake = fakeScanner();
    await openPage({ connect: async () => fake.scanner });
    press('Connect scanner');
    fireEvent.click(await screen.findByRole('switch'));
    press('Scan');
    const [{ request, finish }] = fake.scans;
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    act(() => request.onProgress?.({ phase: 'infrared', fraction: 0.5 }));
    press('Skip dust removal');
    expect(request.signal?.aborted).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Skipping dust removal/
    );
    finish({
      ...filmScan(600),
      dust: { repaired: 0, skipped: false, problem: 'stopped' },
    });
    expect(
      await screen.findByText(
        'You skipped dust removal, so this is the scan without it.'
      )
    ).toBeInTheDocument();
    expect(fake.close).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Scan another' })
    ).toBeInTheDocument();
  });

  it('takes a broken transfer for a failure, whatever its name', async () => {
    const { scans, close } = await startScan();
    scans[0].fail(
      new DOMException('The transfer was cancelled.', 'AbortError')
    );
    await screen.findByRole('button', { name: 'Connect scanner' });
    expect(screen.getByRole('status')).toHaveTextContent(
      /Something went wrong. Switch the scanner off and on/
    );
    expect(close).toHaveBeenCalled();
  });

  it('shows a scan that it had no memory to draw', async () => {
    const { scans } = await startScan();
    vi.spyOn(globalThis, 'ImageData').mockImplementation(function () {
      throw new RangeError('Array buffer allocation failed');
    });
    scans[0].finish(filmScan(600));
    expect(
      await screen.findByText(/not enough memory to draw a preview/)
    ).toBeInTheDocument();
    press('Save 16-bit TIFF');
    expect(downloads).toEqual(['scan-1-600dpi-linear.tif']);
  });

  it('offers no dust removal on a scanner without infrared', async () => {
    const fake = fakeScanner({ infrared: false });
    await openPage({ connect: async () => fake.scanner });
    press('Connect scanner');
    await screen.findByRole('button', { name: 'Scan' });
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('labels the demo as a recording and credits it', async () => {
    await openPage();
    press('Try it without a scanner');
    expect(
      await screen.findByText('Demo: a recorded scan, no scanner connected.')
    ).toBeInTheDocument();
    expect(screen.queryByText(/Stay beside it/)).toBeNull();
    press('Scan');
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Waking the scanner. Sped up. A real scan takes longer.$/
    );
    expect(screen.getByRole('link', { name: 'jboneng' })).toHaveAttribute(
      'href',
      'https://github.com/jboneng/pyopticfilm_captures'
    );
  });

  it('hands the scan to the inverter at 16 bits, and comes back to it', async () => {
    const { scans } = await startScan();
    scans[0].finish(filmScan(3600));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Invert this negative' })
    );
    expect(
      await screen.findByRole('figure', { name: 'Positive preview' })
    ).toBeInTheDocument();
    // The orange mask was recognised, and no image was decoded or encoded.
    expect(
      screen.getByRole('button', { name: 'Color (C-41)' })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(env.createImageBitmap).not.toHaveBeenCalled();

    press('Download TIFF');
    expect(
      await screen.findByText(/^Saved at full resolution/)
    ).toBeInTheDocument();
    expect(downloads).toEqual(['scan-1-3600dpi-positive.tif']);
    expect(env.toBlob).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('link', { name: 'Back to scanner' }));
    expect(
      await screen.findByRole('figure', { name: 'Scanned negative' })
    ).toBeInTheDocument();
  });
});
