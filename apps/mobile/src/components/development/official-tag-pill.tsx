import { Check } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { SAFELIGHT } from '@/theme/safelight';
import { useModeColor } from '@/theme/use-phase-accent';
import { withAlpha } from '@/theme/with-alpha';
import {
  officialTagColor,
  officialTagLabel,
  TAG_FILL_ALPHA,
} from './recipe-format';

interface OfficialTagPillProps {
  tag: string;
}

/** Web-parity official-source pill: brand-tinted circled check + always-visible
 * "Official <Brand> Recipe" text (the web collapses the text into a tooltip;
 * mobile keeps it inline). Colors are inline styles — Tailwind palette classes
 * don't resolve on the Liquid Glass build. */
export function OfficialTagPill({ tag }: OfficialTagPillProps) {
  // The makers' greens and blues have little red: under safelight they would
  // all but vanish, so the pill takes the theme's red.
  const color = useModeColor(officialTagColor(tag), SAFELIGHT.text);
  const fill = withAlpha(color, TAG_FILL_ALPHA);
  const line = withAlpha(color, 0.4);
  return (
    <View
      className="flex-row items-center gap-1.5 rounded-full border px-2.5 py-1"
      style={{ backgroundColor: fill, borderColor: line }}
    >
      <View
        className="h-4 w-4 items-center justify-center rounded-full border"
        style={{ borderColor: line, backgroundColor: fill }}
      >
        <Check size={10} strokeWidth={3} color={color} />
      </View>
      <Text className="text-xs font-medium" style={{ color }}>
        {officialTagLabel(tag)}
      </Text>
    </View>
  );
}
