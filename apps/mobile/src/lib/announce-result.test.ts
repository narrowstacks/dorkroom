import { parseDilution } from '@dorkroom/logic';
import { describe, expect, it } from 'vitest';
import { mixAmounts } from '@/components/development/mix-amounts';
import {
  borderAnnouncement,
  cameraExposureAnnouncement,
  comparisonAnnouncement,
  exposureAnnouncement,
  homeAnswerAnnouncement,
  lensAnnouncement,
  matAnnouncement,
  mixAnnouncement,
  reciprocityAnnouncement,
  resizeAnnouncement,
  speakFocalLength,
  speakLength,
  timerAnnouncement,
} from './announce-result';

describe('speakFocalLength', () => {
  it('spells out millimeters', () => {
    expect(speakFocalLength('75mm')).toBe('75 millimeters');
    expect(speakFocalLength('12.5mm')).toBe('12.5 millimeters');
  });
});

describe('speakLength', () => {
  it('reads fractions in words, not as a date', () => {
    expect(speakLength('8 3/4"')).toBe('8 and three quarters inches');
    expect(speakLength('3/4"')).toBe('three quarters of an inch');
    expect(speakLength('1/2"')).toBe('one half of an inch');
    expect(speakLength('3 1/2"')).toBe('3 and one half inches');
    expect(speakLength('5/16"')).toBe('five sixteenths of an inch');
  });

  it('reads a multi-digit bare fraction as one fraction', () => {
    expect(speakLength('11/16"')).toBe('11 sixteenths of an inch');
    expect(speakLength('15/16"')).toBe('15 sixteenths of an inch');
    expect(speakLength('8 11/16"')).toBe('8 and 11 sixteenths inches');
  });

  it('reads whole and decimal inches', () => {
    expect(speakLength('1"')).toBe('1 inch');
    expect(speakLength('10"')).toBe('10 inches');
    expect(speakLength('7.25"')).toBe('7.25 inches');
  });

  it('reads centimeters', () => {
    expect(speakLength('17.8cm')).toBe('17.8 centimeters');
    expect(speakLength('1cm')).toBe('1 centimeter');
  });

  it('reads a negative length', () => {
    expect(speakLength('-0.5"')).toBe('minus 0.5 inches');
  });

  it('leaves anything else alone', () => {
    expect(speakLength('· · ·')).toBe('· · ·');
    expect(speakLength('')).toBe('');
  });
});

describe('phrases', () => {
  it('exposure', () => {
    const fmt = (n: number) => `${n}s`;
    expect(exposureAnnouncement(14.2, fmt)).toBe('New time 14.2 seconds');
    expect(exposureAnnouncement(Infinity, fmt)).toBeNull();
    expect(exposureAnnouncement(Number.NaN, fmt)).toBeNull();
  });

  it('resize', () => {
    expect(resizeAnnouncement('14.2')).toBe('New time 14.2 seconds');
    expect(resizeAnnouncement('')).toBeNull();
    expect(resizeAnnouncement('NaN')).toBeNull();
  });

  it('reciprocity', () => {
    const fmt = () => '2m 5s';
    expect(reciprocityAnnouncement(125, fmt)).toBe(
      'Adjusted exposure 2 minutes 5 seconds'
    );
    expect(reciprocityAnnouncement(Infinity, fmt)).toBeNull();
  });

  it('lens', () => {
    const fmt = (n: number) => `${n}mm`;
    expect(lensAnnouncement(75, fmt, 'Full frame')).toBe(
      'Equivalent focal length 75 millimeters on Full frame'
    );
    expect(lensAnnouncement(Infinity, fmt, 'Full frame')).toBeNull();
  });

  it('mat is silent while invalid', () => {
    expect(matAnnouncement(false, '· · ·', '· · ·')).toBeNull();
    expect(matAnnouncement(true, '8 3/4"', '10 3/4"')).toBe(
      'Window opening 8 and three quarters inches by 10 and three quarters inches'
    );
  });

  it('camera exposure', () => {
    expect(cameraExposureAnnouncement(12, 'f/8 · 1/60 · ISO 100')).toBe(
      'Exposure value 12, f/8, 1/60, ISO 100'
    );
  });

  it('camera exposure comparison', () => {
    expect(comparisonAnnouncement(-2, 'B is darker than A')).toBe(
      '2 stops difference, B is darker than A'
    );
    expect(comparisonAnnouncement(1, 'A is darker than B')).toBe(
      '1 stop difference, A is darker than B'
    );
    expect(comparisonAnnouncement(0, 'Same exposure')).toBe('Same exposure');
    expect(comparisonAnnouncement(Number.NaN, 'Same exposure')).toBeNull();
  });

  it('border', () => {
    const result = {
      printWidth: 7,
      printHeight: 9,
      leftBladeReading: 7.5,
      rightBladeReading: 7.5,
      topBladeReading: 9.5,
      bottomBladeReading: 9.5,
    };
    const inches = (n: number) => `${n}"`;
    expect(borderAnnouncement(result, inches, '8×10')).toBe(
      'Image 7 inches by 9 inches on 8 by 10 paper. Blades left 7.5 inches, right 7.5 inches, top 9.5 inches, bottom 9.5 inches'
    );
    expect(borderAnnouncement(result, (n) => `${n}cm`, '8×10')).toMatch(
      /^Image 7 centimeters by 9 centimeters on 8 by 10 paper/
    );
    expect(
      borderAnnouncement({ ...result, printWidth: 0 }, inches, '8×10')
    ).toBeNull();
  });

  it('volume mixer', () => {
    const dilution = parseDilution('1+4');
    if (!dilution) throw new Error('1+4 did not parse');
    expect(mixAnnouncement(mixAmounts(500, dilution, 'ml'), 'ml')).toBe(
      'Developer 100 milliliters, water 400 milliliters'
    );
    expect(mixAnnouncement(mixAmounts(500, dilution, 'floz'), 'floz')).toBe(
      'Developer 3.4 fluid ounces, water 13.5 fluid ounces'
    );
    expect(mixAnnouncement(mixAmounts(0, dilution, 'ml'), 'ml')).toBeNull();
    expect(mixAnnouncement(null, 'ml')).toBeNull();
  });

  it('home answer', () => {
    expect(
      homeAnswerAnnouncement({
        title: 'HP5 in DD-X',
        figure: { value: '9:00', unit: 'min', caption: 'at 20 degrees' },
      })
    ).toBe('HP5 in DD-X, 9:00 min, at 20 degrees');
    expect(
      homeAnswerAnnouncement({
        title: 'No recipe',
        notice: 'Nothing at EI 800.',
        figure: null,
      })
    ).toBe('Nothing at EI 800. No recipe');
  });
});

describe('timerAnnouncement', () => {
  const running = { status: 'running', stageName: 'Developer' } as const;

  it('speaks the stage and when to agitate', () => {
    expect(timerAnnouncement({ ...running, agitating: true })).toBe(
      'Developer, agitate now'
    );
    expect(timerAnnouncement({ ...running, agitating: false })).toBe(
      'Developer, no agitation now'
    );
    expect(timerAnnouncement({ ...running, agitating: null })).toBe(
      'Developer'
    );
  });

  it('speaks the end, and nothing while idle or paused', () => {
    const at = (status: 'idle' | 'paused' | 'completed') =>
      timerAnnouncement({ status, stageName: 'Developer', agitating: true });
    expect(at('completed')).toBe('Process complete');
    expect(at('idle')).toBeNull();
    expect(at('paused')).toBeNull();
  });
});
