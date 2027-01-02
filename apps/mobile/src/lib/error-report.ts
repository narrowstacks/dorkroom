// What a crash report says. There is no crash SDK: a report is a GitHub issue
// the user opens, reads and sends themselves, so it may only carry the error
// and the app's version, never anything they typed or logged.

/** Keeps the whole link well under the lengths browsers and GitHub accept. */
const MAX_MESSAGE = 600;
const MAX_FRAMES = 8;

/**
 * Takes out of an error's text what could come from the user's data: links and
 * file paths, long numbers (coordinates, timestamps) and quoted values. A
 * quoted name stays when the engine is naming a property of the code, as in
 * `Cannot read property 'rollId' of undefined`.
 */
export function scrubErrorText(text: string): string {
  return text
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s'")]+/gi, '[link]')
    .replace(/(?:\/[^\s/'"():]+){2,}\/?/g, '[path]')
    .replace(
      /(propert(?:y|ies)\s+)?(["'`“‘])([^\n]*?)(["'`”’])/gi,
      (whole, property: string | undefined, _open, value: string) =>
        property !== undefined && /^[\w$.]+$/.test(value)
          ? whole
          : `${property ?? ''}'…'`
    )
    .replace(/-?\d+\.\d{3,}/g, '[number]')
    .replace(/\d{6,}/g, '[number]');
}

/** Function names and positions of the top frames, without their file paths. */
function topFrames(stack: string | undefined): string[] {
  if (stack === undefined) return [];
  const frames: string[] = [];
  for (const line of stack.split('\n')) {
    const match = /^\s*at\s+([\w$.<>[\] ]+?)\s*\(.*?(:\d+:\d+)\)\s*$/.exec(
      line
    );
    if (match) frames.push(`at ${match[1]} ${match[2].slice(1)}`);
    if (frames.length === MAX_FRAMES) break;
  }
  return frames;
}

/** The text shown on the error screen and sent with a report. */
export function errorReportText(error: Error): string {
  const message = scrubErrorText(`${error.name}: ${error.message}`);
  const short =
    message.length > MAX_MESSAGE
      ? `${message.slice(0, MAX_MESSAGE)}…`
      : message;
  return [short, ...topFrames(error.stack)].join('\n');
}

interface ReportDetails {
  error: Error;
  appVersion: string | undefined;
  /** `iOS 26.1`, `Android 16`. */
  system: string;
}

/** A new bug report on GitHub with the error, app version and system filled in. */
export function errorReportUrl({
  error,
  appVersion,
  system,
}: ReportDetails): string {
  // The names are the field ids of .github/ISSUE_TEMPLATE/bug_report.yml.
  const fields: ReadonlyArray<readonly [string, string]> = [
    ['template', 'bug_report.yml'],
    ['title', '[Bug]: App: a screen stopped with an error'],
    ['actual-behavior', errorReportText(error)],
    [
      'environment',
      `Dorkroom app ${appVersion ?? '(version unknown)'}, ${system}`,
    ],
  ];
  const query = fields
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  return `https://github.com/narrowstacks/dorkroom/issues/new?${query}`;
}
