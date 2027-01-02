import { calculatePushPull, useDevelopmentRecipes } from '@dorkroom/logic';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { CommitButton } from '@/components/commit-button';
import { CollapsibleSection } from '@/components/development/collapsible-section';
import { LinkRow } from '@/components/development/link-row';
import { PushPullBadge } from '@/components/development/push-pull-badge';
import {
  developerPartOf,
  formatRecipeTemp,
  formatRecipeTime,
  officialTagLabel,
  pushPullDisplay,
  resolveDilution,
  stopsText,
  UNKNOWN_DILUTION,
} from '@/components/development/recipe-format';
import { RecipesLoadFailed } from '@/components/development/recipes-load-failed';
import { VolumeMixer } from '@/components/development/volume-mixer';
import { ResultRow } from '@/components/result-row';
import { Screen } from '@/components/screen';
import { Surface } from '@/components/surface';
import { useLineLimit } from '@/hooks/use-line-limit';
import { isLargeTextScale } from '@/lib/dynamic-type';
import { recordRecipeOpen } from '@/lib/recent-store';
import { agitationSummary, patternFromRecipe } from '@/lib/timer/agitation';
import {
  developmentSession,
  recipeSnapshotFrom,
} from '@/lib/timer/development-session';
import { setTimerPrefill } from '@/lib/timer/prefill';
import { useAccentColor, useAccentLine } from '@/theme/use-phase-accent';

export function RecipeDetailScreen() {
  const teal = useAccentColor('teal');
  const lines = useLineLimit(1);
  // Three cards side by side, or a column once the text is large.
  const stacked = isLargeTextScale(useWindowDimensions().fontScale);
  const share = stacked ? undefined : { flex: 1 };
  const tealLine = useAccentLine('teal', '40');
  // `roll`: the roll waiting to be developed this recipe was opened for (the
  // Develop hub's To develop card, through the recipe browser).
  const { id, roll: rollId } = useLocalSearchParams<{
    id: string;
    roll?: string;
  }>();
  const recipes = useDevelopmentRecipes();

  const combination = recipes.allCombinations.find(
    (c) => c.uuid === id || String(c.id) === id
  );

  const openedUuid = combination?.uuid;
  useEffect(() => {
    // Home lists the recipes opened last.
    if (openedUuid) recordRecipeOpen(openedUuid);
  }, [openedUuid]);

  if (!recipes.isLoaded && !combination) {
    // `error` is set only while the data has never loaded, and clears on retry.
    if (recipes.error) {
      return (
        <Screen>
          <View className="py-16">
            <RecipesLoadFailed
              onRetry={() => {
                void recipes.forceRefresh();
              }}
            />
          </View>
        </Screen>
      );
    }
    return (
      <Screen>
        <View className="items-center py-16">
          <ActivityIndicator color="#ffffff" />
        </View>
      </Screen>
    );
  }

  if (!combination) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Recipe' }} />
        <Text className="py-16 text-center text-base text-ink-60">
          Recipe not found.
        </Text>
      </Screen>
    );
  }

  const film = recipes.getFilmById(
    combination.filmSlug || combination.filmStockId
  );
  const developer = recipes.getDeveloperById(
    combination.developerId || combination.developerSlug
  );
  const filmName = film ? `${film.brand} ${film.name}`.trim() : 'Recipe';
  const developerName = developer
    ? `${developer.manufacturer} ${developer.name}`.trim()
    : 'Unknown developer';
  const dilution = resolveDilution(combination, developer);
  const stops =
    combination.pushPull ??
    (film ? calculatePushPull(combination.shootingIso, film.isoSpeed) : 0);
  const pp = pushPullDisplay(stops);
  const tags = combination.tags ?? [];

  return (
    <Screen>
      <Stack.Screen options={{ title: filmName }} />

      {/* Context: developer name (the nav title already shows the film) and
          push/pull. */}
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-sm text-ink-60" numberOfLines={lines}>
          {developerName}
        </Text>
        <PushPullBadge stops={stops} />
      </View>

      {/* Primary stats: dev time (the hero, in green), temperature, dilution.
          `flex: 1` on each card's OUTER element (via Surface's style prop)
          gives equal width; the row's default alignItems:'stretch' then makes
          all three the same height — the tallest (Temp, which has the °F line)
          sets it, and the shorter cards keep their content top-aligned. The
          dev-time card carries the teal accent border + teal value (the
          `text-teal-*` class doesn't resolve on the Liquid Glass build). */}
      <View className={stacked ? 'gap-3' : 'flex-row gap-3'}>
        <Surface
          className="gap-0.5"
          style={{ ...share, borderWidth: 1, borderColor: tealLine }}
        >
          <Text className="text-xs uppercase tracking-wide text-ink-50">
            Dev time
          </Text>
          <Text
            className="text-xl font-bold"
            style={{ color: teal }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatRecipeTime(combination.timeMinutes)}
          </Text>
        </Surface>
        <Surface className="gap-0.5" style={share}>
          <Text className="text-xs uppercase tracking-wide text-ink-50">
            Temp
          </Text>
          <Text
            className="text-xl font-bold text-white"
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatRecipeTemp(
              combination.temperatureC,
              combination.temperatureF,
              'C'
            )}
          </Text>
          <Text className="text-xs text-ink-50">
            {formatRecipeTemp(
              combination.temperatureC,
              combination.temperatureF,
              'F'
            )}
          </Text>
        </Surface>
        <Surface className="gap-0.5" style={share}>
          <Text className="text-xs uppercase tracking-wide text-ink-50">
            Dilution
          </Text>
          <Text
            className="text-xl font-bold text-white"
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {dilution ?? 'Not known'}
          </Text>
        </Surface>
      </View>

      {/* Supporting details. */}
      <Surface>
        <ResultRow
          label="Agitation"
          value={agitationSummary(
            patternFromRecipe(combination.agitationMethod, tags)
          )}
        />
        <ResultRow
          label="Shooting ISO"
          value={String(combination.shootingIso)}
        />
        <ResultRow
          label="Push / Pull"
          value={pp ? stopsText(pp.label) : 'Box speed'}
        />
        {tags.length > 0 ? (
          <ResultRow
            label="Source"
            value={tags.map(officialTagLabel).join(', ')}
          />
        ) : null}
      </Surface>

      <CommitButton
        onPress={() => {
          // Hand the recipe to the timer screen (it consumes this on mount and
          // prefills the dev stage from the recipe's time/temp/agitation).
          setTimerPrefill(combination);
          // What the run develops, so its end can offer "Save to roll".
          developmentSession.start(combination, {
            rollId: rollId || undefined,
            recipe: recipeSnapshotFrom(combination, {
              filmName: film ? filmName : undefined,
              developerName: developer ? developerName : undefined,
              // Left out of the roll's record when it is not known.
              dilution: dilution ?? undefined,
            }),
          });
          router.push('/develop/recipes/timer');
        }}
        accessibilityLabel="Start process timer for this recipe"
        label="Start Process Timer"
      />

      {combination.notes?.trim() ? (
        <Surface className="gap-1">
          <Text
            accessibilityRole="header"
            className="text-sm font-semibold text-white"
          >
            Notes
          </Text>
          <Text className="text-sm text-ink-70">{combination.notes}</Text>
        </Surface>
      ) : null}

      {dilution === null ? (
        <CollapsibleSection title="Volume Mixer" subtitle={UNKNOWN_DILUTION}>
          <Text className="text-sm text-ink-60">
            The dilution this recipe was saved with is no longer listed, so
            there is nothing to mix from. Check where the recipe came from.
          </Text>
        </CollapsibleSection>
      ) : (
        <VolumeMixer
          dilutionString={dilution}
          developerPart={developerPartOf(developer)}
        />
      )}

      {film?.description?.trim() ? (
        <CollapsibleSection title="Film" subtitle={filmName}>
          <Text className="text-sm text-ink-70">{film.description}</Text>
        </CollapsibleSection>
      ) : null}

      {developer?.description?.trim() ||
      developer?.mixingInstructions?.trim() ? (
        <CollapsibleSection title="Developer" subtitle={developerName}>
          <View className="gap-2">
            {developer.description?.trim() ? (
              <Text className="text-sm text-ink-70">
                {developer.description}
              </Text>
            ) : null}
            {developer.mixingInstructions?.trim() ? (
              <Text className="text-sm text-ink-50">
                {developer.mixingInstructions}
              </Text>
            ) : null}
          </View>
        </CollapsibleSection>
      ) : null}

      {combination.infoSource?.trim() ? (
        <Surface>
          <LinkRow
            label="View source"
            sublabel={combination.infoSource}
            url={combination.infoSource}
          />
        </Surface>
      ) : null}
    </Screen>
  );
}
