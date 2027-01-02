// The Android module's Kotlin and XML repeat names the app's TypeScript owns.
// These compare the two, as `control-kinds.test.ts` does for the Swift side.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import appJson from '../../app.json';
import { QUICK_ACTION_ITEMS } from './quick-action-items';
import { CHANGED_AT_KEY, KEY } from './safelight-store';
import { LIVE_ACTIVITY_URL } from './timer/live-activity-props';
import { DONE_SHOWN_MS, TIMER_WIDGET_NAME } from './timer/widget-timeline';
import { TOOLS } from './tools';
import { FAVORITES_WIDGET_NAME } from './widgets/favorites-widget-props';
import { LAST_RESULT_WIDGET_NAME } from './widgets/last-result-widget-props';
import { ROLL_WIDGET_NAME } from './widgets/roll-widget-props';
import { widgetPalette } from './widgets/widget-palette';

const main = join(__dirname, '../../modules/dorkroom-system/android/src/main');
const read = (path: string) => readFileSync(join(main, path), 'utf8');
const kotlin = (name: string) => read(`java/art/dorkroom/system/${name}.kt`);

describe('launcher shortcuts', () => {
  it('are the iOS quick actions', () => {
    const plugin = appJson.expo.plugins.find(
      (entry) => Array.isArray(entry) && entry[0] === 'expo-quick-actions'
    );
    expect(plugin).toMatchObject([
      'expo-quick-actions',
      {
        iosActions: QUICK_ACTION_ITEMS.map(({ id, title, params }) => ({
          id,
          title,
          params,
        })),
      },
    ]);
  });

  it('have an icon each', () => {
    for (const { icon } of QUICK_ACTION_ITEMS) {
      expect(existsSync(join(main, `res/drawable/${icon}.xml`))).toBe(true);
    }
  });
});

describe('home screen widgets', () => {
  const widgets = kotlin('Widgets');

  it('are known by the names the app pushes to', () => {
    for (const name of [
      ROLL_WIDGET_NAME,
      LAST_RESULT_WIDGET_NAME,
      TIMER_WIDGET_NAME,
      FAVORITES_WIDGET_NAME,
    ]) {
      expect(widgets).toContain(`= "${name}"`);
    }
  });

  it('have an icon for every tool', () => {
    for (const { id } of TOOLS) {
      const drawable = `dorkroom_tool_${id.replaceAll('-', '_')}`;
      expect(widgets).toContain(`"${id}" to R.drawable.${drawable}`);
      expect(existsSync(join(main, `res/drawable/${drawable}.xml`))).toBe(true);
    }
  });

  it('use the app colours', () => {
    const colors = read('res/values/dorkroom_colors.xml');
    const shoot = widgetPalette('yellow');
    for (const [name, value] of [
      ['shoot', shoot.accent],
      ['develop', widgetPalette('teal').accent],
      ['print', widgetPalette('rose').accent],
      ['widget_bg', shoot.bg],
      ['widget_ink', shoot.ink],
      ['widget_ink_secondary', shoot.inkSecondary],
      ['widget_ink_tertiary', shoot.inkTertiary],
    ]) {
      expect(colors).toContain(`name="dorkroom_${name}">${value}<`);
    }
  });

  it('keep "Done" up as long as iOS does', () => {
    expect(DONE_SHOWN_MS).toBe(30 * 60 * 1000);
    expect(widgets).toContain('DONE_SHOWN_MS = 30 * 60 * 1000L');
    expect(widgets).toContain(`TIMER_URL = "${LIVE_ACTIVITY_URL}"`);
  });
});

describe('Quick Settings tiles', () => {
  it('open the links of the Control Center controls', () => {
    const swift = readFileSync(
      join(
        __dirname,
        '../../plugins/with-widget-controls/swift/ControlLinkIntent.swift'
      ),
      'utf8'
    );
    const links = [...swift.matchAll(/string: "(dorkroom:[^"]+)"/g)].map(
      (match) => match[1]
    );
    expect(links).toHaveLength(3);
    const tiles = kotlin('Tiles');
    for (const link of links) expect(tiles).toContain(`"${link}"`);
  });

  it('share the safelight keys', () => {
    const shared = kotlin('SharedModule');
    expect(shared).toContain(`SAFELIGHT_ON = "${KEY}"`);
    expect(shared).toContain(`SAFELIGHT_CHANGED_AT = "${CHANGED_AT_KEY}"`);
  });
});

describe('timer alerts', () => {
  it('play the sounds expo-notifications copies into the app', () => {
    const notifications = kotlin('TimerNotifications');
    const plugins = JSON.stringify(appJson.expo.plugins);
    for (const sound of ['cue_stage', 'cue_agitate']) {
      expect(notifications).toContain(`"${sound}"`);
      expect(plugins).toContain(`./assets/sounds/${sound}.wav`);
    }
  });
});
