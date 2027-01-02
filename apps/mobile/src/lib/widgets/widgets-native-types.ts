// What `widgets.ts` needs from a platform: one push per widget.
import type { TimerWidgetProps } from '@/lib/timer/widget-timeline';
import type { FavoritesWidgetProps } from './favorites-widget-props';
import type { LastResultWidgetProps } from './last-result-widget-props';
import type { RollWidgetProps } from './roll-widget-props';
import type { WidgetEntry } from './widget-sync';

/** One push per widget: stores the timeline in the App Group and reloads it. */
export interface WidgetsNative {
  roll: (entries: WidgetEntry<RollWidgetProps>[]) => void;
  lastResult: (entries: WidgetEntry<LastResultWidgetProps>[]) => void;
  timer: (entries: WidgetEntry<TimerWidgetProps>[]) => void;
  favorites: (entries: WidgetEntry<FavoritesWidgetProps>[]) => void;
}
