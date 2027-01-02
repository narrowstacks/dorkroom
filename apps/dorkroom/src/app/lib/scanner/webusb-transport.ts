import {
  type ControlSetup,
  ScannerFault,
  type ScannerModel,
  type ScannerTransport,
} from './types';

const VENDOR_CLASS = 0xff;
const USB_PACKET = 512;
/** WebUSB has no time limit of its own. Long enough for the slowest line. */
const ANSWER_LIMIT_MS = 30_000;

type Bytes = Uint8Array<ArrayBuffer>;

/** Rethrows the browser's own failure in the page's terms. */
function throwFault(cause: unknown): never {
  if (cause instanceof DOMException) {
    switch (cause.name) {
      case 'NotFoundError':
      case 'InvalidStateError':
      // Chrome's name for a transfer that it gave up. Nobody pressed Cancel.
      case 'AbortError':
        throw new ScannerFault('disconnected', 'The scanner went away.', {
          cause,
        });
      case 'SecurityError':
        throw new ScannerFault('access-denied', 'The browser was refused.', {
          cause,
        });
      case 'NetworkError':
        throw new ScannerFault('no-answer', 'A USB transfer failed.', {
          cause,
        });
    }
  }
  throw cause;
}

async function within<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () =>
        reject(new ScannerFault('no-answer', 'The scanner stopped answering.')),
      ANSWER_LIMIT_MS
    );
  });
  try {
    return await Promise.race([work, limit]);
  } catch (cause) {
    return throwFault(cause);
  } finally {
    clearTimeout(timer);
  }
}

function received(result: USBInTransferResult): Bytes {
  if (result.status !== 'ok' || !result.data) {
    throw new ScannerFault(
      'unexpected-answer',
      `The scanner answered a read with "${result.status}".`
    );
  }
  const { buffer, byteOffset, byteLength } = result.data;
  const copy = new Uint8Array(byteLength);
  copy.set(new Uint8Array(buffer, byteOffset, byteLength));
  return copy;
}

function sent(result: USBOutTransferResult, length: number): void {
  if (result.status !== 'ok' || result.bytesWritten !== length) {
    throw new ScannerFault(
      'unexpected-answer',
      `The scanner answered a write with "${result.status}".`
    );
  }
}

/** Opens a scanner that the person already picked. */
export async function openWebUsb(device: USBDevice): Promise<ScannerTransport> {
  let claimed: ReturnType<typeof findEndpoints>;
  try {
    if (!device.opened) await device.open();
    if (!device.configuration) await device.selectConfiguration(1);
    claimed = findEndpoints(device);
    await device.claimInterface(claimed.interfaceNumber);
  } catch (cause) {
    await device.close().catch(() => undefined);
    if (cause instanceof ScannerFault) throw cause;
    // Chrome words "in use" and "no permission" as NetworkError or
    // SecurityError, and both mean that something has to let go first.
    throw new ScannerFault(
      'access-denied',
      'The scanner could not be opened.',
      {
        cause,
      }
    );
  }

  const request = (setup: ControlSetup): USBControlTransferParameters => ({
    requestType: 'vendor',
    recipient: 'device',
    ...setup,
  });
  let signal: Promise<Bytes> | undefined;
  return {
    controlIn: async (setup, length) =>
      received(await within(device.controlTransferIn(request(setup), length))),
    async controlOut(setup, data) {
      const result = await within(
        device.controlTransferOut(request(setup), data)
      );
      sent(result, data.length);
    },
    async bulkIn(length) {
      // Asking for whole packets keeps the last one from overflowing.
      const whole = Math.ceil(length / USB_PACKET) * USB_PACKET;
      return received(await within(device.transferIn(claimed.input, whole)));
    },
    async bulkOut(data) {
      sent(await within(device.transferOut(claimed.output, data)), data.length);
    },
    async waitForSignal(limitMs) {
      signal ??= device.transferIn(claimed.signal, 1).then(received);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), limitMs);
      });
      try {
        const answer = await Promise.race([signal, limit]);
        if (!answer) return null;
        signal = undefined;
        return answer[0] ?? 0;
      } catch (cause) {
        signal = undefined;
        return throwFault(cause);
      } finally {
        clearTimeout(timer);
      }
    },
    sleep: (ms) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms);
      }),
    now: () => performance.now(),
    async close() {
      await device.close().catch(() => undefined);
    },
  };
}

function findEndpoints(device: USBDevice) {
  for (const { interfaceNumber, alternate } of device.configuration
    ?.interfaces ?? []) {
    if (alternate.interfaceClass !== VENDOR_CLASS) continue;
    const bulk = alternate.endpoints.filter(({ type }) => type === 'bulk');
    const input = bulk.find(({ direction }) => direction === 'in');
    const output = bulk.find(({ direction }) => direction === 'out');
    const signal = alternate.endpoints.find(
      ({ type, direction }) => type === 'interrupt' && direction === 'in'
    );
    if (input && output && signal) {
      return {
        interfaceNumber,
        input: input.endpointNumber,
        output: output.endpointNumber,
        signal: signal.endpointNumber,
      };
    }
  }
  throw new ScannerFault(
    'unexpected-answer',
    'This device does not have the connections of the scanner.'
  );
}

/** Shows the browser's picker with this model only. Needs a click. */
export async function pickScanner(model: ScannerModel): Promise<USBDevice> {
  const { usb } = navigator;
  if (!usb) {
    throw new ScannerFault('access-denied', 'This browser has no WebUSB.');
  }
  return usb.requestDevice({
    filters: [{ vendorId: model.vendorId, productId: model.productId }],
  });
}
