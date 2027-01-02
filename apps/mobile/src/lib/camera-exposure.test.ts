import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const cameraxVersion = (gradle: string): string | undefined =>
  /camerax_?version = "([^"]+)"/i.exec(gradle)?.[1];

describe('dorkroom-camera', () => {
  // It reads frames from the session vision-camera opened, so both must be
  // built against the same CameraX.
  it('uses the CameraX version of vision-camera', () => {
    const vision = dirname(
      createRequire(import.meta.url).resolve(
        'react-native-vision-camera/package.json'
      )
    );
    const theirs = cameraxVersion(
      readFileSync(join(vision, 'android/build.gradle'), 'utf8')
    );
    const ours = cameraxVersion(
      readFileSync(
        new URL(
          '../../modules/dorkroom-camera/android/build.gradle',
          import.meta.url
        ),
        'utf8'
      )
    );
    expect(theirs).toBeDefined();
    expect(ours).toBe(theirs);
  });
});
