import {
  BORDER_CALCULATOR_STORAGE_KEY,
  type HomeLinkTarget,
  searchHome,
  suggestHome,
} from '@dorkroom/logic';
import {
  router,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
} from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Pressable, Text, type TextInput, View } from 'react-native';
import { SearchBar } from '@/components/development/search-bar';
import { AnswerCard } from '@/components/home/answer-card';
import { FavoritesBar } from '@/components/home/favorites-bar';
import {
  favoritesBarItems,
  favoritesContentInset,
  showsFavoritesBar,
} from '@/components/home/favorites-bar-layout';
import { ResultGroups } from '@/components/home/result-groups';
import { ResumeSections } from '@/components/home/resume-sections';
import { HomeSettingsButton } from '@/components/home/settings-button';
import { SuggestionList } from '@/components/home/suggestion-list';
import { TryChips } from '@/components/home/try-chips';
import { Screen } from '@/components/screen';
import { SectionLabel } from '@/components/section-label';
import { Surface } from '@/components/surface';
import { useAnnounceResult } from '@/hooks/use-announce-result';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useCameras, useLenses, useRolls } from '@/hooks/use-film-log';
import { useHomeSearchData } from '@/hooks/use-home-search-data';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useMeasurementUnit } from '@/hooks/use-measurement-unit';
import { useSearchTabFocus } from '@/hooks/use-search-tab-focus';
import { homeAnswerAnnouncement } from '@/lib/announce-result';
import { useFavoriteIds } from '@/lib/favorites-store';
import {
  homeDestination,
  type HomeRoute,
  homeRouteDestination,
  toolHref,
} from '@/lib/home/destination';
import { summarizeEasel } from '@/lib/home/easel-summary';
import { matchFilmLog } from '@/lib/home/film-log-matches';
import { nextQueryLink } from '@/lib/home/query-link';
import { recentRecipeRows } from '@/lib/home/recent-recipes';
import {
  consumeSearchLink,
  getConsumedSearchSeq,
  getSearchLinkSnapshot,
  subscribeSearchLink,
} from '@/lib/home/search-link-store';
import { homeToolIds } from '@/lib/home/tool-matches';
import { toHref } from '@/lib/href';
import { sharedStorage } from '@/lib/mmkv-storage';
import {
  getRecentRecipeIds,
  getRecentToolIds,
  isFirstHomeLaunch,
  markHomeSeen,
} from '@/lib/recent-store';
import { getTool, SETTINGS_ROUTE } from '@/lib/tools';

const FILM_LOG_ROUTE = getTool('film-log')?.route ?? '/shoot/film-log';

/** What the empty box shows on a first launch: a real answer, worked out like any other. */
const EXAMPLE_QUERY = '8x10 35mm 1/2';

/** What Home resumes from, read fresh from storage. */
function readResume() {
  return {
    firstLaunch: isFirstHomeLaunch(),
    toolIds: getRecentToolIds(),
    recipeIds: getRecentRecipeIds(),
    easelRaw: sharedStorage.getString(BORDER_CALCULATOR_STORAGE_KEY),
  };
}

export function HomeScreen() {
  const [query, setQuery] = useState('');
  // A search link fills the box in one place, here. A link from
  // outside (`dorkroom://search?q=...`) is an event in `search-link-store`:
  // every mounted Home applies it when its `seq` changes, so whichever Home is
  // visible shows it, and the same query twice applies twice. The `q` route
  // param is the in-app route to the same place and applies when its identity
  // changes. Both adjust state during render (the React-sanctioned pattern for
  // a prop that changes), never on their own afterwards, so typing is left
  // alone. An empty or missing query never wipes the box.
  const searchLink = useSyncExternalStore(
    subscribeSearchLink,
    getSearchLinkSnapshot,
    getSearchLinkSnapshot
  );
  const [seenSeq, setSeenSeq] = useState(getConsumedSearchSeq);
  const params = useLocalSearchParams<{
    q?: string | string[] | undefined;
    at?: string | string[] | undefined;
  }>();
  const [appliedLink, setAppliedLink] = useState<string | null>(null);
  const paramLink = nextQueryLink(params, appliedLink);
  // If an event and a `q` param change in the same render, the event wins (it
  // is the newer intent from outside): its branch also marks the param's key as
  // applied, so the param does not overwrite it on the next render.
  if (searchLink.seq !== seenSeq) {
    setSeenSeq(searchLink.seq);
    if (paramLink) setAppliedLink(paramLink.key);
    setQuery(searchLink.query);
  } else if (paramLink) {
    setAppliedLink(paramLink.key);
    setQuery(paramLink.query);
  }
  // Marked consumed on commit, not in render: a tab can render at transition
  // priority and discard a render, and the retry must still see the event.
  useEffect(() => consumeSearchLink(seenSeq), [seenSeq]);
  const [focused, setFocused] = useState(false);
  // Tapping the Search tab again while Home shows at its top puts the cursor
  // in the box.
  const searchInput = useRef<TextInput>(null);
  const onScroll = useSearchTabFocus(searchInput);
  const settled = useDebouncedValue(query, 150);
  const searching = settled.trim() !== '';
  const [unit] = useMeasurementUnit();

  // The favorites row pinned over the bottom (#734). It hides while the
  // keyboard is up on Home itself (not for a keyboard in another tab). The
  // scroll view keeps a bottom inset of the row's last measured height either
  // way, so the last result can be scrolled clear of it and the inset never
  // changes under the keyboard (see `favoritesContentInset`).
  const favoriteIds = useFavoriteIds();
  const favoriteItems = useMemo(
    () => favoritesBarItems(favoriteIds),
    [favoriteIds]
  );
  const keyboardHeight = useKeyboardHeight();
  const homeFocused = useIsFocused();
  const showsFavorites = showsFavoritesBar(keyboardHeight, homeFocused);
  const [favoritesHeight, setFavoritesHeight] = useState(0);

  // Native tabs keep Home mounted, so re-read on every focus: a tool opened,
  // a recipe viewed or an easel saved elsewhere shows up on return. The read
  // comes before markHomeSeen, so the first visit still shows the example and
  // the next one gives way to the resume sections.
  const [resume, setResume] = useState(readResume);
  useFocusEffect(
    useCallback(() => {
      setResume(readResume());
      markHomeSeen();
    }, [])
  );

  const { data, loadError } = useHomeSearchData(
    searching || focused || resume.recipeIds.length > 0
  );
  const result = useMemo(
    () => (searching ? searchHome(settled, data) : null),
    [searching, settled, data]
  );
  const suggestions = useMemo(
    () => (searching ? suggestHome(settled, data) : []),
    [searching, settled, data]
  );
  // Tools by their iOS labels as well as the shared (web) words.
  const toolIds = useMemo(
    () => (result ? homeToolIds(result.groups, settled) : []),
    [result, settled]
  );
  // The film log is local, so it matches even while the catalog is loading.
  const rolls = useRolls();
  const cameras = useCameras();
  const lenses = useLenses();
  const filmLog = useMemo(
    () =>
      searching
        ? matchFilmLog(settled, { rolls, cameras, lenses })
        : { rolls: [], cameras: [] },
    [searching, settled, rolls, cameras, lenses]
  );
  const hasFilmLogMatches = filmLog.rolls.length + filmLog.cameras.length > 0;
  const example = useMemo(() => searchHome(EXAMPLE_QUERY).answer, []);

  const easel = useMemo(
    () => summarizeEasel(resume.easelRaw, unit),
    [resume.easelRaw, unit]
  );
  const recentRecipes = useMemo(
    () => recentRecipeRows(resume.recipeIds, data),
    [resume.recipeIds, data]
  );
  const hasResume =
    easel !== null || resume.toolIds.length > 0 || recentRecipes.length > 0;
  const showExample = !searching && (resume.firstLaunch || !hasResume);

  // `withAnchor` puts the phase's hub under the tool when its tab has not been
  // opened yet, so Back from a tool opened here goes to the hub.
  const go = (path: string) =>
    router.navigate(toHref(path), { withAnchor: true });
  const openTarget = (target: HomeLinkTarget) =>
    go(homeDestination(target, Date.now()));
  const openRoute = (route: HomeRoute) => go(homeRouteDestination(route));

  const answer = result?.answer ?? null;
  // Camera talk with no answer ("f/8") gets a plain link to the calculator, not
  // a card.
  const cameraLink =
    answer?.kind === 'camera_exposure' && !answer.figure ? answer : null;
  const card = answer && !cameraLink ? answer : null;
  useAnnounceResult(card ? homeAnswerAnnouncement(card) : null);

  return (
    // The favorites row comes AFTER the scroll view, absolutely positioned, so
    // `Screen`'s scroll view stays the root's first subview (the chain UIKit
    // and react-native-screens search; see
    // docs/agents/mobile/tabs-and-headers.md).
    <>
      <Screen
        onScroll={onScroll}
        // The row's LAST measured height, kept while it is unmounted for
        // the keyboard, so the inset never changes with the keyboard up.
        contentBottomInset={favoritesContentInset(favoritesHeight)}
      >
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <SearchBar
              ref={searchInput}
              value={query}
              onChangeText={setQuery}
              onFocus={() => setFocused(true)}
              placeholder="Ask: hp5 at 800 in dd-x"
              accessibilityLabel="Search, or ask a question"
            />
          </View>
          <HomeSettingsButton
            onPress={() => router.navigate(toHref(SETTINGS_ROUTE))}
          />
        </View>

        {!searching ? <TryChips onTry={setQuery} /> : null}

        {searching ? (
          <SuggestionList suggestions={suggestions} onPick={setQuery} />
        ) : null}

        {card ? (
          <AnswerCard
            answer={card}
            onOpen={() => openTarget(card.link.target)}
          />
        ) : null}

        {cameraLink ? (
          <Surface className="gap-2">
            <Text
              accessibilityRole="header"
              className="text-base font-semibold text-white"
            >
              {cameraLink.title}
            </Text>
            {cameraLink.notes.map((note) => (
              <Text key={note} className="text-sm text-ink-60">
                {note}
              </Text>
            ))}
            <Pressable
              onPress={() => openTarget(cameraLink.link.target)}
              accessibilityRole="button"
              className="min-h-touch justify-center self-start active:opacity-60"
            >
              <Text className="text-sm font-medium text-danger">
                {cameraLink.link.label}
              </Text>
            </Pressable>
          </Surface>
        ) : null}

        {result && !answer && result.pending ? (
          <Surface>
            <Text className="text-sm text-ink-60">
              {loadError ?? 'Loading recipes and films…'}
            </Text>
          </Surface>
        ) : null}

        {result &&
        !answer &&
        !result.pending &&
        result.groups.length === 0 &&
        toolIds.length === 0 &&
        !hasFilmLogMatches ? (
          <Surface className="gap-3">
            <Text className="text-sm text-ink-60">
              Nothing matches that yet. Name a film, a developer or a size, or
              try one of these.
            </Text>
            <TryChips onTry={setQuery} />
          </Surface>
        ) : null}

        {result ? (
          <ResultGroups
            groups={result.groups}
            toolIds={toolIds}
            filmLog={filmLog}
            onOpen={openTarget}
            onOpenTool={(id) => go(toolHref(id))}
            onOpenRoll={(id) =>
              go(`${FILM_LOG_ROUTE}/roll/${encodeURIComponent(id)}`)
            }
            onOpenGear={() => go(`${FILM_LOG_ROUTE}/gear`)}
          />
        ) : null}

        {showExample && example ? (
          <View className="gap-2">
            <SectionLabel>Example</SectionLabel>
            <AnswerCard
              answer={example}
              example={EXAMPLE_QUERY}
              onOpen={() => openTarget(example.link.target)}
            />
          </View>
        ) : null}

        {!searching && !showExample ? (
          <ResumeSections
            easel={easel}
            recentToolIds={resume.toolIds}
            recentRecipes={recentRecipes}
            onOpenEasel={() => openRoute('/border')}
            onOpenTool={(id) => go(toolHref(id))}
            onOpenRecipe={(id) =>
              go(`/develop/recipes/recipe/${encodeURIComponent(id)}`)
            }
          />
        ) : null}
      </Screen>
      {showsFavorites ? (
        <FavoritesBar items={favoriteItems} onHeight={setFavoritesHeight} />
      ) : null}
    </>
  );
}
