import { Image } from 'expo-image';
import { Text, useWindowDimensions, View } from 'react-native';
import { AppSymbol } from '@/components/app-symbol';
import { photoUri } from '@/lib/film-log-photos';
import {
  frameNumberColumnWidth,
  type FrameRowText,
  stacksFrameRow,
} from '@/lib/frame-row-text';
import { INK } from '@/theme/ink';
import { useDimInk, usePhaseHue } from '@/theme/use-phase-accent';

interface FrameRowContentProps {
  text: FrameRowText;
  /** The frame's photo file, for the thumbnail; none, no thumbnail. */
  photoFileName: string | undefined;
  /** The photo's file is gone: the row says so instead of an empty box. */
  photoMissing: boolean;
  onPhotoError: () => void;
}

/** What a frame's row shows (see `FrameRow`), without the press handling. */
export function FrameRowContent({
  text,
  photoFileName,
  photoMissing,
  onPhotoError,
}: FrameRowContentProps) {
  const hue = usePhaseHue();
  const { fontScale } = useWindowDimensions();
  const stacked = stacksFrameRow(fontScale);
  const numberWidth = frameNumberColumnWidth(fontScale);
  const glyph = useDimInk(INK.icon);

  const numberText = (
    <Text
      className="text-lg font-semibold tabular-nums"
      style={{ color: hue, width: numberWidth }}
    >
      {text.number}
    </Text>
  );
  const thumbnail =
    photoFileName && !photoMissing ? (
      // An outline, so a photo metered in the dark still reads as a photo and
      // not as a hole.
      <View className="overflow-hidden rounded-md border border-edge">
        <Image
          source={{ uri: photoUri(photoFileName) }}
          style={{ width: 36, height: 48 }}
          contentFit="cover"
          onError={onPhotoError}
        />
      </View>
    ) : null;
  const textLines = (
    <View className="flex-1 gap-0.5">
      <Text className="text-base tabular-nums text-white">{text.exposure}</Text>
      {text.detail ? (
        <Text className="text-sm text-ink-60">{text.detail}</Text>
      ) : null}
      {photoMissing ? (
        <Text className="text-sm text-ink-50">Photo missing</Text>
      ) : null}
      {text.notes ? (
        <Text
          className="text-sm text-ink-50"
          // One line at the usual sizes; it wraps at the large ones.
          numberOfLines={stacked ? undefined : 1}
        >
          {text.notes}
        </Text>
      ) : null}
    </View>
  );
  const glyphs =
    text.located || text.fromMeter ? (
      <View className="flex-row items-center gap-2">
        {text.located ? (
          <AppSymbol name="mappin" size={14} tintColor={glyph} />
        ) : null}
        {text.fromMeter ? (
          <AppSymbol
            name="camera.metering.center.weighted"
            size={14}
            tintColor={glyph}
          />
        ) : null}
      </View>
    ) : null;

  return (
    <View
      className={
        stacked
          ? 'min-h-touch gap-2 px-4 py-3'
          : 'min-h-touch flex-row items-center gap-3 px-4 py-3'
      }
    >
      {stacked ? (
        <View className="flex-row items-center gap-3">
          {numberText}
          {thumbnail}
          <View className="flex-1" />
          {glyphs}
        </View>
      ) : (
        <>
          {numberText}
          {thumbnail}
          {textLines}
          {glyphs}
        </>
      )}
      {stacked ? textLines : null}
    </View>
  );
}
