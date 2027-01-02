import { describe, expect, it } from 'vitest';
import {
  countMiss,
  type MeterMisses,
  type MeterSample,
  meterStatus,
  meterStatusText,
  NO_MISSES,
  sampleFromSensor,
  STALE_READING_MS,
} from './meter-reading';

// f/2, 1/64 s, ISO 100: log2(4 * 64) - log2(1) = 8.
const FRAME = {
  exposureTimeNs: 15_625_000,
  sensitivity: 100,
  postRawBoost: 100,
  aperture: 2,
  ageMs: 20,
};

const after = (polls: number, sample: MeterSample): MeterMisses => {
  let misses = NO_MISSES;
  for (let i = 0; i < polls; i++) misses = countMiss(misses, sample);
  return misses;
};

describe('sampleFromSensor', () => {
  it('gives the EV of a complete frame', () => {
    expect(sampleFromSensor(FRAME)).toEqual({ kind: 'ev', ev: 8 });
  });

  it('has nothing before the first frame or after the camera stopped', () => {
    expect(sampleFromSensor(null)).toEqual({ kind: 'none' });
    expect(sampleFromSensor({ ...FRAME, ageMs: STALE_READING_MS + 1 })).toEqual(
      { kind: 'none' }
    );
  });

  it('never makes up a value the camera left out', () => {
    for (const key of ['exposureTimeNs', 'sensitivity', 'aperture'] as const) {
      expect(sampleFromSensor({ ...FRAME, [key]: null })).toEqual({
        kind: 'unreported',
      });
    }
  });
});

describe('meterStatus', () => {
  it('says nothing for the first second, then that it is reading', () => {
    expect(meterStatus(false, after(3, { kind: 'none' }))).toBe('starting');
    expect(meterStatus(false, after(4, { kind: 'none' }))).toBe('reading');
    expect(meterStatus(false, after(23, { kind: 'none' }))).toBe('reading');
  });

  it('tells a camera without exposure values from one still starting', () => {
    expect(meterStatus(false, after(7, { kind: 'unreported' }))).toBe(
      'reading'
    );
    expect(meterStatus(false, after(8, { kind: 'unreported' }))).toBe(
      'unreported'
    );
  });

  it('gives up waiting after six seconds of silence', () => {
    expect(meterStatus(false, after(24, { kind: 'none' }))).toBe('silent');
  });

  it('is live with an EV, and a reading clears the misses', () => {
    expect(meterStatus(true, after(24, { kind: 'none' }))).toBe('live');
    expect(
      countMiss(after(24, { kind: 'none' }), { kind: 'ev', ev: 8 })
    ).toEqual(NO_MISSES);
  });

  it('has a different line for each state without a number', () => {
    const lines = (['reading', 'unreported', 'silent'] as const).map(
      meterStatusText
    );
    expect(new Set(lines).size).toBe(3);
    expect(lines).not.toContain(null);
    expect(meterStatusText('starting')).toBeNull();
    expect(meterStatusText('live')).toBeNull();
  });
});
