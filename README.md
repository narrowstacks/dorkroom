# Dorkroom.art

**Skip the math. Make prints!**

![Dorkroom Homepage](resources/dorkroom-homepage.webp)

[**Dorkroom.art**](https://dorkroom.art/) is a collection of specialized calculators and tools designed for analog photographers and darkroom enthusiasts. Built to keep complex exposure math, border calculations, and chemistry planning out of your way so you can focus on making beautiful prints.

![Version](https://img.shields.io/badge/Version-2026.10.30-red) [![License](https://img.shields.io/badge/License-AGPL_V3.0-blue)](https://github.com/narrowstacks/dorkroom/blob/main/LICENSE)

![React 19](https://img.shields.io/badge/React-19-61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6) ![Tailwind CSS](https://img.shields.io/badge/Tailwind-4.3.3-06B6D4) ![TanStack Query](https://img.shields.io/badge/-TanStack%20Query-red?style=flat-square&logo=react-query&logoColor=white) ![Biome](https://img.shields.io/badge/Biome-60A5FA?logo=biome&logoColor=fff)

[![Uptime Robot status](https://img.shields.io/uptimerobot/status/m801823706-109991125954deb52b9281b8?logo=vercel&link=https%3A%2F%2Fstats.uptimerobot.com%2FL75VVTPwtz)](https://stats.uptimerobot.com/L75VVTPwtz) [![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/narrowstacks/dorkroom/ci.yml?logo=github&label=CI)](https://github.com/narrowstacks/dorkroom/actions/workflows/ci.yml) [![GitHub Issues or Pull Requests](https://img.shields.io/github/issues-pr/narrowstacks/dorkroom)](https://github.com/narrowstacks/dorkroom/pulls) [![GitHub Issues or Pull Requests](https://img.shields.io/github/issues/narrowstacks/dorkroom)](https://github.com/narrowstacks/dorkroom/issues)

## What is Dorkroom?

Dorkroom provides useful calculators for darkroom printing, film development, and photography.

### **Printing Tools**

- [**Border Calculator**](https://dorkroom.art/border) - Calculate precise print borders to maintain your desired aspect ratio with the border sizes you want.
- [**Print Resizing Calculator**](https://dorkroom.art/resize) - Scale prints to be larger or smaller without endless test strips (some test strips still necessary!)
- [**Stops Calculator**](https://dorkroom.art/stops) - Translate exposure stops into seconds.
- [**Mat Cut Calculator**](https://dorkroom.art/mat) - Plan single-window mats with independent borders; get exact window openings and mat-cutter guide-bar settings.

### **Shooting Tools**

- [**Reciprocity Calculator**](https://dorkroom.art/reciprocity) - Calculate exposure time correction for long exposure (reciprocity) failure on films.
- [**Exposure Calculator**](https://dorkroom.art/exposure) - Balance aperture, shutter speed, and ISO; calculate equivalent exposures across settings.
- [**Lens Equivalency Calculator**](https://dorkroom.art/lenses) - Compare equivalent focal lengths and field of view across APS-C, Full Frame, and Medium Format.

### Film Development Resources

- [**Development Recipes**](https://dorkroom.art/development) - Film + chemistry pairings and development times with many manufacturer approved development recipes, including a volume mixer.
- [**Film Database**](https://dorkroom.art/films) - List of films and their information provided by the API.
- [**Negative Inverter**](https://dorkroom.art/negative-inverter) - Convert negatives to positives. For phone photos, it works best for black and white film, but can also be used for color film with significantly less color accuracy due to the (relatively) limited color range of phone camera files. Color film inversion works best with scanned or DSLR/mirrorless camera photos.
- [**Dorkroom Scan**](https://dorkroom.art/scan) - Run a USB film scanner from a browser tab. The first model is the Plustek OpticFilm 8200i, and the driver has not been tried on a real scanner yet. Needs Chrome or Edge on a computer. macOS and ChromeOS need nothing installed; Windows needs the WinUSB driver first, and Linux a udev rule.

### Documentation

- [**Dorkroom Docs**](https://dorkroom.art/docs) - How-to guides and reference material for every tool. It lives in its own repository and is stitched in through Vercel Microfrontends.

## Mobile App

A native **iOS app** (Expo / React Native, targeting iOS 26+. Android TBD) is in development under [`apps/mobile/`](apps/mobile/). It reuses the
same `@dorkroom/logic` and `@dorkroom/api` packages as the web app, so the math
is identical on both platforms.

Not yet published on the App Store.

Working today:

- **Border**, **Mat Cut**, **Reciprocity**, and **Resize** calculators
- **Lens Equivalency**, converting focal lengths between sensor and film formats
- **Camera Exposure**, EV from aperture, shutter speed, and ISO, with lighting
  presets, equivalent exposures, and an A/B comparison
- **Exposure**, the f-stop and time calculator the web app calls
  [Stops](https://dorkroom.art/stops)
- **Light Meter**, metering through the camera, with aperture- and
  shutter-priority solving
- **Development Recipes** browsing, with a multi-stage process timer and
  editable timer presets
- **Film Log** for rolls, shots, and gear, using the live film database as its
  film picker
- **Negative Inverter** - Convert negatives to positives with a live preview.

The app versions independently of the web app. See
[apps/mobile/CHANGELOG.md](apps/mobile/CHANGELOG.md).

## In the Works

- **Native mobile app parity** - Not all features are available on the mobile app yet.

## AI Tool Usage Disclosure

**Dorkroom is primarily developed using AI development tools such as Claude Code.** While these tools are invaluable for generating code, they are not used for generating the word content of the website, in particular the documentation section. Dorkroom has been developed for over 2 years starting in 2024 (you can visit the pre-React version of the site [here](https://dorkroom-art.vercel.app/)), but is important to note that this particular GitHub repository was created in late 2025, and has a strong emphasis on human-curated, human-checked, and accurate content and calculations. Any contributors to this repository should disclose their use of AI tools in their commits, issue descriptions, and pull requests. All third party sources must be cited where necessary.

## Development Quick Start

### Prerequisites

- **Node.js** 24.x (required)
- **Bun** (required - uses Bun workspaces)

Install Bun:

```bash
# macOS/Linux
curl -fsSL https://bun.sh/install | bash
```

```powershell
# Windows (via PowerShell)
powershell -c "irm bun.sh/install.ps1|iex"
```

### Development

```bash
# Clone the repository
git clone https://github.com/narrowstacks/dorkroom.git
cd dorkroom

# Install dependencies (requires Bun)
bun install

# Optional — only needed to work on the api/ serverless endpoints.
# The web calculators run fully client-side with no env vars.
cp .env.example .env
# Edit .env with your Supabase credentials

# Build all packages
bun run build

# Start development server
bun run dev

# Open the URL Vite prints (the @vercel/microfrontends plugin picks the port)
```

### Building

```bash
# Build for production
bun run build

# Build specific package
turbo run build --filter=@dorkroom/logic
```

### Testing

```bash
# Run linting, testing, building, and typechecking in one go
bun run test

# Run test for only one package (logic, ui, api)
turbo run test --filter=@dorkroom/logic
```

## Architecture

Dorkroom is built as a Turborepo monorepo with clear separation of concerns:

```
apps/
  dorkroom/           # Main React (web) application with TanStack Router file-based routing
    src/routes/       # File-based route definitions
  mobile/             # Native iOS app (Expo / React Native), reuses @dorkroom/logic + @dorkroom/api
packages/
  ui/                 # Shared UI components (@dorkroom/ui)
  logic/              # Business logic, hooks, queries (@dorkroom/logic)
  api/                # API utilities and TypeScript client (@dorkroom/api)
api/                  # Serverless API endpoints (Vercel functions)
```

## API

Dorkroom provides a comprehensive API for accessing film development data, available both as a TypeScript client package and as REST endpoints for external integrations.

**For detailed API documentation, see [API.md](docs/API.md)**

### Quick Overview

- **TypeScript Client**: `@dorkroom/api` package with search and caching
- **REST Endpoints**: `/api/films`, `/api/developers`, `/api/combinations`
- **Features**: Query parameters, partial-match search, request validation, CORS support
- **API Key Access**: Contact [aaron+dorkroom@affords.art](mailto:aaron+dorkroom@affords.art) to request a key for `https://api.dorkroom.art`
- **Authentication**: `X-API-Key` header (request a key by email — see above)
- **Anonymous Namespace Bootstrap**: `bun run keys:anon-bootstrap` (uses `UNKEY_ROOT_KEY`; requires `ratelimit.*.limit` and `ratelimit.*.create_namespace` on that key)

## Contributing

We welcome contributions from the analog photography community! Please read our [Code of Conduct](CODE_OF_CONDUCT.md) before participating.

- **GitHub**: [https://github.com/narrowstacks/dorkroom](https://github.com/narrowstacks/dorkroom)
- **Issues**: Report bugs or request features
- **Pull Requests**: Submit improvements and new calculators (see our [PR template](.github/PULL_REQUEST_TEMPLATE.md))

If your change adds or alters an analytics event, update [PRIVACY.md](PRIVACY.md)
and the `/privacy` page in the same PR. The rule is in
[PRIVACY.md](PRIVACY.md#changing-this-document).

### Development Workflow

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/new-calculator`
3. Make your changes following our code organization guidelines:
   - **Routes**: Add new routes to `apps/dorkroom/src/routes/` using file-based routing
   - **Business Logic**: Add calculations, utilities, types, and hooks to `packages/logic/`
   - **UI Components**: Add reusable components and contexts to `packages/ui/`
   - **API Client**: Add API utilities to `packages/api/`
   - **Validation Schemas**: Define Zod schemas in appropriate package
4. Test your changes thoroughly:
   ```bash
   # Test specific packages
   turbo run test --filter=@dorkroom/logic
   turbo run test --filter=@dorkroom/ui
   turbo run test --filter=@dorkroom/dorkroom
   ```
5. Run quality checks on affected packages:

   ```bash
   # Lint specific packages (oxlint + bun fmt check)
   turbo run lint --filter=@dorkroom/logic
   turbo run lint --filter=@dorkroom/ui
   turbo run lint --filter=@dorkroom/dorkroom

   # Type check specific packages
   turbo run typecheck --filter=@dorkroom/logic
   turbo run typecheck --filter=@dorkroom/ui
   turbo run typecheck --filter=@dorkroom/dorkroom

   # Format code with bun fmt
   bun run format
   ```

6. Submit a pull request

## Code Quality

This project maintains high code quality standards with package-specific tooling and modern development practices.

### Package Organization

- **`packages/logic/`** - Pure TypeScript business logic (calculations, utilities, types, hooks, TanStack Query queries)
- **`packages/ui/`** - Reusable React components, contexts, and form components
- **`packages/api/`** - API utilities, TypeScript client, and data fetching functions
- **`apps/dorkroom/`** - Main application with file-based routes and app-specific components

### Quality Tools by Package

```bash
# Run quality checks on specific packages
turbo run test --filter=@dorkroom/logic        # Test business logic
turbo run test --filter=@dorkroom/ui           # Test UI components
turbo run test --filter=@dorkroom/dorkroom     # Test main application

turbo run lint --filter=@dorkroom/logic        # Lint business logic (oxlint)
turbo run lint --filter=@dorkroom/ui           # Lint UI components (oxlint)
turbo run lint --filter=@dorkroom/dorkroom     # Lint main application (oxlint)

turbo run typecheck --filter=@dorkroom/logic   # Type check business logic
turbo run typecheck --filter=@dorkroom/ui      # Type check UI components
turbo run typecheck --filter=@dorkroom/dorkroom # Type check main application

# Run across all projects
bun run test

# Format code with bun fmt (single quotes, semicolons, trailing commas)
bun run format

# Lint --fix (oxlint) and format (bun fmt)
bun run lint:fix
```

## Project Commands

| Command                                    | Description                  |
| ------------------------------------------ | ---------------------------- |
| `bun run dev`                              | Start development server     |
| `bun run build`                            | Build all packages           |
| `bun run test`                             | Run lint, test, build, typecheck |
| `bun run keys:anon-bootstrap`              | Bootstrap/check anonymous Unkey namespace |
| `turbo run test --filter=@dorkroom/logic`  | Test specific package        |
| `bun run lint`                             | Run oxlint + bun fmt check   |
| `bun run format`                           | Format code with bun fmt     |
| `bun run lint:fix`                         | oxlint --fix + bun fmt       |

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the web app's history of changes. The iOS
app is tracked separately in [apps/mobile/CHANGELOG.md](apps/mobile/CHANGELOG.md).

## Security

Found a security vulnerability? Please report it responsibly. See our [Security Policy](SECURITY.md) for details on how to report issues and what to expect.

## License

AGPL 3.0 License - see the [LICENSE](LICENSE) file for the license text and
[NOTICE](NOTICE) for how we read it.

The iOS app ships under one additional permission granted by AGPLv3 section 7,
so that it can be distributed through app stores whose terms of service would
otherwise conflict with the license. See
[LICENSE-EXCEPTION](LICENSE-EXCEPTION). It waives nothing about copyleft or
source availability.

One package is **MIT**, not AGPL: [`@dorkroom/api`](packages/api/), the
TypeScript client for the public REST API. It is a standalone client with no
AGPL dependencies, and copyleft on a client library would make it useless to
the people it exists for. Import it into anything you like.

You are allowed to reproduce any film-development data on Dorkroom.art in any form, or post it on the Internet or any other computer network.

## Support

If you find Dorkroom useful for your darkroom work:

- Star the project on GitHub
- Report bugs and suggest features
- 🔗 Share with fellow analog photographers
- $ Support the developers by [sponsoring us on GitHub](https://github.com/sponsors/narrowstacks) or on [Ko-fi](https://ko-fi.com/affords).

## Special Thanks

- **[Harvey Milk Photo Center](https://harveymilkphotocenter.org) and its members**, for being a great community, resource, and my source of inspiration and my gainful employment.
- **[FilmDev.org](https://filmdev.org/)**, for providing a great database, and a great API allowing our users to import from said database.
- **[DigitalTruth Massive Development Chart](https://www.digitaltruth.com/devchart.php)**, for being a long time provider of film development time data, and whose interface frustrated me enough to make a whole alternative 😚.
  - And a really special thanks for disallowing republishing of your data _"in any form or post on the Internet or any other computer network."_, despite most of the data not being made by you! A real good motivator for adding the "official" development time tags to the development recipe page and sourcing directly from manufacturers.
