# OrderFlow web

A small Angular app that feels like a phone app: bottom tab bar, page transitions, swipe, pull to refresh, draggable bottom sheets, and a loader for each case. It is mobile first and also works on a desktop (sidebar instead of tabs). Built so far: register, sign in and out, profile, addresses, inventory (list, details, add, edit, remove, price) and orders (list, place, details). Paying: "Place order" goes straight to the payment page (also "Pay now" on a pending order), which holds nothing while the form is open; the Pay button first asks the server to hold the stock (a sold-out answer shows a sold-out screen and nothing is charged), then offers saved cards (the first is preselected) or a new card (Stripe's own form, with an option to save it). Stripe's address field is shown for both, because the payment provider needs the customer's name and address. It then waits for the server to push the result over a WebSocket (`/ws`): the payment's status and the order's status arrive as two separate facts, and the order page updates the same way, so nothing polls. Stripe.js loads only on that page. The Payments tab lists your payments. A pending order shows "Awaiting payment" until the webhook confirms it.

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

| Command         | Purpose                                                    |
| --------------- | ---------------------------------------------------------- |
| `npm start`     | Dev server on port 4200                                    |
| `npm run build` | Production build in `dist/web` (about 90 kB over the wire) |
| `npm test`      | Unit tests (Vitest)                                        |

## Conventions

- Every component is four files: `.ts`, `.html`, `.scss` and `.spec.ts`. No inline templates or styles, no plain CSS.
- Mobile first. Controls are native where possible (`select`, `date`, checkbox switches) so phones show their own pickers.
- Colours stay few: one accent, outline icons. The feel comes from motion and feedback: press scale, haptics (where the device allows), view transitions, staggered list entry, springy switches.
- Respect `prefers-reduced-motion` (handled once in `styles/_motion.scss`).
- No UI kit. The small kit in `src/app/ui` is all there is; icons are copied from [Lucide](https://lucide.dev) (ISC license) into `ui/icon/icons.ts`, so there is no icon dependency.

## Layout

- `src/styles` design tokens (light and dark), the shared design language, base styles, controls and motion. The rules are in [DESIGN.md](DESIGN.md) and are checked by `src/design-language.spec.ts`
- `src/app/core` what the whole app shares, one folder per kind of thing, like the API:
  `constants/` (API paths and headers, navigation, countries), `enums/`, `interfaces/` (API result
  shapes, account), `services/` (`ApiClient`, session, theme, toast, confirm, haptics, loading),
  `interceptors/` (`apiInterceptor` base address and headers, `loadingInterceptor`,
  `authInterceptor` refresh on 401), `guards/`, `utils/` (money, API errors, `PagedList`)
- `src/app/shared` pieces any feature can use: `ui/` (components such as `button`, `sheet`,
  `list-state`, `counter`, `add-control`, `icon`) and `directives/` (`swipe-row`, `spotlight`,
  `tilt`, `flip`, `draggable`)
- `src/app/features/<feature>` one folder per area, loaded lazily from `app.routes.ts`, with the same
  kinds of folder as the API: `pages/`, `components/`, `services/` (the feature's API calls),
  `interfaces/`, `enums/`, `constants/`
- `src/app/layout` the shell: sidebar on desktop, top bar and tab bar on phones
- Imports: `@core/*`, `@shared/*` and `@features/<feature>/*` across areas, relative paths inside one.
  Features do not import each other's pages; `core` and `shared` never import a feature.
- API calls: a feature service injects `ApiClient` and names a path from `API_PATH`; it never builds
  `HttpClient` calls itself. Cross-cutting concerns (base address, headers, loading bar, token
  refresh) are interceptors.

## Loaders

| Case                              | Loader                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| Any request or page change        | thin bar at the top (`top-progress`), shown after a short delay so quick calls do not flash it |
| A list loading for the first time | skeleton cards                                                                                 |
| A button waiting for the server   | spinner over the label, which keeps the button width                                           |
| Pull to refresh                   | spinner in the pull bubble                                                                     |

## Sign-in and sessions

The API keeps the session in `HttpOnly` cookies, so the app never sees a token. `Session` loads the customer from `GET /customers/me`; `authInterceptor` answers a `401` by calling `POST /auth/refresh` once and repeating the request, and sends the user to `/login` if that fails. Routes are protected by `signedInGuard` and `guestGuard`.

## Installing it on a phone

`public/manifest.webmanifest` and the icons (`public/icons`, `apple-touch-icon.png`, `favicon.svg`) make the app installable to the home screen. There is no service worker yet, so it does not work offline.
