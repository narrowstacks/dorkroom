/**
 * The smallest a control may be, in points: Apple's 44 here, Google's 48 in
 * `.android.ts`. For a style object or a layout sum; in a class name use
 * `min-h-touch` and `min-w-touch`, which are the same numbers
 * (`tailwind.config.js`, checked by `touch-target.test.ts`).
 *
 * Give the control this size for real. `hitSlop` widens what a finger can hit,
 * but TalkBack's focus box and Google's Accessibility Scanner only see the
 * view's own bounds.
 */
export const TOUCH_TARGET: number = 44;
