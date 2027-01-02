import type { DilutionParsed } from '@dorkroom/logic';
import type { FC } from 'react';
import { cn } from '../../lib/cn';

/** Past this many parts, one block per part turns into hairlines. */
const MAX_DRAWN_PARTS = 16;

/** Shared with the legend dots, so a dot always matches its part of the bar. */
export const MIX_DEVELOPER = 'bg-[color:var(--color-brand)]';
/** Outlined instead of filled in the two-colour themes (theme.css). */
export const MIX_WATER = 'bg-mix-water';

export interface MixRatioBarProps {
  parsed: DilutionParsed;
  className?: string;
}

/**
 * The total as one bar split by the ratio, so 1+2 reads as a third and two
 * thirds without a caption. Small whole-number ratios draw one block per part;
 * anything else draws developer and water as two proportional blocks, with the
 * developer kept wide enough to see at 1+100. Decorative: the amounts beside
 * it carry the numbers.
 */
export const MixRatioBar: FC<MixRatioBarProps> = ({ parsed, className }) => {
  const { concentrateParts, waterParts, totalParts } = parsed;
  const perPart =
    Number.isInteger(concentrateParts) &&
    Number.isInteger(waterParts) &&
    totalParts <= MAX_DRAWN_PARTS;

  const blocks = perPart
    ? Array.from({ length: totalParts }, (_, i) => ({
        key: i,
        grow: 1,
        isDeveloper: i < concentrateParts,
      }))
    : [
        { key: 0, grow: concentrateParts, isDeveloper: true },
        { key: 1, grow: waterParts, isDeveloper: false },
      ];

  return (
    <div
      aria-hidden="true"
      data-testid="mix-ratio-bar"
      className={cn('flex h-4 gap-0.5', className)}
    >
      {blocks.map(({ key, grow, isDeveloper }) => (
        <span
          key={key}
          className={cn(
            'block h-full first:rounded-l-full last:rounded-r-full',
            isDeveloper ? cn(MIX_DEVELOPER, 'min-w-1.5') : MIX_WATER
          )}
          style={{ flexGrow: grow, flexBasis: 0 }}
        />
      ))}
    </div>
  );
};
