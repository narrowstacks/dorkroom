import type { RecipeUrlBinding } from '@dorkroom/logic';

/**
 * A history entry that stands for an open sheet or dialog, so the phone's Back
 * closes it rather than leaving the page.
 */
export interface OverlayStep {
  /** Adds the entry. `onBack` runs when the user goes back from it. */
  open: (onBack: () => void) => void;
  /**
   * The overlay closed some other way: drops the entry, unless opening a recipe
   * has already taken it over.
   */
  close: () => void;
}

/** How the page reaches the URL and history. Tests may leave out the steps. */
export interface WorkbenchUrlBinding extends RecipeUrlBinding {
  overlayStep?: OverlayStep;
}
