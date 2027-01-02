// Makes a picked photo safe for Skia to decode. This is the iOS side, where
// there is nothing to do: the picker hands over a JPEG, and the phones that run
// iOS 26 have the memory for their own cameras' photos. Android has its own file.

export interface SourcePhoto {
  /** The file to read instead of the given one (often the same). */
  uri: string;
  /** Pixel count of the given file when `uri` is a smaller copy of it. */
  reducedFrom?: number;
  /** Deletes the copy, if one was made. Never throws. */
  release: () => void;
}

export interface SourcePhotoOptions {
  /**
   * `work`: shrink to what this phone can edit and export. `texture`: also to
   * one GPU texture. `keep`: full size, only changing an unreadable format.
   */
  size: 'work' | 'texture' | 'keep';
}

export async function prepareSourcePhoto(
  uri: string,
  _options: SourcePhotoOptions
): Promise<SourcePhoto> {
  return { uri, release: () => undefined };
}
