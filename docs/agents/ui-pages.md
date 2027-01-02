# UI: page titles and results lists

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
