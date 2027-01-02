import { useState } from 'react';

/**
 * Whether a frame's photo file failed to load, which for a local file means it
 * is gone (a restored phone, say). Pass `onError` to the `Image`. Kept per file,
 * so picking another photo starts over.
 */
export function useMissingPhoto(fileName: string | null | undefined) {
  const [failed, setFailed] = useState<string | null>(null);
  return {
    missing: !!fileName && failed === fileName,
    onError: () => setFailed(fileName ?? null),
  };
}
