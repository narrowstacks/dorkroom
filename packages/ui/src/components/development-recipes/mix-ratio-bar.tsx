import type { DilutionParsed } from '@dorkroom/logic';
import type { FC } from 'react';
import { cn } from '../../lib/cn';

/** Past this many parts, one block per part turns into hairlines. */
const MAX_DRAWN_PARTS = 16;

const DEVELOPER = 'bg-[color:var(--color-brand)]';
const WATER = 'bg-[color:var(--color-border-primary)]';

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
      className={cn('flex h-4 gap-0.5 overflow-hidden rounded-full', className)}
    >
      {blocks.map(({ key, grow, isDeveloper }) => (
        <span
          key={key}
          className={cn(
            'block h-full',
            isDeveloper ? cn(DEVELOPER, 'min-w-1.5') : WATER
          )}
          style={{ flexGrow: grow, flexBasis: 0 }}
        />
      ))}
    </div>
  );
};
