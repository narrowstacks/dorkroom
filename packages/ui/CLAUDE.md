# @dorkroom/ui

Shared UI components for the Dorkroom web app. Web only: the iOS app has its own
components and shares `@dorkroom/logic` instead.

## Before You Start

1. **Check the current official Tailwind CSS 4 docs** before making changes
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

Read these (from the repo root) first:

| File | Read it when |
| --- | --- |
| `docs/agents/ui-design.md` | writing or restyling a component: the radius, type, spacing, elevation, motion and focus-ring scales |
| `docs/agents/ui-pages.md` | adding a page, changing its title or header actions, or building a results table or list |

Every interactive element gets the `focus-visible` indicator from `ui-design.md`.
Every tool page has exactly one `h1`, rendered by `PageTitleBar`, except
`/development`, whose toolbar carries it.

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
