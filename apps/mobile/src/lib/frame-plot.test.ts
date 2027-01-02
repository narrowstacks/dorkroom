import { describe, expect, it } from 'vitest';
import { geoUri, MIN_SPAN_M, plotFrames, roundDown } from './frame-plot';

const SIZE = { width: 340, height: 240 };
const INSET = 20;
const plot = (points: { id: string; latitude: number; longitude: number }[]) =>
  plotFrames(points, SIZE, INSET, false);

describe('plotFrames', () => {
  it('draws nothing for no points or no room', () => {
    expect(plot([])).toEqual({ pins: [], scaleBar: null });
    const one = [{ id: 'a', latitude: 1, longitude: 1 }];
    expect(
      plotFrames(one, { width: 30, height: 200 }, INSET, false).pins
    ).toEqual([]);
  });

  it('puts one point in the middle', () => {
    expect(plot([{ id: 'a', latitude: 48, longitude: 2 }]).pins).toEqual([
      { id: 'a', x: 170, y: 120 },
    ]);
  });

  it('draws north up and east right, inside the inset', () => {
    const [southWest, northEast] = plot([
      { id: 'sw', latitude: 48, longitude: 2 },
      { id: 'ne', latitude: 48.01, longitude: 2.01 },
    ]).pins;
    if (!southWest || !northEast) throw new Error('two pins expected');
    expect(northEast.x).toBeGreaterThan(southWest.x);
    expect(northEast.y).toBeLessThan(southWest.y);
    for (const pin of [southWest, northEast]) {
      expect(pin.x).toBeGreaterThanOrEqual(INSET - 0.01);
      expect(pin.x).toBeLessThanOrEqual(SIZE.width - INSET + 0.01);
      expect(pin.y).toBeGreaterThanOrEqual(INSET - 0.01);
      expect(pin.y).toBeLessThanOrEqual(SIZE.height - INSET + 0.01);
    }
  });

  it('shortens a degree of longitude by the latitude', () => {
    // At 60 degrees north a degree east is half a degree north.
    const pins = plot([
      { id: 'o', latitude: 60, longitude: 10 },
      { id: 'e', latitude: 60, longitude: 10.02 },
      { id: 'n', latitude: 60.01, longitude: 10 },
    ]).pins;
    const [o, e, n] = pins;
    if (!o || !e || !n) throw new Error('three pins expected');
    expect((e.x - o.x) / (o.y - n.y)).toBeCloseTo(1, 2);
  });

  it('keeps points on both sides of the antimeridian together', () => {
    const [west, east] = plot([
      { id: 'w', latitude: 0, longitude: 179.99 },
      { id: 'e', latitude: 0, longitude: -179.99 },
    ]).pins;
    if (!west || !east) throw new Error('two pins expected');
    expect(west.x).toBeCloseTo(INSET, 1);
    expect(east.x).toBeCloseTo(SIZE.width - INSET, 1);
  });

  it('does not blow a few metres up to fill the box', () => {
    const metre = 1 / 111_195;
    const [a, b] = plot([
      { id: 'a', latitude: 0, longitude: 0 },
      { id: 'b', latitude: 0, longitude: 5 * metre },
    ]).pins;
    if (!a || !b) throw new Error('two pins expected');
    const perMetre = (SIZE.height - 2 * INSET) / MIN_SPAN_M;
    expect(b.x - a.x).toBeCloseTo(5 * perMetre, 1);
  });
});

describe('the scale bar', () => {
  const spread = [
    { id: 'a', latitude: 0, longitude: 0 },
    { id: 'b', latitude: 0, longitude: 0.1 },
  ];

  it('is a round length drawn to scale', () => {
    const { pins, scaleBar } = plot(spread);
    const [a, b] = pins;
    if (!a || !b || !scaleBar) throw new Error('pins and a bar expected');
    expect(scaleBar.label).toBe('2 km');
    // The two points are 11.12 km apart.
    expect(scaleBar.length / (b.x - a.x)).toBeCloseTo(2 / 11.12, 3);
  });

  it('follows the unit setting', () => {
    expect(plotFrames(spread, SIZE, INSET, true).scaleBar?.label).toBe('2 mi');
    const spot = [{ id: 'a', latitude: 0, longitude: 0 }];
    expect(plot(spot).scaleBar?.label).toBe('50 m');
    expect(plotFrames(spot, SIZE, INSET, true).scaleBar?.label).toBe('100 ft');
  });
});

describe('roundDown', () => {
  it.each([
    [1, 1],
    [1.9, 1],
    [3, 2],
    [7, 5],
    [99, 50],
    [0.3, 0.2],
  ])('%d to %d', (value, rounded) => {
    expect(roundDown(value)).toBeCloseTo(rounded);
  });

  it('is 0 for nothing to measure', () => {
    expect(roundDown(0)).toBe(0);
    expect(roundDown(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('geoUri', () => {
  it('names the frame and nothing else about it', () => {
    expect(geoUri({ latitude: 48.8584, longitude: 2.2945 }, 'Frame 7')).toBe(
      'geo:48.858400,2.294500?q=48.858400,2.294500(Frame%207)'
    );
  });
});
