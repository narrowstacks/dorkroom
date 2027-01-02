// The Android half of the widgets: each one's props go to the local module
// (`modules/dorkroom-system`), which stores and draws them. Android has no
// timelines: a snapshot widget shows its current entry, and the timer widget
// draws the run the module already holds (`live-activity.android.ts`), so the
// only thing it needs from here is its idle line.
import { TIMER_WIDGET_NAME } from '@/lib/timer/widget-timeline';
import { loadDorkroomSystem } from '../../../modules/dorkroom-system';
import { FAVORITES_WIDGET_NAME } from './favorites-widget-props';
import { LAST_RESULT_WIDGET_NAME } from './last-result-widget-props';
import { ROLL_WIDGET_NAME } from './roll-widget-props';
import type { WidgetEntry, WidgetsChoice } from './widget-sync';
import type { WidgetsNative } from './widgets-native-types';

export function createWidgetsNative(): WidgetsChoice<WidgetsNative> {
  const native = loadDorkroomSystem();
  const pushTo =
    (name: string) =>
    <P>(entries: WidgetEntry<P>[]): void => {
      const [current] = entries;
      if (current) native?.setWidget(name, JSON.stringify(current.props));
    };
  const pushTimer = pushTo(TIMER_WIDGET_NAME);
  return {
    native: {
      roll: pushTo(ROLL_WIDGET_NAME),
      lastResult: pushTo(LAST_RESULT_WIDGET_NAME),
      favorites: pushTo(FAVORITES_WIDGET_NAME),
      timer: (entries) =>
        pushTimer(entries.filter((entry) => entry.props.idleLine !== '')),
    },
    warning: null,
  };
}
