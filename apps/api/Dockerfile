# syntax=docker/dockerfile:1
# Build from the repository root:  docker build -f apps/api/Dockerfile -t orderflow-api .
# To make a Dockerfile for another app (e.g. inventory-worker), copy this file and change
# the app name in the `nest build` line and in CMD.
ARG NODE_IMAGE=node:24.21.0-slim

# ---- base: Yarn 4 through Corepack, manifests only (best layer caching) ----
FROM ${NODE_IMAGE} AS base
ENV HUSKY=0
WORKDIR /app
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml ./

# ---- build: install everything, compile the app ----
FROM base AS build
RUN yarn install --immutable
COPY tsconfig.json nest-cli.json ./
COPY apps ./apps
COPY datastore ./datastore
COPY utility ./utility
RUN yarn nest build api

# ---- prod-deps: runtime dependencies only ----
FROM base AS prod-deps
RUN yarn workspaces focus --all --production

# ---- runtime: small, non-root, no dev tooling ----
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Exec form so Node is PID 1 and receives SIGTERM directly (graceful shutdown).
CMD ["node", "dist/apps/api/src/main.js"]
