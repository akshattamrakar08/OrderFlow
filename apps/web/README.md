# OrderFlow web

A small Angular app that feels like a phone app: bottom tab bar, page transitions, swipe, pull to refresh, draggable bottom sheets, and a loader for each case. It is mobile first and also works on a desktop (sidebar instead of tabs). Built so far: register, sign in and out, profile, addresses, inventory (list, details, add, edit, remove, price) and orders (list, place, details). Payments is a placeholder until its API exists. Orders stay "Processing" until the workers are built.

The basket and its `Idempotency-Key` are kept in `sessionStorage` (`core/order-draft.ts`), so a retry or reload cannot create a second order. Amounts have no currency yet, so none is shown.

It is its own npm project, separate from the Yarn project at the repository root, so root `yarn lint`, `yarn typecheck` and `yarn test` do not touch it.

## Run

```bash
cd apps/web
npm install
npm start
```

Open http://localhost:4200. Start the API first (`yarn start:api:dev` at the root).

The dev server forwards `/auth`, `/customers`, `/inventory`, `/orders` and `/health` to the API at `https://localhost:3000` (`proxy.conf.cjs`, self-signed certificate accepted). Browser and API then share one origin, so the session cookies (`HttpOnly`, `Secure`, `SameSite=Strict`) work without CORS. A request that asks for HTML (opening or reloading a page such as `/inventory/5`) is left to the app; only data calls reach the API. A production setup in front of both needs the same rule.

## Commands

| Command | Purpose |
| --- | --- |
| `npm start` | Dev server on port 4200 |
| `npm run build` | Production build in `dist/web` (about 90 kB over the wire) |
| `npm test` | Unit tests (Vitest) |

## Conventions

- Every component is four files: `.ts`, `.html`, `.scss` and `.spec.ts`. No inline templates or styles, no plain CSS.
- Mobile first. Controls are native where possible (`select`, `date`, checkbox switches) so phones show their own pickers.
- Colours stay few: one accent, outline icons. The feel comes from motion and feedback: press scale, haptics (where the device allows), view transitions, staggered list entry, springy switches.
- Respect `prefers-reduced-motion` (handled once in `styles/_motion.scss`).
- No UI kit. The small kit in `src/app/ui` is all there is; icons are copied from [Lucide](https://lucide.dev) (ISC license) into `ui/icon/icons.ts`, so there is no icon dependency.

## Layout

- `src/styles` design tokens (light and dark), base styles, controls and motion
- `src/app/core` theme, navigation list, haptics, toasts, confirm, loading counter, session, interceptors, guards, and `api/` (typed API calls)
- `src/app/ui` shared pieces: `icon`, `spinner` (ring, dots, bars, pulse), `skeleton`, `button`, `top-progress`, `toast-host`, `sheet`, `confirm-host`, `pull-to-refresh`, `password-field`, `stepper`, and the `swipe-row` directive
- `src/app/layout` the shell: sidebar on desktop, top bar and tab bar on phones
- `src/app/pages` one folder per page, loaded lazily from `app.routes.ts`

## Loaders

| Case | Loader |
| --- | --- |
| Any request or page change | thin bar at the top (`top-progress`), shown after a short delay so quick calls do not flash it |
| A list loading for the first time | skeleton cards |
| A button waiting for the server | spinner over the label, which keeps the button width |
| Pull to refresh | spinner in the pull bubble |

## Sign-in and sessions

The API keeps the session in `HttpOnly` cookies, so the app never sees a token. `Session` loads the customer from `GET /customers/me`; `authInterceptor` answers a `401` by calling `POST /auth/refresh` once and repeating the request, and sends the user to `/login` if that fails. Routes are protected by `signedInGuard` and `guestGuard`.

## Installing it on a phone

`public/manifest.webmanifest` and the icons (`public/icons`, `apple-touch-icon.png`, `favicon.svg`) make the app installable to the home screen. There is no service worker yet, so it does not work offline.
