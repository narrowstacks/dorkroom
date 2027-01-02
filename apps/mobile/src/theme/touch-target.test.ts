import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TOUCH_TARGET as IOS } from './touch-target';
import { TOUCH_TARGET as ANDROID } from './touch-target.android';

const config = readFileSync(
  new URL('../../tailwind.config.js', import.meta.url),
  'utf8'
);

it('is Apple 44 and Google 48, in the constant and in the classes', () => {
  expect(IOS).toBe(44);
  expect(ANDROID).toBe(48);
  expect(config).toContain(
    `platformSelect({ ios: '${IOS}px', android: '${ANDROID}px' })`
  );
  expect(config).toContain('minHeight: { touch: TOUCH }');
  expect(config).toContain('minWidth: { touch: TOUCH }');
});
