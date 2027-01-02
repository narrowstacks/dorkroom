// The iOS half of the widgets: expo-widgets and the four layouts behind
// `WidgetsNative`. Kept apart from `widgets.ts` so the Android bundle
// (`widgets-native.android.ts`) never includes SwiftUI code.
import { requireOptionalNativeModule } from 'expo';
import { TIMER_WIDGET_NAME } from '@/lib/timer/widget-timeline';
import { FAVORITES_WIDGET_NAME } from './favorites-widget-props';
import { LAST_RESULT_WIDGET_NAME } from './last-result-widget-props';
import { ROLL_WIDGET_NAME } from './roll-widget-props';
import {
  selectWidgetNative,
  WIDGETS_UNAVAILABLE_WARNING,
  type WidgetsChoice,
} from './widget-sync';
import type { WidgetsNative } from './widgets-native-types';

// `expo-widgets` calls `requireNativeModule` when it is imported, which throws
// on a dev client built without it, so it and the layout files (which import
// the native views of `@expo/ui`) are required lazily, only once the native
// module is known to exist (as `live-activity.ts` does).
type WidgetsModule = typeof import('expo-widgets');
interface Layouts {
  roll: (typeof import('./roll-widget'))['rollWidget'];
  lastResult: (typeof import('./last-result-widget'))['lastResultWidget'];
  timer: (typeof import('./timer-widget'))['timerWidget'];
  favorites: (typeof import('./favorites-widget'))['favoritesWidget'];
}

function loadWidgets(): { widgets: WidgetsModule; layouts: Layouts } | null {
  if (!requireOptionalNativeModule('ExpoWidgets')) return null;
  try {
    const widgets: WidgetsModule = require('expo-widgets');
    const roll: typeof import('./roll-widget') = require('./roll-widget');
    const lastResult: typeof import('./last-result-widget') = require('./last-result-widget');
    const timer: typeof import('./timer-widget') = require('./timer-widget');
    const favorites: typeof import('./favorites-widget') = require('./favorites-widget');
    return {
      widgets,
      layouts: {
        roll: roll.rollWidget,
        lastResult: lastResult.lastResultWidget,
        timer: timer.timerWidget,
        favorites: favorites.favoritesWidget,
      },
    };
  } catch {
    return null;
  }
}

/** Stands in when widgets cannot be used: every push is dropped. */
const NOOP_WIDGETS: WidgetsNative = {
  roll: () => {},
  lastResult: () => {},
  timer: () => {},
  favorites: () => {},
};

function createNative(widgets: WidgetsModule, layouts: Layouts): WidgetsNative {
  // Each constructor stores its layout in the App Group, so no widget ever
  // shows "No layout found" once the app has run.
  const roll = new widgets.Widget(ROLL_WIDGET_NAME, layouts.roll);
  const lastResult = new widgets.Widget(
    LAST_RESULT_WIDGET_NAME,
    layouts.lastResult
  );
  const timer = new widgets.Widget(TIMER_WIDGET_NAME, layouts.timer);
  const favorites = new widgets.Widget(
    FAVORITES_WIDGET_NAME,
    layouts.favorites
  );
  return {
    roll: (entries) => roll.updateTimeline(entries),
    lastResult: (entries) => lastResult.updateTimeline(entries),
    timer: (entries) => timer.updateTimeline(entries),
    favorites: (entries) => favorites.updateTimeline(entries),
  };
}

/** The real widgets, or the stand-in with a warning to log in development. */
export function createWidgetsNative(): WidgetsChoice<WidgetsNative> {
  const loaded = loadWidgets();
  return loaded
    ? selectWidgetNative(
        [
          loaded.layouts.roll,
          loaded.layouts.lastResult,
          loaded.layouts.timer,
          loaded.layouts.favorites,
        ],
        () => createNative(loaded.widgets, loaded.layouts),
        NOOP_WIDGETS
      )
    : { native: NOOP_WIDGETS, warning: WIDGETS_UNAVAILABLE_WARNING };
}
