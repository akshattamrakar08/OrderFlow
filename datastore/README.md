# Datastore

The data layer. Apps import it only through `@datastore`.

```txt
datastore/
  schema/        Liquibase migrations (the source of truth for the database)
  enums/         DB enums, independent of any ORM
  drizzle/       Drizzle ORM implementation: schema, types, MySQL connection
  cache/         Cache connection utility (we run Valkey; the code is engine-agnostic, chosen by `CACHE_DRIVER`)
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

| User                      | Env variables                                              | Privileges                                                 | Used by                                |
| ------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------- |
| `dev.orderflow.rd.user1`  | `DB_READONLY_USER`, `DB_READONLY_PASSWORD`                 | `SELECT`                                                   | You: inspecting data, `yarn db:studio` |
| `dev.orderflow.crd.user2` | `DB_USER`, `DB_PASSWORD`                                   | `SELECT`, `INSERT`, `UPDATE`, `DELETE`                     | The apps                               |
| `dev.orderflow.alt.user3` | `LIQUIBASE_COMMAND_USERNAME`, `LIQUIBASE_COMMAND_PASSWORD` | CRUD plus `CREATE`, `ALTER`, `DROP`, `INDEX`, `REFERENCES` | Liquibase only                         |

Create them **once, by hand**, after MySQL is up, connected as the RDS admin user (`DB_ADMIN_USER` / `DB_ADMIN_PASSWORD` in `.env`):

```bash
docker run --rm -it --network host mysql:8.0 mysql --protocol=TCP -h 127.0.0.1 -P 7001 -u orderflow -p
```

Then run this, with the passwords from your `.env` in place of the placeholders:

```sql
CREATE USER 'dev.orderflow.rd.user1'@'%' IDENTIFIED BY '<DB_READONLY_PASSWORD>';
GRANT SELECT ON `orderflow`.* TO 'dev.orderflow.rd.user1'@'%';

CREATE USER 'dev.orderflow.crd.user2'@'%' IDENTIFIED BY '<DB_PASSWORD>';
GRANT SELECT, INSERT, UPDATE, DELETE ON `orderflow`.* TO 'dev.orderflow.crd.user2'@'%';

CREATE USER 'dev.orderflow.alt.user3'@'%' IDENTIFIED BY '<LIQUIBASE_COMMAND_PASSWORD>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES
  ON `orderflow`.* TO 'dev.orderflow.alt.user3'@'%';
```

Floci keeps nothing between restarts, so after a reset (new MySQL) do this again. Passwords live only in your git-ignored `.env`. The apps never get schema-changing rights, and the read-only user cannot change data.

## Apply the migrations

From the repository root:

```bash
cp .env.example .env   # first time only
docker compose run --rm liquibase
```

Migrations are run **manually, on your machine** (and by hand for other environments). Nothing starts them automatically: `docker compose up` does not, and CI does not.

- The `liquibase` service is defined in `docker-compose.yml` (profile `migrate`). It connects to MySQL through the Floci container as the alter user from `.env`, and mounts `datastore/` read-only.
- The Liquibase 5 image has no MySQL driver, so the service sets `INSTALL_MYSQL=true`.
- Running it again is safe. Applied changesets are skipped.
- If the run stops with `Unable to download … mysql-connector-java`, the container cannot reach Maven Central (often an IPv6 problem inside Docker). Download the driver on your machine and mount it, with `INSTALL_MYSQL` emptied so the image does not try to download it:

  ```bash
  mkdir -p ~/jdbc && curl -fL -o ~/jdbc/mysql-connector-java-8.0.30.jar https://repo1.maven.org/maven2/mysql/mysql-connector-java/8.0.30/mysql-connector-java-8.0.30.jar
  docker compose run --rm -e INSTALL_MYSQL= -v ~/jdbc/mysql-connector-java-8.0.30.jar:/liquibase/lib/mysql-connector-java-8.0.30.jar:ro liquibase
  ```

- If the connection is refused right after Terraform finished, wait a few seconds: MySQL reports ready slightly early.

To inspect or undo the last changeset, override the command, for example `docker compose run --rm liquibase --search-path=/liquibase/changelog --changelog-file=schema/db.changelog-master.yaml status` (or `rollback-count 1`). Every changeset has a rollback.

## Add a migration

1. Create the next file, `schema/changes/<number>.changelog.sql` (zero-padded, e.g. `0008.changelog.sql`), starting with `--liquibase formatted sql`, a `--changeset orderflow:<id>` line and a `--rollback`.
2. Add it to `schema/db.changelog-master.yaml` in order.
3. Update the matching Drizzle schema in `drizzle/schema/` and the DB enums in `enums/` in the same change.
4. Until the product ships there is no data to keep: change a table by editing its original `CREATE TABLE` changeset instead of adding an `ALTER`. Then rebuild the local database, which deletes every row:

   ```bash
   docker compose run --rm liquibase --search-path=/liquibase/changelog --changelog-file=schema/db.changelog-master.yaml drop-all
   docker compose run --rm liquibase
   ```

   Accounts in Floci's Cognito survive this and no longer have a database row, so delete them or register with new addresses.

Each table's auto-increment starts at its own offset (orders `10000000000000`, order_items `20000000000000`, ... in steps of `10^13`). A new table takes the next multiple.

## Connections used by the apps

Apps get both connections from `@datastore`, built from plain options (no env reads inside `datastore`):

- `createDatabase({ host, port, user, password, database, poolSize })` returns a `DatabaseConnection` with `ping()`, `runInTransaction()` and `close()`.
- `createCache({ driver, host, port, password?, onError? })` returns a `CacheConnection` with `ping()`, `get()`, `set(key, value, ttlSeconds?)`, `delete()` and `close()`.

Neither exposes the underlying library (Drizzle, `mysql2`, `ioredis`). The API wires them up in `apps/api/src/datastore`.

## Integration tests

`datastore/drizzle/test/database.integration.spec.ts` runs against the real local MySQL as the CRUD user from `.env`:

```bash
yarn test:integration
```

It needs Floci running with MySQL, the users created and the migrations applied. It covers the connection and `ping`, transaction commit and rollback, the auto-increment offsets, the constraints the reliability design depends on (the `processed_messages` unique key, foreign keys, the quantity check, enums), the last-item race (20 concurrent buyers, exactly one wins; stock never goes negative), and that the application user cannot change the schema. Each test cleans up the rows it creates. These tests are not part of `yarn test` and do not run in CI. `dao.integration.spec.ts` covers the DAOs: finders, updates and audit columns, soft delete, transactions, the `DatabaseError` codes and the debug logging.

## Drizzle

- `drizzle/schema/` one file per table, `drizzle/types/` row types, `drizzle/index.ts` the public surface.
- Check types: `yarn typecheck:datastore`
- Browse data: `yarn db:studio` (connects as the read-only user from `.env`).
- To replace the ORM, add a sibling folder with the same public surface and change the one line in `index.ts`. See `.claude/CODE_STANDARDS.md`, section 8.
