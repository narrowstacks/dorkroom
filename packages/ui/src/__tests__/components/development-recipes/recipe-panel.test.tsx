import '@testing-library/jest-dom/vitest';
import type { Combination, Developer, Film } from '@dorkroom/api';
import {
  buildRecipeIndex,
  type DevelopmentCombinationView,
  getCalculationSource,
  getSpeedChoices,
  getTemperatureChoices,
} from '@dorkroom/logic';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RecipePanel,
  type RecipePanelProps,
} from '../../../components/development-recipes/recipe-panel';
import { recipeRowsToPickerOptions } from '../../../components/development-recipes/recipe-picker-option';
import { RecipeTemperatureChip } from '../../../components/development-recipes/recipe-temperature-chip';
import { TemperatureProvider } from '../../../contexts/temperature-context';
import { VolumeProvider } from '../../../contexts/volume-context';

const TIMESTAMP = '2026-01-01T00:00:00.000Z';

const film: Film = {
  id: 1,
  uuid: 'f1',
  slug: 'hp5',
  name: 'HP5 Plus',
  brand: 'Ilford',
  isoSpeed: 400,
  colorType: 'bw',
  grainStructure: null,
  description: 'A classic.',
  manufacturerNotes: null,
  reciprocityFailure: null,
  discontinued: false,
  staticImageUrl: null,
  imageCredit: null,
  imageSourceUrl: null,
  aliases: [],
  baseFilmSlug: null,
  dateAdded: TIMESTAMP,
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
};

const developer: Developer = {
  id: 1,
  uuid: 'd1',
  slug: 'dd-x',
  name: 'DD-X',
  manufacturer: 'Ilford',
  type: 'concentrate',
  description: 'A liquid developer.',
  filmOrPaper: true,
  dilutions: [],
  mixingInstructions: null,
  storageRequirements: null,
  safetyNotes: null,
  imageCredit: null,
  imageSourceUrl: null,
  notes: null,
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
};

const make = (
  uuid: string,
  overrides: Partial<Combination> = {},
  source: 'api' | 'custom' = 'api'
): DevelopmentCombinationView => ({
  combination: {
    id: 1,
    uuid,
    name: uuid,
    filmStockId: 'f1',
    filmSlug: 'hp5',
    developerId: 'd1',
    developerSlug: 'dd-x',
    shootingIso: 400,
    dilutionId: null,
    customDilution: '1+4',
    temperatureC: 20,
    temperatureF: 68,
    timeMinutes: 9.5,
    agitationMethod: '',
    agitationSchedule: null,
    pushPull: 0,
    tags: [],
    notes: null,
    infoSource: null,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  },
  film,
  developer,
  source,
});

/** Mirrors how the page feeds the panel: choices come from the logic functions. */
function Harness({
  pair,
  initial,
  ...props
}: {
  pair: DevelopmentCombinationView[];
  initial: DevelopmentCombinationView;
} & Partial<RecipePanelProps>) {
  const [view, setView] = useState(initial);
  return (
    <RecipePanel
      view={view}
      film={film}
      onSelectRecipe={setView}
      temperatureChoices={getTemperatureChoices(pair, view)}
      speedChoices={getSpeedChoices(pair, view, 400)}
      calculationSource={getCalculationSource(
        buildRecipeIndex(pair, [film], [developer]),
        view
      )}
      isSaved={false}
      onToggleSaved={vi.fn()}
      onCopyLink={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      {...props}
    />
  );
}

const renderPanel = (
  pair: DevelopmentCombinationView[],
  props: Partial<RecipePanelProps> = {}
) =>
  render(
    <TemperatureProvider>
      <VolumeProvider>
        <Harness pair={pair} initial={pair[0]} {...props} />
      </VolumeProvider>
    </TemperatureProvider>
  );

const single = make('only');

/** A readout tile: its label's `dt` and the `dd` beside it. */
const tile = (label: string): HTMLElement => {
  const term = screen.getByText(label, { selector: 'dt' });
  if (!term.parentElement) throw new Error(`No tile for ${label}`);
  return term.parentElement;
};

describe('RecipePanel', () => {
  beforeEach(() => {
    localStorage.clear();
    // user-event's radio arrow-key walk needs CSS.escape, which this DOM lacks.
    window.CSS.escape ??= (value: string) => value.replace(/[^\w-]/g, '\\$&');
  });
  afterEach(cleanup);

  it('shows the time, with the temperature in both units beside it', () => {
    renderPanel([single]);
    expect(screen.getByText('9:30')).toBeInTheDocument();
    expect(tile('Temp')).toHaveTextContent('Temp68°F20°C');
    // Beside the time, as a unit; the sentence for screen readers stays whole.
    expect(
      screen.getByText('minutes').closest('[aria-hidden="true"]')
    ).not.toBeNull();
  });

  it('gives all the text of a warm temperature the colour its tint needs', () => {
    // The page's own text colours match the tint in darkroom and high contrast.
    renderPanel([make('warm', { temperatureC: 24, temperatureF: 75.2 })]);
    const warm = tile('Temp');
    const needed = 'text-[color:var(--color-temp-high-text)]';
    expect(within(warm).getByText('Temp')).toHaveClass(needed);
    expect(within(warm).getByText(/^75/)).toHaveClass(needed);
    expect(warm.querySelector('.text-primary, .text-tertiary')).toBeNull();
  });

  it('reads the time in one announcement', () => {
    renderPanel([single]);
    expect(
      screen.getByText('Development time 9 minutes 30 seconds at 20°C and 68°F')
    ).toBeInTheDocument();
  });

  it('leaves agitation out when the recipe has none', () => {
    renderPanel([single]);
    expect(screen.queryByText('Agitation')).toBeNull();
  });

  it('shows a whole number of hours as hours, and reads it so', () => {
    renderPanel([make('long', { timeMinutes: 480 })]);
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('hours')).toBeInTheDocument();
    expect(
      screen.getByText(/^Development time 8 hours at/)
    ).toBeInTheDocument();
  });

  it('keeps a long time in minutes when it is not whole hours', () => {
    renderPanel([make('long', { timeMinutes: 150 })]);
    expect(screen.getByText('150:00')).toBeInTheDocument();
  });

  it('names a letter dilution in its tile', () => {
    const lettered = {
      ...make('b', { customDilution: null, dilutionId: '2' }),
      developer: {
        ...developer,
        dilutions: [{ id: '2', name: 'Dilution B', dilution: '1:31' }],
      },
    };
    renderPanel([lettered]);
    expect(tile('Dilution')).toHaveTextContent('Dilution1:31Dilution B');
  });

  it("shows a custom recipe's name beside its source", () => {
    renderPanel([make('c', { name: 'Winter tap water' }, 'custom')]);
    expect(
      screen.getByText('Your recipe, “Winter tap water”')
    ).toBeInTheDocument();
  });

  it('shows the name of an imported custom recipe with its source link', () => {
    renderPanel([
      make(
        'c',
        {
          name: 'Winter tap water',
          infoSource: 'https://www.filmdev.org/recipe/1',
        },
        'custom'
      ),
    ]);
    expect(
      screen.getByText('Your recipe, “Winter tap water”')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /FilmDev\.org/ })).toBeVisible();
  });

  it('shows a stored agitation value as stored', () => {
    renderPanel([
      make('a', { agitationSchedule: '30s first, then 10s per minute' }),
    ]);
    expect(
      screen.getByText('30s first, then 10s per minute')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Agitation').nextElementSibling
    ).not.toHaveTextContent('Not in source');
  });

  it('links the source', () => {
    renderPanel([
      make('s', { infoSource: 'https://www.filmdev.org/recipe/1' }),
    ]);
    expect(screen.getByRole('link', { name: /FilmDev\.org/ })).toHaveAttribute(
      'href',
      'https://www.filmdev.org/recipe/1'
    );
  });

  it('draws no choice chips when the source has no alternatives', () => {
    renderPanel([single]);
    expect(
      screen.queryByRole('radiogroup', { name: 'Temperature' })
    ).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'Speed' })).toBeNull();
  });

  describe('a time for another temperature', () => {
    const base = make('t20', { timeMinutes: 8 });
    const warm = make('t24', {
      temperatureC: 24,
      temperatureF: 75.2,
      timeMinutes: 6,
    });
    const open = () =>
      fireEvent.click(
        screen.getByRole('button', { name: 'Working at another temperature?' })
      );
    const type = (value: string) =>
      fireEvent.change(
        screen.getByRole('spinbutton', { name: /Your temperature/ }),
        { target: { value } }
      );
    const result = () => screen.findByText(/^Calculated, not published: /);

    beforeEach(() =>
      localStorage.setItem('dorkroom-temperature-unit', 'celsius')
    );

    it('is calculated, labelled in words, and leaves the big time alone', async () => {
      renderPanel([base]);
      open();
      type('24');
      const spoken = await result();
      expect(spoken).toHaveTextContent(
        'Calculated, not published: 5 minutes 30 seconds at 24°C, from the published 8 minutes at 20°C.'
      );
      expect(spoken.closest('output')).not.toBeNull();
      expect(
        screen.getByText('Development time 8 minutes at 20°C and 68°F')
      ).toBeInTheDocument();
      expect(screen.queryByText(/can be uneven/)).toBeNull();
      expect(
        screen.getByRole('link', { name: "Ilford's temperature chart" })
      ).toHaveAttribute('href', expect.stringContaining('ilfordphoto.com'));
    });

    it('keeps the entry when the unit changes', async () => {
      renderPanel([base]);
      open();
      type('24');
      await result();
      fireEvent.click(
        screen.getByRole('switch', { name: 'Switch to Fahrenheit' })
      );
      expect(
        screen.getByRole('spinbutton', { name: 'Your temperature in °F' })
      ).toHaveValue(75);
      expect(await result()).toHaveTextContent(
        '5 minutes 30 seconds at 75°F, from the published 8 minutes at 68°F'
      );
    });

    it('warns about a time under 5:00', async () => {
      renderPanel([make('short', { timeMinutes: 6 })]);
      open();
      type('24');
      expect(await screen.findByText(/can be uneven/)).toBeInTheDocument();
    });

    it('offers the published recipe instead, and keeps focus on opening it', async () => {
      renderPanel([base, warm]);
      open();
      type('24');
      fireEvent.click(
        await screen.findByRole('button', { name: 'Open the 24°C recipe' })
      );
      expect(
        screen.getByText(/^Development time 6 minutes at 24°C/)
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Working at another temperature?' })
      ).toHaveFocus();
      expect(screen.queryByText(/^Calculated, not published/)).toBeNull();
    });

    it.each([
      ['30', "Ilford's chart only covers 18 to 27°C."],
      ['27', /gives no time here: development would be too short/],
    ])('says why there is no time at %s°C', async (value, reason) => {
      renderPanel([make('short', { timeMinutes: 5 })]);
      open();
      type(value);
      expect(await screen.findByText(reason)).toBeInTheDocument();
    });

    it('says there is no 20°C time without asking for a temperature', () => {
      renderPanel([warm]);
      open();
      expect(
        screen.getByText(/^No time is published at 20°C/)
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('spinbutton', { name: /Your temperature/ })
      ).toBeNull();
    });

    it('is not offered when the process is not known to be black and white', () => {
      renderPanel([base], {
        calculationSource: { kind: 'declined', reason: 'process' },
      });
      expect(
        screen.queryByRole('button', { name: /another temperature/ })
      ).toBeNull();
    });
  });

  describe('with alternatives', () => {
    const pair = [
      make('t20', { timeMinutes: 9.5 }),
      make('t24', { temperatureC: 24, temperatureF: 75.2, timeMinutes: 7 }),
      make('i800', { shootingIso: 800, timeMinutes: 11 }),
      make('i1600warm', {
        shootingIso: 1600,
        temperatureC: 24,
        temperatureF: 75.2,
        timeMinutes: 12.5,
      }),
    ];

    it('lists temperature choices with their times as radios', () => {
      renderPanel(pair);
      const group = screen.getByRole('radiogroup', { name: 'Temperature' });
      expect(
        within(group).getByRole('radio', { name: '68°F, 9 minutes 30 seconds' })
      ).toBeChecked();
      expect(
        within(group).getByRole('radio', { name: '75°F, 7 minutes' })
      ).not.toBeChecked();
    });

    it('follows the C/F unit in chip labels', () => {
      localStorage.setItem('dorkroom-temperature-unit', 'celsius');
      renderPanel(pair);
      const group = screen.getByRole('radiogroup', { name: 'Temperature' });
      expect(
        within(group).getByRole('radio', { name: '24°C, 7 minutes' })
      ).toBeInTheDocument();
    });

    it('lists speed choices and names the temperature of one published elsewhere', () => {
      renderPanel(pair);
      const group = screen.getByRole('radiogroup', { name: 'Speed' });
      expect(
        within(group).getByRole('radio', {
          name: 'EI 400, 9 minutes 30 seconds, box speed',
        })
      ).toBeChecked();
      expect(
        within(group).getByRole('radio', {
          name: 'EI 800, 11 minutes',
        })
      ).toBeInTheDocument();
      expect(
        within(group).getByRole('radio', {
          name: 'EI 1600, 12 minutes 30 seconds, at 75°F',
        })
      ).toBeInTheDocument();
    });

    it('selects a recipe on click and moves the checked chip', () => {
      renderPanel(pair);
      fireEvent.click(
        screen.getByRole('radio', { name: 'EI 800, 11 minutes' })
      );
      expect(
        screen.getByText(/^Development time 11 minutes/)
      ).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /^EI 800/ })).toBeChecked();
    });

    it('moves with arrow keys, keeping one tab stop', async () => {
      const user = userEvent.setup();
      renderPanel(pair);
      const group = screen.getByRole('radiogroup', { name: 'Speed' });
      for (let i = 0; i < 20 && !group.contains(document.activeElement); i++) {
        await user.tab();
      }
      expect(within(group).getByRole('radio', { checked: true })).toHaveFocus();
      await user.keyboard('{ArrowRight}');
      const checked = within(group).getByRole('radio', { checked: true });
      expect(checked).toHaveAccessibleName(/^EI 800/);
      expect(checked).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(
        within(group).getByRole('radio', { checked: true })
      ).toHaveAccessibleName(/^EI 400/);
    });

    it('marks the selected chip with a heavier border and no icon', () => {
      renderPanel(pair);
      const group = screen.getByRole('radiogroup', { name: 'Speed' });
      const [selected, other] = within(group).getAllByRole('radio');
      expect(selected).toBeChecked();
      expect(selected.parentElement?.querySelector('svg')).toBeNull();
      const chip = (radio: HTMLElement) => radio.nextElementSibling;
      expect(chip(selected)).toHaveClass(
        'shadow-[inset_0_0_0_var(--recipe-selected-ring,1px)_var(--color-brand)]'
      );
      expect(chip(other)).not.toHaveClass(
        'shadow-[inset_0_0_0_var(--recipe-selected-ring,1px)_var(--color-brand)]'
      );
    });

    it('keeps the chip off the bare border class that high contrast repaints', () => {
      renderPanel(pair);
      for (const radio of screen.getAllByRole('radio')) {
        const classes = (radio.nextElementSibling?.className ?? '').split(' ');
        expect(classes).toContain('border-1');
        expect(classes).not.toContain('border');
      }
    });

    it('keeps chip targets at least 44px', () => {
      renderPanel(pair);
      for (const radio of screen.getAllByRole('radio')) {
        expect(radio.nextElementSibling?.className).toContain('min-h-11');
      }
    });
  });

  describe('mixing', () => {
    it('offers 300, 500 and 1000 ml and a free input', () => {
      renderPanel([single]);
      const presets = screen.getByRole('radiogroup', {
        name: 'Total volume presets',
      });
      expect(
        within(presets)
          .getAllByRole('radio')
          .map((r) => r.getAttribute('aria-label'))
      ).toEqual(['300 ml', '500 ml', '1000 ml']);
      expect(screen.getByRole('radio', { name: '500 ml' })).toBeChecked();
      expect(screen.getByLabelText('Total volume')).toHaveValue(500);
    });

    it('gives developer and water for 1+4', () => {
      renderPanel([single]);
      fireEvent.click(screen.getByRole('radio', { name: '1000 ml' }));
      expect(screen.getByText('200 ml')).toBeInTheDocument();
      expect(screen.getByText('800 ml')).toBeInTheDocument();
    });

    it('accepts a typed volume and unchecks the presets', () => {
      renderPanel([single]);
      fireEvent.change(screen.getByLabelText('Total volume'), {
        target: { value: '350' },
      });
      expect(screen.getByText('70 ml')).toBeInTheDocument();
      for (const radio of within(
        screen.getByRole('radiogroup', { name: 'Total volume presets' })
      ).getAllByRole('radio')) {
        expect(radio).not.toBeChecked();
      }
    });

    it('keeps the volume when the recipe changes', () => {
      const pair = [
        make('a'),
        make('b', { shootingIso: 800, timeMinutes: 11 }),
      ];
      renderPanel(pair);
      fireEvent.change(screen.getByLabelText('Total volume'), {
        target: { value: '350' },
      });
      fireEvent.click(screen.getByRole('radio', { name: /^EI 800/ }));
      expect(screen.getByLabelText('Total volume')).toHaveValue(350);
      fireEvent.click(screen.getByRole('radio', { name: '1000 ml' }));
      fireEvent.click(screen.getByRole('radio', { name: /^EI 400/ }));
      expect(screen.getByRole('radio', { name: '1000 ml' })).toBeChecked();
    });

    it('says nothing needs mixing for stock', () => {
      renderPanel([make('stock', { customDilution: 'Stock' })]);
      expect(
        screen.getByText(/No mixing needed: use developer stock/)
      ).toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: '300 ml' })).toBeNull();
    });
  });

  describe('actions', () => {
    it('saves, copies the link and switches units on the wide layout', () => {
      const onToggleSaved = vi.fn();
      const onCopyLink = vi.fn();
      renderPanel([single], { onToggleSaved, onCopyLink });
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
      expect(onToggleSaved).toHaveBeenCalledTimes(1);
      expect(onCopyLink).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole('switch', { name: /Switch to/ })
      ).toBeInTheDocument();
    });

    it('reflects the saved state', () => {
      renderPanel([single], { isSaved: true });
      expect(screen.getByRole('button', { name: 'Saved' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    });

    it('puts the source, Save and Copy link after the mixer on the phone, without the unit toggle', () => {
      renderPanel([single], { layout: 'phone' });
      const mixer = screen.getByRole('heading', { name: 'Mix it' });
      for (const later of [
        screen.getByText('Source'),
        screen.getByRole('button', { name: 'Save' }),
        screen.getByRole('button', { name: 'Copy link' }),
      ]) {
        expect(
          mixer.compareDocumentPosition(later) &
            Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
      }
      expect(screen.queryByRole('switch', { name: /Switch to/ })).toBeNull();
    });

    it('hides the title and subtitle on the phone, keeping the heading for focus', () => {
      renderPanel([single], { layout: 'phone' });
      const heading = screen.getByRole('heading', { level: 2 });
      expect(heading).toHaveClass('sr-only');
      expect(heading).toHaveAttribute('tabindex', '-1');
      expect(heading.nextElementSibling?.tagName).not.toBe('P');
    });

    it('fits the phone time and "minutes" together at 320px', () => {
      renderPanel([single], { layout: 'phone' });
      expect(screen.getByText('minutes').className).toContain('text-base');
      expect(
        screen.getByText('minutes').previousElementSibling?.className
      ).toContain('text-6xl');
    });

    it('offers Edit and Delete on a custom recipe only', () => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      const custom = make('c', {}, 'custom');
      const { unmount } = renderPanel([custom], { onEdit, onDelete });
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      expect(onEdit).toHaveBeenCalledTimes(1);
      expect(onDelete).toHaveBeenCalledTimes(1);
      unmount();

      renderPanel([single], { onEdit, onDelete });
      expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    });
  });

  it('names the recipe in a heading and prefers the film prop', () => {
    const sibling: Film = {
      ...film,
      slug: 'arista',
      name: 'Arista EDU',
      brand: 'Freestyle',
    };
    renderPanel([single], { film: sibling });
    expect(
      screen.getByRole('heading', {
        name: 'Freestyle Arista EDU in Ilford DD-X',
      })
    ).toBeInTheDocument();
  });

  it('names the preferred film in the Film section too', () => {
    const sibling: Film = { ...film, slug: 'arista', name: 'Arista EDU' };
    renderPanel([single], { film: sibling });
    expect(screen.getByRole('button', { name: /Film/ })).toHaveTextContent(
      'Ilford Arista EDU'
    );
    fireEvent.click(screen.getByRole('button', { name: /Film/ }));
    expect(
      screen.getByRole('link', { name: /View in Film Database/ })
    ).toHaveAttribute('href', '/films?film=arista');
  });

  it('gives a custom film no database link', () => {
    const custom: Film = { ...film, slug: 'custom_film_123' };
    renderPanel([single], { film: custom });
    fireEvent.click(screen.getByRole('button', { name: /Film/ }));
    expect(
      screen.queryByRole('link', { name: /View in Film Database/ })
    ).toBeNull();
  });

  it('reports the Film section as expanded or not', () => {
    renderPanel([single]);
    const button = screen.getByRole('button', { name: /Film/ });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('hides the visual time from a screen reader, which gets the sentence instead', () => {
    renderPanel([single]);
    expect(
      screen.getByText('9:30').closest('[aria-hidden="true"]')
    ).not.toBeNull();
    expect(
      screen
        .getByText(/^Development time 9 minutes/)
        .closest('[aria-hidden="true"]')
    ).toBeNull();
  });

  it('puts a visible focus ring on the heading it can be sent to', () => {
    renderPanel([single]);
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading.className).toContain('focus-visible:ring-2');
  });

  it('hands the heading to headingRef', () => {
    const ref = createRef<HTMLHeadingElement>();
    renderPanel([single], { headingRef: ref });
    ref.current?.focus();
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
  });

  it('falls back to "Your recipe" for a custom recipe with no source', () => {
    renderPanel([make('c', {}, 'custom')]);
    expect(screen.getByText('Source').nextElementSibling).toHaveTextContent(
      'Your recipe'
    );
  });

  it('puts tags on the source line and draws no box for them', () => {
    const { container } = renderPanel([
      make('k', {
        infoSource: 'https://example.com/kodak.pdf',
        tags: ['official-kodak'],
        notes: null,
      }),
    ]);
    const tag = screen.getByText('official kodak');
    expect(tag.closest('dd')).toContainElement(
      screen.getByRole('link', { name: /View source/ })
    );
    expect(container.querySelectorAll('.bg-border-muted')).not.toContain(
      tag.parentElement
    );
  });

  it('keeps the notes box for notes alone', () => {
    renderPanel([make('k', { notes: 'Agitate gently.', tags: ['x'] })]);
    expect(screen.getByText('Agitate gently.').parentElement).toHaveClass(
      'bg-border-muted'
    );
    expect(screen.getByText('x').closest('dd')).not.toBeNull();
  });

  it('puts the actions directly under the title on the wide layout', () => {
    renderPanel([make('k')]);
    const title = screen.getByRole('heading', { level: 2 });
    const save = screen.getByRole('button', { name: 'Save' });
    expect(title.contains(save)).toBe(false);
    expect(title.nextElementSibling?.contains(save)).toBe(true);
    expect(title.closest('header')).toHaveClass('flex-col');
  });

  it('labels a row whose dilution is lost as unknown, not Stock', () => {
    const view = {
      ...make('k', { customDilution: null, dilutionId: '2' }),
      developer: undefined,
    };
    const [option] = recipeRowsToPickerOptions(
      [{ view, dilution: 'Stock', temperatureDiffers: false }],
      { unit: 'celsius' }
    );
    expect(option.label).toContain('Dilution not known');
  });

  it('says the dilution is unknown when its developer is gone, with no mixer', () => {
    renderPanel([
      {
        ...make('k', { customDilution: null, dilutionId: '2' }),
        developer: undefined,
      },
    ]);
    expect(screen.getAllByText(/Dilution not known/).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Total volume')).toBeNull();
    expect(screen.queryByText(/use developer stock/i)).toBeNull();
  });

  describe('a listed dilution with no ratio', () => {
    const listedAs = (name: string) => ({
      ...make('k', { customDilution: null, dilutionId: '2' }),
      developer: { ...developer, dilutions: [{ id: '2', name, dilution: '' }] },
    });

    it('shows its name once and gives no amounts', () => {
      renderPanel([listedAs('Dilution B')]);
      expect(screen.getAllByText('Dilution B')).toHaveLength(1);
      expect(screen.queryByText(/stock|undiluted/i)).toBeNull();
      expect(screen.queryByLabelText('Total volume')).toBeNull();
      expect(screen.getByText(/^Unable to parse dilution/)).toBeInTheDocument();
    });

    it('is Stock only when it is named so', () => {
      renderPanel([listedAs('Stock')]);
      expect(screen.getByText(/use developer stock/i)).toBeInTheDocument();
    });
  });

  it('keeps a 44px target on the source link and the volume input', () => {
    renderPanel([make('k', { infoSource: 'https://example.com/x' })]);
    expect(
      screen.getByRole('link', { name: /View source/ }).className
    ).toContain('min-h-11');
    expect(screen.getByLabelText('Total volume').className).toContain(
      'min-h-11'
    );
  });

  it('shows no chip group for a single temperature, whatever the page passes', () => {
    const only = make('x');
    render(
      <TemperatureProvider>
        <VolumeProvider>
          <RecipePanel
            view={only}
            film={film}
            onSelectRecipe={vi.fn()}
            temperatureChoices={getTemperatureChoices([only], only)}
            speedChoices={[]}
            isSaved={false}
            onToggleSaved={vi.fn()}
            onCopyLink={vi.fn()}
            onEdit={vi.fn()}
            onDelete={vi.fn()}
          />
        </VolumeProvider>
      </TemperatureProvider>
    );
    expect(
      screen.queryByRole('radiogroup', { name: 'Temperature' })
    ).toBeNull();
  });

  it.each([
    [{ shootingIso: 400 }, 'box speed'],
    [{ shootingIso: 800 }, 'push +1'],
    [{ shootingIso: 200 }, 'pull -1'],
    [{ shootingIso: 640 }, 'push +⅔'],
    [{ shootingIso: 320 }, 'pull -⅓'],
    [{ shootingIso: 1000 }, 'push +1⅓'],
    [{ shootingIso: 420 }, 'near box speed'],
  ])('describes %j against box speed in the EI tile', (overrides, text) => {
    renderPanel([make('s', overrides)]);
    expect(tile('EI')).toHaveTextContent(text);
  });

  it('puts the dilution and its total parts in a tile beside the time', () => {
    renderPanel([single]);
    expect(tile('Dilution')).toHaveTextContent('Dilution1+45 parts total');
  });

  it('tints the EI tile for a push or pull and leaves box speed plain', () => {
    const { unmount } = renderPanel([make('p', { shootingIso: 1600 })]);
    expect(tile('EI').className).toContain('--color-accent');
    unmount();
    const pulled = renderPanel([make('l', { shootingIso: 200 })]);
    expect(tile('EI').className).toContain('--color-secondary');
    pulled.unmount();
    renderPanel([single]);
    expect(tile('EI').className).not.toMatch(/--color-(accent|secondary)/);
  });

  it('positions every chip label so the hidden radio can not widen the page', () => {
    renderPanel([make('a'), make('b', { shootingIso: 800, timeMinutes: 11 })]);
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.parentElement?.className).toContain('relative');
    }
  });

  it('sizes chip groups by height only on the wide layout', () => {
    const pair = [make('a'), make('b', { shootingIso: 800, timeMinutes: 11 })];
    const { unmount } = renderPanel(pair, { layout: 'phone' });
    expect(
      screen.getByRole('radiogroup', { name: 'Speed' }).parentElement?.className
    ).not.toContain('basis-64');
    unmount();
    renderPanel(pair, { layout: 'wide' });
    expect(
      screen.getByRole('radiogroup', { name: 'Speed' }).parentElement?.className
    ).toContain('basis-64');
  });

  it('shows Speed without Temperature when only speeds are published', () => {
    renderPanel([make('a'), make('b', { shootingIso: 800, timeMinutes: 11 })]);
    expect(
      screen.getByRole('radiogroup', { name: 'Speed' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('radiogroup', { name: 'Temperature' })
    ).toBeNull();
  });

  it('measures the speed against the film prop, not view.film', () => {
    const rated: Film = { ...film, isoSpeed: 800 };
    renderPanel([make('s', { shootingIso: 800 })], { film: rated });
    expect(tile('EI')).toHaveTextContent('box speed');
  });

  it('shows no banner above the time', () => {
    renderPanel([
      make('w', { shootingIso: 1600, temperatureC: 26, temperatureF: 78.8 }),
    ]);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/stops/)).toBeNull();
  });

  it('reads a Fahrenheit-stored custom recipe at a non-standard temperature', () => {
    renderPanel([
      make(
        'f',
        { temperatureF: 75, temperatureC: 23.89, timeMinutes: 8 },
        'custom'
      ),
    ]);
    expect(tile('Temp')).toHaveTextContent('Temp75°FHigh · 23.9°C');
    expect(screen.getByText(/at 23\.9°C and 75°F/)).toBeInTheDocument();
  });

  it('keeps the film and developer sections and the notes', () => {
    renderPanel([
      make('n', { notes: 'Rate at box speed.', tags: ['official-ilford'] }),
    ]);
    fireEvent.click(screen.getByRole('button', { name: /Film/ }));
    expect(screen.getByText('A classic.')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /View in Film Database/ })
    ).toHaveAttribute('href', '/films?film=hp5');
    fireEvent.click(screen.getByRole('button', { name: /Developer/ }));
    expect(screen.getByText('A liquid developer.')).toBeInTheDocument();
    expect(screen.getByText('Rate at box speed.')).toBeInTheDocument();
  });
});

describe('RecipePanel temperature flag', () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  const warm = make('w', {
    temperatureC: 24,
    temperatureF: 75.2,
    timeMinutes: 7,
  });

  it.each(['wide', 'phone'] as const)(
    'flags it in the temperature tile on the %s layout',
    (layout) => {
      renderPanel([warm], { layout });
      expect(tile('Temp')).toHaveTextContent('Temp75°FHigh · 24°C');
      expect(screen.queryByText(/^at /)).toBeNull();
    }
  );

  it('follows the user unit', () => {
    localStorage.setItem('dorkroom-temperature-unit', 'celsius');
    renderPanel([warm]);
    expect(tile('Temp')).toHaveTextContent('Temp24°CHigh · 75°F');
  });

  it('flags a cold recipe the same way', () => {
    localStorage.setItem('dorkroom-temperature-unit', 'celsius');
    renderPanel([make('c', { temperatureC: 18, temperatureF: 64.4 })]);
    expect(tile('Temp')).toHaveTextContent('Temp18°CLow · 64°F');
  });

  it('keeps the tile plain at 20C, within the tolerance', () => {
    localStorage.setItem('dorkroom-temperature-unit', 'celsius');
    renderPanel([single]);
    expect(tile('Temp')).toHaveTextContent('Temp20°C68°F');
    expect(tile('Temp').className).not.toContain('temp-high');
    expect(screen.queryByText(/High|Low/)).toBeNull();
  });

  it('says the temperature once to a screen reader, with what it means', () => {
    localStorage.setItem('dorkroom-temperature-unit', 'celsius');
    renderPanel([warm]);
    expect(
      screen.getByText(
        'Development time 7 minutes at 24°C and 75°F, high temperature'
      )
    ).toBeInTheDocument();
    expect(tile('Temp')).toHaveAttribute('aria-hidden', 'true');
  });

  it('marks high and low with a border style as well as colour', () => {
    const { unmount } = renderPanel([warm]);
    expect(tile('Temp').className).toContain('--temp-high-border-style');
    unmount();
    renderPanel([make('c', { temperatureC: 18, temperatureF: 64.4 })]);
    expect(tile('Temp').className).toContain('--temp-low-border-style');
  });
});

describe('RecipeTemperatureChip', () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  const chip = (temperatureC: number, temperatureF: number) =>
    render(
      <TemperatureProvider>
        <RecipeTemperatureChip
          temperatureC={temperatureC}
          temperatureF={temperatureF}
        />
      </TemperatureProvider>
    );

  it('renders nothing at 20C', () => {
    const { container } = chip(20, 68);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing inside the tolerance', () => {
    expect(chip(20.06, 68.1).container).toBeEmptyDOMElement();
  });

  it('uses the sun icon for High', () => {
    const { container } = chip(24, 75.2);
    expect(container.querySelector('svg')).toHaveClass(
      'lucide-thermometer-sun'
    );
  });

  it('inverts the icon on the filled High chip only', () => {
    chip(24, 75.2);
    expect(screen.getByText(/High temp/)).toHaveClass('darkroom-invert-icon');
    cleanup();
    chip(18, 64.4);
    expect(screen.getByText(/Low temp/)).not.toHaveClass(
      'darkroom-invert-icon'
    );
  });

  it('takes High and Low from their own tokens, not the surface', () => {
    chip(24, 75.2);
    const high = screen.getByText(/High temp/).className;
    expect(high).toContain('--color-temp-high-bg');
    expect(high).toContain('--temp-high-border-style');
    expect(high).not.toContain('border-current');
    cleanup();
    chip(18, 64.4);
    expect(screen.getByText(/Low temp/).className).toContain(
      '--color-temp-low-text'
    );
  });

  it('adds the other unit only when asked', () => {
    localStorage.setItem('dorkroom-temperature-unit', 'celsius');
    render(
      <TemperatureProvider>
        <RecipeTemperatureChip
          temperatureC={24}
          temperatureF={75.2}
          bothUnits
        />
      </TemperatureProvider>
    );
    expect(screen.getByText('High temp 24°C (75°F)')).toBeInTheDocument();
  });

  it('renders just past the tolerance', () => {
    chip(20.1, 68.2);
    expect(screen.getByText('High temp 68.2°F')).toBeInTheDocument();
  });

  it('says "Low temp" below, with a snowflake icon', () => {
    localStorage.setItem('dorkroom-temperature-unit', 'celsius');
    const { container } = chip(18, 64.4);
    expect(screen.getByText('Low temp 18°C')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
  });

  it('reads a Fahrenheit-stored custom recipe at 75F', () => {
    chip(23.89, 75);
    expect(screen.getByText('High temp 75°F')).toBeInTheDocument();
  });

  it('avoids the bare border class', () => {
    chip(24, 75.2);
    const classes = screen.getByText(/High temp/).className.split(' ');
    expect(classes).toContain('[border-width:1px]');
    expect(classes).not.toContain('border');
  });
});
