import type { DevelopmentCombinationView } from '@dorkroom/logic';
import {
  calculatePushPull,
  isHigherTemperature,
  isNonStandardTemperature,
} from '@dorkroom/logic';
import { ArrowDown, ArrowUp, Flame, Snowflake } from 'lucide-react-native';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Surface } from '@/components/surface';
import { useLineLimit } from '@/hooks/use-line-limit';
import { isLargeTextScale } from '@/lib/dynamic-type';
import { useAccentColor, useDirectionColors } from '@/theme/use-phase-accent';
import { Badge } from './badge';
import { OfficialTagPill } from './official-tag-pill';
import {
  formatRecipeTemp,
  formatRecipeTime,
  pushPullDisplay,
  resolveDilution,
  stopsText,
  type TempUnit,
  UNKNOWN_DILUTION,
} from './recipe-format';

interface RecipeCardProps {
  recipe: DevelopmentCombinationView;
  /** Temperature unit to display (defaults to Celsius). */
  tempUnit?: TempUnit;
  onPress: () => void;
  /** Max tag badges to show before collapsing into "+N". Defaults to 3. */
  maxTags?: number;
}

/** A single recipe row for the browser list. Purely presentational. */
export function RecipeCard({
  recipe,
  tempUnit = 'C',
  onPress,
  maxTags = 3,
}: RecipeCardProps) {
  const { combination, film, developer } = recipe;
  // The time drops below the names once they would squeeze each other.
  const stacked = isLargeTextScale(useWindowDimensions().fontScale);
  const lines = useLineLimit(1);
  const teal = useAccentColor('teal');
  const direction = useDirectionColors();

  const filmName = film ? `${film.brand} ${film.name}`.trim() : 'Unknown film';
  const developerName = developer
    ? `${developer.manufacturer} ${developer.name}`.trim()
    : 'Unknown developer';
  const dilution = resolveDilution(combination, developer);
  const tags = combination.tags ?? [];
  const shownTags = tags.slice(0, maxTags);
  const extraTags = tags.length - shownTags.length;

  // ISO segment: push/pull carries the color, matching the web table's
  // IsoCellRenderer (the ISO value itself is the indicator).
  const stops =
    combination.pushPull ??
    (film ? calculatePushPull(combination.shootingIso, film.isoSpeed) : 0);
  const pp = pushPullDisplay(stops);
  const isoColor = pp
    ? pp.direction === 'push'
      ? direction.up
      : direction.down
    : undefined;

  // Temp segment: Flame (hotter) / Snowflake (colder) when non-standard,
  // the same shared rule as the web table's TemperatureCellRenderer.
  const nonStandardTemp = isNonStandardTemperature(combination.temperatureF);
  const tempHigher = isHigherTemperature(combination.temperatureF);
  const tempColor = nonStandardTemp
    ? tempHigher
      ? direction.up
      : direction.down
    : undefined;

  const isoTempAccessibilityExtra = [
    pp
      ? `, ${pp.direction === 'push' ? 'pushed' : 'pulled'} ${stopsText(pp.label.replace(/^[+-]/, ''))}`
      : '',
    nonStandardTemp
      ? tempHigher
        ? ', above standard temperature'
        : ', below standard temperature'
      : '',
  ].join('');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${filmName} in ${developerName}, ${formatRecipeTime(combination.timeMinutes)}${dilution === null ? `, ${UNKNOWN_DILUTION.toLowerCase()}` : ''}${isoTempAccessibilityExtra}`}
      className="active:opacity-70"
    >
      <Surface className={stacked ? 'gap-2' : 'flex-row items-center gap-4'}>
        {/* Context column */}
        <View className={stacked ? 'gap-1.5' : 'flex-1 gap-1.5'}>
          <Text
            className="text-base font-semibold text-white"
            numberOfLines={lines}
          >
            {filmName}
          </Text>

          {/* A second line, so a long developer name can't cut the words off. */}
          <Text
            className="text-sm text-ink-60"
            numberOfLines={dilution === null && lines ? 2 : lines}
          >
            {developerName} · {dilution ?? UNKNOWN_DILUTION}
          </Text>

          <View className="flex-row flex-wrap items-center gap-1">
            {pp ? (
              <>
                <Text
                  className="text-sm font-medium"
                  style={{ color: isoColor }}
                >
                  ISO {combination.shootingIso}
                </Text>
                {pp.direction === 'push' ? (
                  <ArrowUp size={12} color={isoColor} />
                ) : (
                  <ArrowDown size={12} color={isoColor} />
                )}
                <Text className="text-xs" style={{ color: isoColor }}>
                  {pp.label}
                </Text>
              </>
            ) : (
              <Text className="text-sm text-ink-40">
                ISO {combination.shootingIso}
              </Text>
            )}
            <Text className="text-sm text-ink-40"> · </Text>
            {nonStandardTemp ? (
              <>
                {tempHigher ? (
                  <Flame size={12} color={tempColor} />
                ) : (
                  <Snowflake size={12} color={tempColor} />
                )}
                <Text
                  className="text-sm font-medium"
                  style={{ color: tempColor }}
                >
                  {formatRecipeTemp(
                    combination.temperatureC,
                    combination.temperatureF,
                    tempUnit
                  )}
                </Text>
              </>
            ) : (
              <Text className="text-sm text-ink-40">
                {formatRecipeTemp(
                  combination.temperatureC,
                  combination.temperatureF,
                  tempUnit
                )}
              </Text>
            )}
          </View>

          {shownTags.length > 0 || recipe.source === 'custom' ? (
            <View className="flex-row flex-wrap items-center gap-1.5">
              {recipe.source === 'custom' ? (
                <Badge label="CUSTOM" tone="accent" />
              ) : null}
              {shownTags.map((tag) =>
                /^official-/i.test(tag) ? (
                  <OfficialTagPill key={tag} tag={tag} />
                ) : (
                  <Badge key={tag} label={tag} />
                )
              )}
              {extraTags > 0 ? <Badge label={`+${extraTags}`} /> : null}
            </View>
          ) : null}
        </View>

        {/* Hero: development time — the field a darkroom user scans for first.
            Color comes from an inline style (ACCENT.teal); the `text-teal-*`
            NativeWind class doesn't resolve on the Liquid Glass build. */}
        <View className={stacked ? undefined : 'items-end'}>
          <Text className="text-3xl font-bold" style={{ color: teal }}>
            {formatRecipeTime(combination.timeMinutes)}
          </Text>
          <Text className="text-[11px] uppercase tracking-wide text-ink-40">
            dev time
          </Text>
        </View>
      </Surface>
    </Pressable>
  );
}
