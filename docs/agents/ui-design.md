# UI: design scales

Colour rules are in `packages/ui/CLAUDE.md`.

New components must follow these scales. When an existing component
disagrees, prefer the scale for new code; don't mass-refactor.

## Radius

| Element | Class |
|---|---|
| Cards (ToolCard, CalculatorCard) | `rounded-2xl` |
| Buttons, inputs, icon tiles | `rounded-xl` (the 28px title-bar tile: `rounded-lg`) |
| Badges, tags, small controls | `rounded-lg` |
| Modals, dialogs | `rounded-2xl` |
| Large hero/preview panels (border calculator) | `rounded-3xl` |
| Pills, avatars, FABs | `rounded-full` |

## Type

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

## Spacing

- Card padding: `p-4` (default) / `p-5` (roomy) / `p-3.5 sm:p-4` (compact).
- Grid gaps: `gap-4` (page sections: `gap-4 lg:gap-6`).
- Icon-to-text: `gap-3` or `gap-4`.

## Elevation

`shadow-lg` = hover lift, `shadow-xl` = overlays. Resting surfaces get a border
(`border-[color:var(--color-border-secondary)]`), not a shadow.

Note on `shadow-subtle`: several existing components carry this class, but no
`--shadow-subtle` token exists, so Tailwind emits no shadow rule for it. It
survives only as a selector hook for one darkroom-theme rule in `theme.css`.
Don't reach for it in new code expecting a visible shadow.

## Motion and focus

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
