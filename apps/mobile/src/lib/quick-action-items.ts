// The launcher shortcuts shown on a long press of the app icon on Android: the
// same four as the iOS quick actions, which are built into the app from
// `app.json` (a test keeps the two lists equal). Android's are set when the app
// runs. Opening one goes through the same router (`quick-action-route.ts`).
export interface QuickActionItem {
  id: string;
  title: string;
  /** A drawable of `modules/dorkroom-system`. */
  icon: string;
  params: { href: string };
}

export const QUICK_ACTION_ITEMS: readonly QuickActionItem[] = [
  {
    id: 'meter',
    title: 'Light Meter',
    icon: 'dorkroom_shortcut_meter',
    params: { href: '/more/meter' },
  },
  {
    id: 'border',
    title: 'Border',
    icon: 'dorkroom_shortcut_border',
    params: { href: '/more/border' },
  },
  {
    id: 'exposure',
    title: 'Exposure',
    icon: 'dorkroom_shortcut_exposure',
    params: { href: '/more/exposure' },
  },
  {
    id: 'reciprocity',
    title: 'Reciprocity',
    icon: 'dorkroom_shortcut_reciprocity',
    params: { href: '/more/reciprocity' },
  },
];
