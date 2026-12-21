# pizza-son web

SvelteKit 5 SPA for the pizza-son bot site. TypeScript strict mode, Sass modules with CSS token custom properties, and a static build that can be embedded in the Go binary.

## Development

Install dependencies and start the Vite dev server:

```sh
npm install
npm run dev
```

Open the URL Vite prints, usually `http://localhost:5173`. By default, requests to `/api` are proxied to the production API at `https://pizzason.stumburs.id.lv` with `changeOrigin: true` and `secure: true`. The proxy leaves SSE streams (`/api/live`, `/api/place/stream`) unbuffered and without a timeout. Application code only uses relative `/api/...` URLs.

### Changing the API target

Create `web/.env.local` (gitignored) and set `API_TARGET`:

```sh
API_TARGET=http://localhost:8080
```

Restart the dev server after changing it. Use the local bot address when you run the Go API yourself. `.env.example` lists the available variables.

### Testing from a phone on the same network

```sh
npm run dev:lan
```

This runs `vite dev --host`. Open the network URL on the phone. The `/api` proxy still targets `API_TARGET`.

### Mock mode

Set `VITE_USE_MOCKS=true` in `web/.env.local` (or pass it in the shell) and restart `npm run dev`.

```sh
VITE_USE_MOCKS=true
```

Mock mode is only enabled when both conditions hold: Vite is running in development mode and `VITE_USE_MOCKS` is `true`. It serves typed fixtures from `web/src/lib/api/mocks/` for every API route, including panel login, vote submission, pixel placement, place snapshots and streams, and panel saves, purges, and deletes. The panel login button signs in immediately with a mock moderator session. Mock writes stay in the browser session and never reach the real API. Production builds always compile the flag as `false` and strip the mock fixtures from the bundle.

### Warning about real write requests

When mock mode is off, `npm run dev` proxies `/api` to the real API target. These actions then write to real production data and can affect real users:

- `/vote`: submitting a ranking (`POST /api/vote/submit`)
- `/place`: confirming a pixel placement (`POST /api/place/pixel`)
- `/panel`: saving command or listener changes (`POST /api/panel/save`), purging activations (`POST /api/panel/bert/purge`), and deleting a user (`POST /api/panel/bert/delete-user`)
- `/panel`: completing Twitch login (`POST /api/auth/callback`) and logging out (`POST /api/auth/logout`)

Use mock mode to test any of these safely. Reads are always safe to run against the production API.

### Checks and production build

```sh
npm run check
npm run build
npm run preview
```

- `npm run check` runs `svelte-kit sync` and `svelte-check` with zero errors and zero warnings expected.
- `npm run build` writes the static SPA to `web/build/` using `@sveltejs/adapter-static` with `fallback: 'index.html'`. There are no server routes or Node runtime requirements.
- `npm run preview` serves the built SPA locally with SPA fallback, so deep links and refreshes work, and also proxies `/api` to `API_TARGET`. Restart it after rebuilding.

## Deployment

Build and deploy the static SPA to the server (run from Git Bash or WSL):

```sh
npm run deploy
```

`scripts/deploy.sh` runs `npm run build`, uploads `build/` to a timestamped folder under `$BASE/releases/`, atomically switches the `$BASE/current` symlink to it, and keeps the last 5 releases. The defaults are `SERVER=stumburs@192.168.0.101`, `SSH_PORT=6922`, and `BASE=/var/www/pizzason`; override them by setting the environment variables before running the script.

## Project layout

- `src/routes/`: Overview (`/`), Bert stats, Bertle, Quotes, Docs, Vote, Place, and Panel pages.
- `src/lib/api/`: request wrapper, endpoint functions, typed streams, response types in `types.ts`, and development fixtures in `mocks/`.
- `src/lib/components/`: shared Svelte components.
- `src/lib/styles/`: design tokens in `_tokens.scss`, mixins in `_mixins.scss`, base styles in `_base.scss`, and the single global entry `global.scss`.

## Favicon

The browser tab icon comes from `siteFaviconUrl` in `web/site.config.ts`. Edit that URL and restart the dev server, or rebuild for production. The value is exposed to `src/app.html` as `%sveltekit.env.PUBLIC_FAVICON_URL%` through `src/env.ts`, so it is part of the static HTML shell and applies to every page. To override it without editing the file, set `PUBLIC_FAVICON_URL` in `web/.env.local` or the shell environment. Any image URL or root-relative path works.

## Restyling

Nearly all visual changes are token edits in `src/lib/styles/_tokens.scss`.

- Colors: `$colors-dark` (default) and `$colors-light` (light theme). The light tokens apply when the browser prefers a light color scheme or when `data-theme="light"` is set on the `html` element; `data-theme="dark"` forces dark.
- Fonts: `$families` (system sans and monospace stacks, plus the Comic Sans stack used by the 404 page).
- Type scale, weights, line heights, letter spacing: `$font-sizes`, `$weights`, `$leading`, `$tracking`.
- Spacing: `$spacing`.
- Radius: `$radii` (2px and 4px corners, plus `circle` for status dots).
- Layout widths: `$widths` (`content`, `narrow`, `wide`, `prose`).
- Component sizes, including controls, charts, emote sizes, and the place canvas stage: `$sizes`.
- Breakpoints: `$breakpoints` (also available to Sass mixins; the CSS custom properties are informational because media queries cannot use `var()`).
- Motion: `$durations` and `$easing`.
- Layers: `$z-layers`.

Tokens are emitted as CSS custom properties on `:root` by `global.scss` through the `root-tokens` mixin. Components consume `var(--...)` only. To add a token, add it to the relevant Sass map in `_tokens.scss` and use the generated custom property in component styles. Shared helpers such as the focus ring, breakpoint media queries, truncation, and visually hidden text live in `_mixins.scss`.
