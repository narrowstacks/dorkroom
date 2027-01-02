import { formatMegapixels, type PixelRect } from '@dorkroom/logic';
import { Alert, Text, View } from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { SectionLabel } from '@/components/section-label';
import { SegmentedControl } from '@/components/segmented-control';
import {
  cropToSource,
  type ExportFormat,
  planCroppedExport,
} from './export-plan';
import { LIGHT_TABLE_TIPS } from './light-table-tips';
import type { Orientation } from './orientation';

export interface ExportSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Full-resolution size of the photo. */
  size: { width: number; height: number };
  /** Pixel count of the chosen photo when a smaller copy is being edited. */
  reducedFrom?: number;
  /** Size of the proxy the crop is in. */
  proxy: { width: number; height: number };
  /** The crop, which is what exports, in proxy pixels. */
  crop: PixelRect;
  orientation: Orientation;
  format: ExportFormat;
  onFormat: (format: ExportFormat) => void;
  /** Close the photo and forget its session. */
  onDiscard: () => void;
  /** An export is running from the photo: it cannot be closed yet. */
  exporting: boolean;
}

/**
 * The editor's secondary information, out of the photo's way: the export
 * format and size, and the light-table tips.
 */
export function ExportSheet({
  visible,
  onClose,
  size,
  reducedFrom,
  proxy,
  crop,
  orientation,
  format,
  onFormat,
  onDiscard,
  exporting,
}: ExportSheetProps) {
  // The file is the crop, turned as shown.
  const plan = planCroppedExport(cropToSource(crop, proxy, size), orientation);
  const output = { ...plan.output, downscaled: plan.downscaled };
  return (
    <BottomSheet
      visible={visible}
      title="Photo, export and tips"
      onClose={onClose}
    >
      <View className="gap-5">
        <View className="gap-2">
          <SectionLabel>File format</SectionLabel>
          <SegmentedControl
            options={[
              { label: 'JPEG', value: 'jpeg' as const },
              { label: 'PNG', value: 'png' as const },
            ]}
            value={format}
            onChange={onFormat}
            accessibilityLabel="File format"
          />
          <Text className="text-sm text-ink-70">
            {output.downscaled
              ? `Scaled to ${formatMegapixels(output)} (${output.width} x ${output.height}), the largest this phone can export.`
              : reducedFrom === undefined
                ? `Full resolution, ${formatMegapixels(output)} (${output.width} x ${output.height}).`
                : `${formatMegapixels(output)} (${output.width} x ${output.height}), from a smaller copy of your ${formatMegapixels({ width: reducedFrom, height: 1 })} photo that fits this phone's memory.`}
            {' The crop is what exports.'}
          </Text>
        </View>
        <View className="gap-2">
          <SectionLabel>Light table tips</SectionLabel>
          {LIGHT_TABLE_TIPS.map((tip) => (
            <Text key={tip} className="text-sm text-ink-80">
              {`• ${tip}`}
            </Text>
          ))}
        </View>
        <Button
          label="Close Photo"
          variant="destructive"
          onPress={() =>
            Alert.alert(
              'Close this photo?',
              'Its crop, base and adjustments are forgotten. Saved and shared photos are not affected.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Close Photo',
                  style: 'destructive',
                  onPress: onDiscard,
                },
              ]
            )
          }
          disabled={exporting}
          accessibilityHint="Forgets this photo's edits"
        />
      </View>
    </BottomSheet>
  );
}
