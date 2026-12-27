# OrderFlow web

A small Angular app (PrimeNG, Aura theme with an indigo accent and light and dark modes) for the OrderFlow API. Built so far: register, sign in and out, profile, and addresses. Orders, inventory and payments are placeholders until their APIs exist.

It is its own npm project, separate from the Yarn project at the repository root, so root `yarn lint`, `yarn typecheck` and `yarn test` do not touch it.

## Run

```bash
cd apps/web
npm install
npm start
```

Open http://localhost:4200. Start the API first (`yarn start:api:dev` at the root).

The dev server forwards `/auth`, `/customers` and `/health` to the API at `https://localhost:3000` (`proxy.conf.json`, self-signed certificate accepted). Browser and API then share one origin, so the session cookies (`HttpOnly`, `Secure`, `SameSite=Strict`) work without CORS. Because of that, the app's own routes must not start with `/auth`, `/customers` or `/health`.

## Sign-in and sessions

The API keeps the session in `HttpOnly` cookies, so the app never sees a token. `Session` (`core/session.ts`) loads the customer from `GET /customers/me`; `authInterceptor` answers a `401` by calling `POST /auth/refresh` once and repeating the request, and sends the user to `/login` if that fails. Routes are protected by `signedInGuard` and `guestGuard` (`core/guards.ts`).

## PrimeNG license

PrimeNG 22 asks for a PrimeUI license key. Until one is configured it shows an "Invalid PrimeUI License" toast and a console warning in development. The Community license is free for individuals and small organizations; get the key at https://primeui.dev/licenses and configure it as described in the PrimeNG documentation.

## Commands

| Command | Purpose |
| --- | --- |
| `npm start` | Dev server on port 4200 |
| `npm run build` | Production build in `dist/web` |
| `npm test` | Unit tests (Vitest) |

## Layout

- `src/app/core` theme (light and dark), the PrimeNG preset, navigation list, `api/` (typed API calls), session, interceptor, guards
- `src/app/layout` the shell: sidebar on desktop, drawer on small screens
- `src/app/pages` one component per page, loaded lazily from `app.routes.ts`: `auth/` (login, register, confirm), `profile/`, `addresses/`
