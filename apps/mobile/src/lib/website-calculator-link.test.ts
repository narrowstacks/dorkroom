import {
  borderCalculatorLink,
  buildPresetShareUrl,
  lensCalculatorLink,
} from '@dorkroom/logic';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import appJson from '../../app.json';
import { redirectSystemPath } from '../../app/+native-intent';
import appleTemplate from '../../docs/app-links/apple-app-site-association.template.json';
import androidTemplate from '../../docs/app-links/assetlinks.template.json';
import {
  clearPendingLink,
  setCurrentPath,
  takePendingLink,
} from './link-handoff';
import { linkSearchFromParams } from './link-prefill';
import {
  resolveWebsiteCalculatorLink,
  WEBSITE_CALCULATOR_PATHS,
} from './website-calculator-link';

const AT = 1_700_000_000_000;
const open = (link: string) => resolveWebsiteCalculatorLink(link, AT);

/** The params a screen gets from a resolved path. */
const paramsOf = (path: string | undefined) =>
  linkSearchFromParams(
    Object.fromEntries(new URL(path ?? '', 'https://x.test').searchParams)
  );

describe('resolveWebsiteCalculatorLink', () => {
  // The two platforms use `/exposure` for different tools (#266).
  it.each([
    ['/border', '/print/border'],
    ['/stops', '/print/exposure'],
    ['/exposure', '/shoot/camera-exposure'],
    ['/resize', '/print/resize'],
    ['/mat', '/print/mat'],
    ['/lenses', '/shoot/lens'],
    ['/reciprocity', '/shoot/reciprocity'],
    ['/negative-inverter', '/develop/negative-inverter'],
  ])('opens the website page %s at %s', (page, route) => {
    expect(open(`https://dorkroom.art${page}`)).toBe(route);
    expect(open(`https://dorkroom.art${page}/`)).toBe(route);
  });

  it('covers every path the system is told about', () => {
    for (const path of WEBSITE_CALCULATOR_PATHS) {
      expect(open(`https://dorkroom.art${path}`), path).toBeDefined();
    }
  });

  it('keeps the params, drops the share marker and marks the opening', () => {
    const path = open(
      'https://dorkroom.art/lenses?focal=80&from=6x6&to=35mm&source=share'
    );
    expect(path).toBe(`/shoot/lens?focal=80&from=6x6&to=35mm&at=${AT}`);
    expect(lensCalculatorLink.read(paramsOf(path))).toMatchObject({
      focalLength: 80,
    });
  });

  it('carries values that need escaping through', () => {
    const path = open(
      'https://dorkroom.art/mat?artW=3+1%2F2&shutter=1%2F125&x=a%26b'
    );
    expect(paramsOf(path)).toMatchObject({
      artW: '3 1/2',
      shutter: '1/125',
      x: 'a&b',
    });
  });

  it('does not take an opening time from a link', () => {
    expect(paramsOf(open('https://dorkroom.art/stops?time=10&at=5')).at).toBe(
      String(AT)
    );
  });

  it('opens a shared border preset with the values it holds', () => {
    const shared = buildPresetShareUrl({
      name: 'Fibre 8x10',
      settings: {
        aspectRatio: '3:2',
        paperSize: '8x10',
        customAspectWidth: 0,
        customAspectHeight: 0,
        customPaperWidth: 0,
        customPaperHeight: 0,
        minBorder: 0.75,
        enableOffset: false,
        ignoreMinBorder: false,
        horizontalOffset: 0,
        verticalOffset: 0,
        showBlades: false,
        showBladeReadings: false,
        hasManuallyFlippedPaper: false,
        isLandscape: true,
        isRatioFlipped: false,
      },
    });
    const query = new URL(shared ?? '').search;
    const preset = new URLSearchParams(query).get('preset');
    for (const link of [
      `https://dorkroom.art/border${query}&source=share`,
      `https://dorkroom.art/border#${preset}`,
    ]) {
      const params = paramsOf(open(link));
      expect(params).not.toHaveProperty('preset');
      expect(borderCalculatorLink.read(params)).toMatchObject({
        aspectRatio: '3:2',
        paperSize: '8x10',
        minBorder: 0.75,
        isLandscape: true,
      });
    }
  });

  it('opens the plain calculator for a preset it cannot read', () => {
    expect(open('https://dorkroom.art/border?preset=nonsense')).toBe(
      '/print/border'
    );
  });

  it.each([
    'https://dorkroom.art/',
    'https://dorkroom.art/films',
    'https://dorkroom.art/development?recipe=x',
    'https://dorkroom.art/stops/more',
    'https://dorkroom.art.evil.example/stops',
    'https://api.dorkroom.art/films',
    'dorkroom://stops',
    '/stops',
    '',
  ])('leaves %j alone', (link) => {
    expect(open(link)).toBeUndefined();
  });
});

describe('a website link opened by the system', () => {
  beforeEach(() => {
    clearPendingLink();
    setCurrentPath('/');
  });
  afterEach(clearPendingLink);

  const link = 'https://dorkroom.art/stops?time=10&stops=1';

  it('opens the calculator from a cold start', () => {
    expect(redirectSystemPath({ path: link, initial: true })).toMatch(
      /^\/print\/exposure\?time=10&stops=1&at=\d+$/
    );
  });

  it('goes through the phase hub while the app is open', () => {
    expect(redirectSystemPath({ path: link, initial: false })).toBe('/print');
    expect(takePendingLink()).toMatch(
      /^\/print\/exposure\?time=10&stops=1&at=\d+$/
    );
  });
});

describe('what the systems are told', () => {
  it('Android claims exactly the pages the app opens', () => {
    const [filter] = appJson.expo.android.intentFilters;
    expect(appJson.expo.android.intentFilters).toHaveLength(1);
    expect(filter.autoVerify).toBe(true);
    expect(filter.data.map((d) => d.path)).toEqual(WEBSITE_CALCULATOR_PATHS);
    for (const d of filter.data) {
      expect(d).toMatchObject({ scheme: 'https', host: 'dorkroom.art' });
    }
  });

  it('the website templates name the same pages and this app', () => {
    const [details] = appleTemplate.applinks.details;
    expect(details.components.map((c) => c['/'])).toEqual(
      WEBSITE_CALCULATOR_PATHS
    );
    expect(details.appIDs[0]).toMatch(
      new RegExp(`\\.${appJson.expo.ios.bundleIdentifier}$`)
    );
    expect(androidTemplate[0].target.package_name).toBe(
      appJson.expo.android.package
    );
  });
});
