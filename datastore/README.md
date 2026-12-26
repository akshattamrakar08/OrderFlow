# Datastore

The data layer. Apps import it only through `@datastore`.

```txt
datastore/
  schema/        Liquibase migrations (the source of truth for the database)
  enums/         DB enums, independent of any ORM
  drizzle/       Drizzle ORM implementation: schema, types, connection
  index.ts       The single entry point apps import
  liquibase.properties
```

**Liquibase owns the schema.** Drizzle is only the query layer, and `drizzle-kit push/migrate/generate` must not be used to change the database.

## Prerequisites

- Floci running and MySQL created by Terraform (see [infrastructure/terraform](../infrastructure/terraform/README.md))
- Docker (Liquibase runs from its official image, so Java is not needed)
- `.env` copied from `.env.example` (`LIQUIBASE_COMMAND_URL`, `LIQUIBASE_COMMAND_USERNAME`, `LIQUIBASE_COMMAND_PASSWORD`)

## Apply the migrations

From the repository root:

```bash
cp .env.example .env   # first time only
docker run --rm --network host --env-file .env -e INSTALL_MYSQL=true \
  -v "$PWD/datastore:/liquibase/changelog" liquibase/liquibase:latest \
  --search-path=/liquibase/changelog \
  --changelog-file=schema/db.changelog-master.yaml update
```

- `INSTALL_MYSQL=true` is required: the Liquibase 5 image does not include the MySQL driver.
- `--network host` lets the container reach `localhost:7001` (Linux).
- Running it again is safe. Applied changesets are skipped.
- If the connection is refused right after Terraform finished, wait a few seconds: MySQL reports ready slightly early.

Use `status` or `rollback-count 1` in place of `update` to inspect or undo the last changeset (every changeset has a rollback).

## Add a migration

1. Create the next file, `schema/changes/<number>.changelog.sql` (zero-padded, e.g. `0008.changelog.sql`), starting with `--liquibase formatted sql`, a `--changeset orderflow:<id>` line and a `--rollback`.
2. Add it to `schema/db.changelog-master.yaml` in order.
3. Update the matching Drizzle schema in `drizzle/schema/` and the DB enums in `enums/` in the same change.
4. Never edit a changeset that has already run anywhere. Add a new one.

Each table's auto-increment starts at its own offset (orders `10000000000000`, order_items `20000000000000`, ... in steps of `10^13`). A new table takes the next multiple.

## Drizzle

- `drizzle/schema/` one file per table, `drizzle/types/` row types, `drizzle/index.ts` the public surface.
- Check types: `yarn typecheck:datastore`
- Browse data: set `DATABASE_URL` in `.env`, then `yarn db:studio`.
- To replace the ORM, add a sibling folder with the same public surface and change the one line in `index.ts`. See `.claude/CODE_STANDARDS.md`, section 8.
