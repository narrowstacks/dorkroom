# @dorkroom/ui

Shared UI components for the Dorkroom web app. Web only: the iOS app has its own
components and shares `@dorkroom/logic` instead.

## Before You Start

1. **Check current Tailwind CSS 4 docs** (Context7 when connected) before making changes
2. **Watch for circular dependencies** between @dorkroom packages

## Structure

```
src/
├── components/            # Reusable UI components, grouped by feature
│   ├── border-calculator/ calculator/ development-recipes/ films/
│   ├── marketing/ resize/ results/
│   └── *.tsx              # Cross-cutting primitives (modal, select, number-input, …)
├── contexts/              # Theme + unit contexts (measurement, temperature, volume)
├── forms/                 # Form-specific components
├── hooks/                 # Custom React hooks
├── lib/                   # Utilities (cn, themes, color, select-options, …)
├── types/                 # Ambient declarations (assets)
├── index.ts               # Root entry point
└── calculator.ts, border-calculator.ts,
    development-recipes.ts, films.ts    # Additional entry points
```

## Entry points

`package.json` `exports` publishes six entry points, and all six are fair game
from apps:

| Import | Contents |
| --- | --- |
| `@dorkroom/ui` | Shared primitives and cross-cutting components |
| `@dorkroom/ui/forms` | Form field components |
| `@dorkroom/ui/calculator` | Calculator shell and layout pieces |
| `@dorkroom/ui/border-calculator` | Border-calculator-specific components |
| `@dorkroom/ui/development-recipes` | Recipe workbench pieces: panel, pickers, search, scope filter, forms, modals |
| `@dorkroom/ui/films` | Film toolbar, results table and list, film page, photos |

The split keeps route-specific bundles out of the root barrel. A component used
by exactly one feature belongs on that feature's entry point, not in
`index.ts`. Anything **not** listed above is an internal path: never import
`@dorkroom/ui/src/...` or `@dorkroom/ui/components/...`.

## Key Patterns

### Components

- PascalCase names, kebab-case files
- Props interface: `ComponentNameProps`
- Use `cn()` for conditional Tailwind classes
- Accept optional `className` prop for overrides

### Form Components

Must work with TanStack Form:

- Accept `value` and `onChange` for controlled behavior
- Support optional `error` prop
- Include `label` for accessibility

### Icons

Use `lucide-react` with `className` for sizing:

```tsx
<Camera className="h-5 w-5" />
```

## Design conventions

New components must follow these scales. When an existing component
disagrees, prefer the scale for new code; don't mass-refactor.

### Color

- ONLY theme variables: `var(--color-*)` (and accent variants `var(--accent-*)`).
- Never raw Tailwind palette classes (`text-indigo-400`). The four themes
  (dark / light / high-contrast / darkroom) restyle variables, not classes.
- Tailwind usage: `text-[color:var(--color-text-primary)]` for classes;
  inline `style` only where a class can't express it (dynamic var names).
- Theme tokens are defined in `apps/dorkroom/src/styles/theme.css`, one block
  per `[data-theme]`. Adding a token means adding it to every theme.
- Hover and focus colour changes are Tailwind variants on those tokens
  (`hover:bg-accent hover:text-background`), never `onMouseEnter`/`onMouseLeave`
  handlers writing `element.style`. An inline `style` colour beats a variant
  class, so move any property that changes on hover out of `style` and into
  classes. Hover surfaces a monochrome theme could paint invisible
  (`hover:bg-hover-surface`) are guarded by
  `apps/dorkroom/src/styles/__tests__/hover-contrast.test.ts`.

### Radius

| Element | Class |
|---|---|
| Cards (ToolCard, CalculatorCard) | `rounded-2xl` |
| Buttons, inputs, icon tiles | `rounded-xl` (the 28px title-bar tile: `rounded-lg`) |
| Badges, tags, small controls | `rounded-lg` |
| Modals, dialogs | `rounded-2xl` |
| Large hero/preview panels (border calculator) | `rounded-3xl` |
| Pills, avatars, FABs | `rounded-full` |

### Type

| Role | Classes |
|---|---|
| Tool page title (`PageTitleBar`) | `text-lg font-semibold tracking-tight` |
| Content page title (settings, privacy, 404) | `text-3xl md:text-4xl font-semibold tracking-tight` |
| Section heading | `text-xl font-semibold` |
| Card title | `font-semibold` (base size) |
| Body / descriptions | `text-sm` |
| Captions, labels, eyebrows | `text-xs` (never `text-[10px]`) |

Weights: `font-medium` = emphasis, `font-semibold` = headings,
`font-bold` = stat values only.

### Spacing

- Card padding: `p-4` (default) / `p-5` (roomy) / `p-3.5 sm:p-4` (compact).
- Grid gaps: `gap-4` (page sections: `gap-4 lg:gap-6`).
- Icon-to-text: `gap-3` or `gap-4`.

### Elevation

`shadow-lg` = hover lift, `shadow-xl` = overlays. Resting surfaces get a border
(`border-[color:var(--color-border-secondary)]`), not a shadow.

Note on `shadow-subtle`: several existing components carry this class, but no
`--shadow-subtle` token exists, so Tailwind emits no shadow rule for it. It
survives only as a selector hook for one darkroom-theme rule in `theme.css`.
Don't reach for it in new code expecting a visible shadow.

### Motion and focus

- Transitions only (`transition-colors` / `transition-all`, default duration).
- The high-contrast and darkroom themes, plus the user's
  `data-animations-disabled="true"` setting, kill every animation and transition
  globally with `!important` (`styles/utilities.css`). So does the OS
  `prefers-reduced-motion: reduce` setting, which also overrides an in-app
  opt-in. Never rely on motion to convey state.
- Interactive elements: `focus-visible:outline-none focus-visible:ring-2
  focus-visible:ring-[color:var(--color-focus-ring)]`. Never bare
  `focus:` rings; never remove an outline without adding a ring.
  `--color-focus-ring` is a dedicated token (not `--color-border-primary`) so
  the ring stays at 3:1 or better against the surface in every theme. The
  dark/light border tokens are translucent and fail contrast for focus
  indicators.
- Scroll containers that take focus use an outline (`focus-visible:outline-2
  focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]`),
  not a ring: an inset ring is a box shadow painted under the content, so the
  cards or rows hide most of it. Where a sticky header or full-bleed rows would
  still cover the outline (the films table), draw it on the bordered wrapper
  with a `has-[…:focus-visible]:outline-*` variant instead.

## Page titles

Every tool page has exactly one `h1`, rendered by `PageTitleBar`
(`@dorkroom/ui/calculator`): a 28px accent tile, the title, an info button
that toggles the description (collapsed by default; no description, no
button) and Share/Reset at the end of the row. It has no card frame. Two
placements:

- **Title bar (default).** `CalculatorLayout` renders it through
  `CalculatorPageHeader` above the grid; a page without the layout renders
  `CalculatorPageHeader` itself. The first card starts `mt-4` below it.
  `eyebrow` shows after the title from `sm` up; `children` is an extra row
  under it.
- **Fused into the first card (opt-in).** For layout-heavy pages whose first
  card is the obvious home for the title (today: `/border`, both layouts).
  Pass `titleInCard` to `CalculatorLayout` (it then renders no header and
  takes no title props) and render `<PageTitleBar>` as the first child of that
  card, with `onShare`/`onReset` on it when the page has header actions.
  Never render both placements: one `h1` per page. If the host card can be
  absent (e.g. no calculation yet), render the `PageTitleBar` in its place so
  the `h1` survives.

New tool pages use one of these two, not a bespoke heading. The one
existing exception is `/development`, whose toolbar
(`DevelopmentActionsBar`) carries the `h1` beside the result count.

## Results lists

`/films` uses `components/results/` (`ResultsFrame`, `ResultsEmpty`, the table
heads, `VirtualTableSpacer`, the error boundary) and `lib/virtualization.ts`.
A table or list goes inside `ResultsFrame`, so the page gradient never shows
behind it. `/development` is not a results list: it is a workbench of pickers
and one recipe panel, built from `development-recipes/`.

## Accessibility

- Semantic HTML (`<button>`, `<label>`, `<input>`)
- ARIA labels where needed
- Focus states (`:focus-visible`)
- Keyboard navigation
- `bun run doctor` blocks on accessibility warnings, so a missing label fails
  the build rather than the review
- Every dialog renders through `Modal` (centred) or `ResponsiveModal`
  (drawer on mobile, `Modal` on desktop). Don't build another portal,
  backdrop or inline Drawer/Modal switch: the shell owns the portal, backdrop,
  scroll lock and Escape, so a fix there lands once. A dialog with its own
  heading passes `ariaLabelledBy`; `className` / `bodyClassName` adjust the
  panel. `__tests__/dialog-dismiss-tokens.test.ts` enforces this
- Dialog dismissal on Escape goes through the shared `useEscapeKey` hook
  (`hooks/use-escape-key.ts`). Don't add a component-local `document` keydown
  listener for it: the hook owns a single listener plus a LIFO stack so only
  one layer is dismissed per keypress. Every Escape-dismissed layer
  (modals, drawers, the theme and navigation dropdowns, the phone menu) is on
  the hook (nested controls such as SearchableSelect opt out via
  `preventDefault`)
