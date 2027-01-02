/** Compares two CalVer strings ("2026.10.30") number by number: negative when
 * `a` is older, 0 when equal or when either is not a version. */
export function compareAppVersions(a: string, b: string): number {
  const parts = (version: string) => version.split('.').map(Number);
  const left = parts(a);
  const right = parts(b);
  if ([...left, ...right].some((part) => !Number.isInteger(part))) return 0;
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
