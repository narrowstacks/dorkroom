import { Star } from 'lucide-react-native';
import { View } from 'react-native';
import { ScalingText } from '@/components/scaling-text';
import { Surface } from '@/components/surface';
import { ToolIcon } from '@/components/tool-icon';
import { PHASE_ACCENT } from '@/theme/accents';
import { useAccentColor, useDimInk } from '@/theme/use-phase-accent';
import type { ToolTileProps } from './tool-tile-props';
import { favoriteStarClearance, STAR_INSET, STAR_SIZE } from './tool-tile-text';

// Fits the icon and two lines of text at the largest Dynamic Type sizes.
const TILE_MIN_HEIGHT = 128;
const WIDE_TILE_MIN_HEIGHT = 72;

type ToolTileContentProps = Pick<
  ToolTileProps,
  'tool' | 'secondary' | 'wide' | 'favorite'
>;

/** What a hub tile shows (see `ToolTile`), without the press handling. */
export function ToolTileContent({
  tool,
  secondary,
  wide = false,
  favorite,
}: ToolTileContentProps) {
  const hue = useAccentColor(PHASE_ACCENT[tool.phase]);
  const starInk = useDimInk('rgba(255,255,255,0.6)');
  const textClearance = favoriteStarClearance(favorite);
  return (
    <Surface
      className={wide ? 'flex-row items-center gap-4' : 'gap-3'}
      style={{
        flex: 1,
        width: '100%',
        minHeight: wide ? WIDE_TILE_MIN_HEIGHT : TILE_MIN_HEIGHT,
      }}
    >
      <ToolIcon name={tool.icon} size={24} color={hue} />
      <View
        className={wide ? 'flex-1 items-start gap-0.5' : 'items-start gap-0.5'}
        // Clear of the star, so it never overlaps the text at large
        // sizes (the wide tile's text runs to the right edge).
        style={{ paddingRight: textClearance }}
      >
        <ScalingText className="text-left text-base font-semibold text-white">
          {tool.label}
        </ScalingText>
        <ScalingText className="text-left text-sm text-ink-60">
          {secondary}
        </ScalingText>
      </View>
      {favorite ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: STAR_INSET,
            right: STAR_INSET,
          }}
        >
          <Star size={STAR_SIZE} color={starInk} fill={starInk} />
        </View>
      ) : null}
    </Surface>
  );
}
