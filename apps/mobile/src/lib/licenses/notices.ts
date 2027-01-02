// The licenses of what ships inside the app. `notices.json` is written by
// `scripts/generate-notices.mjs`; run it after adding or removing a dependency.
import data from './notices.json';

export interface LicenseNotice {
  name: string;
  license: string;
  /** An attribution the license asks for, when its text does not hold one. */
  notice: string | undefined;
  text: string;
}

export type NoticePlatform = 'ios' | 'android';

/** The app's own license first, then every library in this system's build. */
export function noticesFor(platform: NoticePlatform): LicenseNotice[] {
  return data.libraries
    .filter(({ on }) => on === 'both' || on === platform)
    .map(({ name, license, notice, text }) => ({
      name,
      license,
      notice,
      text: data.texts[text],
    }));
}
