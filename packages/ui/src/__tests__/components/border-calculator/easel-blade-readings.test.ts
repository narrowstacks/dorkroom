import { describe, expect, it } from 'vitest';
import { getEaselBladeReadings } from '../../../components/border-calculator/easel-blade-readings';

const readings = {
  leftBladeReading: 1,
  topBladeReading: 2,
  rightBladeReading: 3,
  bottomBladeReading: 4,
};

describe('getEaselBladeReadings', () => {
  it('keeps the sides of landscape paper', () => {
    expect(
      getEaselBladeReadings({ paperWidth: 10, paperHeight: 8, ...readings })
    ).toEqual({ left: 1, top: 2, right: 3, bottom: 4 });
  });

  it('turns portrait paper a quarter, without mirroring it (#807)', () => {
    // Clockwise from the left blade: the image's top, right, bottom and left.
    expect(
      getEaselBladeReadings({ paperWidth: 8, paperHeight: 10, ...readings })
    ).toEqual({ left: 2, top: 3, right: 4, bottom: 1 });
  });
});
