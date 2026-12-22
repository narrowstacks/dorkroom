import { type ReactNode, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeepFieldVisible } from '@/components/stage/use-keep-field-visible';
import { formBodyMaxHeight, MAX_BODY_SHARE } from './form-sheet-layout';

/** The gap between the scrolling fields and the footer (`gap-4`). */
const FOOTER_GAP = 16;

interface FormSheetBodyProps {
  children: ReactNode;
  /** Pinned under the scrolling fields: the commit. */
  footer: ReactNode;
}

/**
 * The body of a form in a `BottomSheet` (the camera and lens forms, #733): the
 * fields scroll and the footer stays pinned under them. The sheet limits the
 * height, so the scrolling part shrinks with the keyboard, and the field being
 * typed in is scrolled into what is left.
 */
export function FormSheetBody({ children, footer }: FormSheetBodyProps) {
  const [footerHeight, setFooterHeight] = useState(0);
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const keep = useKeepFieldVisible(scrollRef, contentRef, (keyboardHeight) =>
    formBodyMaxHeight({
      windowHeight,
      keyboardHeight,
      topInset: insets.top,
      bottomInset: insets.bottom,
      footerHeight: footerHeight + FOOTER_GAP,
      fontScale,
    })
  );
  return (
    <View className="shrink gap-4">
      <ScrollView
        ref={scrollRef}
        style={{ maxHeight: windowHeight * MAX_BODY_SHARE }}
        keyboardShouldPersistTaps="handled"
        onMomentumScrollEnd={(e) =>
          keep.onScrollSettled(e.nativeEvent.contentOffset.y)
        }
        onScrollEndDrag={(e) =>
          keep.onScrollSettled(e.nativeEvent.contentOffset.y)
        }
      >
        <View
          ref={contentRef}
          collapsable={false}
          className="gap-4"
          onTouchEnd={keep.onContentTouchEnd}
        >
          {children}
        </View>
      </ScrollView>
      <View
        className="gap-4"
        onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
      >
        {footer}
      </View>
    </View>
  );
}
