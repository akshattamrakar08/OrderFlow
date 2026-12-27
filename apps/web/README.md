# OrderFlow web

A small Angular app (PrimeNG, Aura theme with an indigo accent and light and dark modes) for the OrderFlow API: customer account, addresses, and later orders, inventory and payments.

It is its own npm project, separate from the Yarn project at the repository root, so root `yarn lint`, `yarn typecheck` and `yarn test` do not touch it.

## Run

```bash
cd apps/web
npm install
npm start
```

Open http://localhost:4200. Start the API first (`yarn start:api:dev` at the root).

The dev server forwards `/auth`, `/customers` and `/health` to the API at `https://localhost:3000` (`proxy.conf.json`, self-signed certificate accepted). Browser and API then share one origin, so the session cookies (`HttpOnly`, `Secure`, `SameSite=Strict`) work without CORS. Because of that, the app's own routes must not start with `/auth`, `/customers` or `/health`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm start` | Dev server on port 4200 |
| `npm run build` | Production build in `dist/web` |
| `npm test` | Unit tests (Vitest) |

## Layout

- `src/app/core` theme (light and dark), the PrimeNG preset, navigation list
- `src/app/layout` the shell: sidebar on desktop, drawer on small screens
- `src/app/pages` one component per page, loaded lazily from `app.routes.ts`
