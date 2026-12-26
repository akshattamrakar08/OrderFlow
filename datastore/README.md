# Datastore

The data layer. Apps import it only through `@datastore`.

```txt
datastore/
  schema/        Liquibase migrations (the source of truth for the database)
  enums/         DB enums, independent of any ORM
  drizzle/       Drizzle ORM implementation: schema, types, MySQL connection
  cache/         Cache connection utility (we run Valkey; the code is engine-agnostic, chosen by `CACHE_DRIVER`)
  users/         create-users.sh: the three database users
  index.ts       The single entry point apps import
  liquibase.properties
```

**Liquibase owns the schema.** Drizzle is only the query layer, and `drizzle-kit push/migrate/generate` must not be used to change the database.

## Prerequisites

- Floci running and MySQL created by Terraform (see [infrastructure/terraform](../infrastructure/terraform/README.md))
- Docker (Liquibase runs from its official image, so Java is not needed)
- `.env` copied from `.env.example`
- The database users created (next section)

## Database users

Three users, each with only what it needs, on the `orderflow` database:

| User | Env variables | Privileges | Used by |
| --- | --- | --- | --- |
| `dev.orderflow.rd.user1` | `DB_READONLY_USER`, `DB_READONLY_PASSWORD` | `SELECT` | You: inspecting data, `yarn db:studio` |
| `dev.orderflow.crd.user2` | `DB_USER`, `DB_PASSWORD` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | The apps |
| `dev.orderflow.alt.user3` | `LIQUIBASE_COMMAND_USERNAME`, `LIQUIBASE_COMMAND_PASSWORD` | CRUD plus `CREATE`, `ALTER`, `DROP`, `INDEX`, `REFERENCES` | Liquibase only |

Create them once MySQL is up, from the repository root (it connects as the RDS admin user from `.env`, `DB_ADMIN_USER` / `DB_ADMIN_PASSWORD`):

```bash
datastore/users/create-users.sh
```

It is safe to re-run: each user is dropped and recreated, so privileges always match the script. Re-run it after changing a password in `.env`. Passwords live only in your git-ignored `.env`. The apps never get schema-changing rights, and the read-only user cannot change data.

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
- Liquibase runs as the alter user, taken from `.env`. Running it again is safe. Applied changesets are skipped.
- If the connection is refused right after Terraform finished, wait a few seconds: MySQL reports ready slightly early.

Use `status` or `rollback-count 1` in place of `update` to inspect or undo the last changeset (every changeset has a rollback).

## Add a migration

1. Create the next file, `schema/changes/<number>.changelog.sql` (zero-padded, e.g. `0008.changelog.sql`), starting with `--liquibase formatted sql`, a `--changeset orderflow:<id>` line and a `--rollback`.
2. Add it to `schema/db.changelog-master.yaml` in order.
3. Update the matching Drizzle schema in `drizzle/schema/` and the DB enums in `enums/` in the same change.
4. Never edit a changeset that has already run anywhere. Add a new one.

Each table's auto-increment starts at its own offset (orders `10000000000000`, order_items `20000000000000`, ... in steps of `10^13`). A new table takes the next multiple.

## Connections used by the apps

Apps get both connections from `@datastore`, built from plain options (no env reads inside `datastore`):

- `createDatabase({ host, port, user, password, database, poolSize })` returns a `DatabaseConnection` with `ping()`, `runInTransaction()` and `close()`.
- `createCache({ driver, host, port, password?, onError? })` returns a `CacheConnection` with `ping()`, `get()`, `set(key, value, ttlSeconds?)`, `delete()` and `close()`.

Neither exposes the underlying library (Drizzle, `mysql2`, `ioredis`). The API wires them up in `apps/api/src/datastore`.

## Drizzle

- `drizzle/schema/` one file per table, `drizzle/types/` row types, `drizzle/index.ts` the public surface.
- Check types: `yarn typecheck:datastore`
- Browse data: `yarn db:studio` (connects as the read-only user from `.env`).
- To replace the ORM, add a sibling folder with the same public surface and change the one line in `index.ts`. See `.claude/CODE_STANDARDS.md`, section 8.
