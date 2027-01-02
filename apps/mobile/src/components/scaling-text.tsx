import { useSyncExternalStore } from 'react';
import { Dimensions, PixelRatio, Text, type TextProps } from 'react-native';
import {
  createTextScaleRevision,
  revisedMinimumFontScale,
} from '@/lib/text-scale-revision';

const textScale = createTextScaleRevision({
  current: () => PixelRatio.getFontScale(),
  onChange: (listener) => {
    // eslint-disable-next-line react-doctor/rn-no-dimensions-get -- one subscription for every text in the app; a hook would need one per text
    const subscription = Dimensions.addEventListener('change', listener);
    return () => subscription.remove();
  },
});

/**
 * `Text` that keeps its layout right when the system text size changes while
 * the app is open (#761). Use it in place of `Text`, same props.
 *
 * React Native 0.86 measures all text again when the font scale changes, but in
 * copies of the nodes that React does not know about
 * (`SurfaceHandler::dirtyMeasurableNodes`, with
 * `updateRuntimeShadowNodeReferencesOnCommit` off). The next render commits
 * React's own older nodes, which keep the old size but draw at the new one, so
 * the text is clipped, or blank where it is one line. Text whose props changed
 * is always measured again, so this changes one prop per text size change. It
 * does not re-mount anything, so nothing typed or scrolled is lost.
 *
 * Drop it once React Native keeps those nodes in step by itself.
 */
export function ScalingText({ minimumFontScale, ...props }: TextProps) {
  const revision = useSyncExternalStore(textScale.subscribe, textScale.get);
  return (
    <Text
      {...props}
      minimumFontScale={revisedMinimumFontScale(minimumFontScale, revision)}
    />
  );
}
