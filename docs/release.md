# Release Runbook

Fabulo ships as one image, `ghcr.io/tilodoss/fabulo`, that runs anywhere Docker runs. The flow:

1. Pull request: the CI runs lint, typecheck, unit tests, the full E2E suite, and builds the image to
   smoke test it (`.github/workflows/ci.yml`).
2. Tag `vX.Y.Z` on `main`: the Release workflow builds the image, pushes it, smoke tests the pushed image,
   then tags it `X.Y.Z` and `sha-<commit>` and creates the GitHub release (`release.yml`).
3. Promote workflow: `:staging` or `:production` points to a version, without rebuilding (`promote.yml`).
4. The host pulls the environment tag and restarts (`docker-compose-deploy.yml`).

At startup the container applies the pending Prisma migrations to the SQLite database on its `/data`
volume, then starts the server. It stops within milliseconds on `SIGTERM`.

## Settings and secrets

Set in `fabulo.env` next to the compose file (start from `.env.example`, `chmod 600 fabulo.env`).

| Variable                         | Required        | Default                                   | Secret |
| -------------------------------- | --------------- | ----------------------------------------- | ------ |
| `LOCAL_MODE_TOKEN_SECRET`        | Yes, production | None: the container refuses to start      | Yes    |
| `ANTHROPIC_API_KEY`              | No              | Unset: the story is generated offline     | Yes    |
| `FABULO_STORY_MODEL`             | No              | `claude-opus-5-5`                         | No     |
| `FABULO_ILLUSTRATION_MODEL`      | No              | The model of the story                    | No     |
| `FABULO_ILLUSTRATION_FAST`       | No              | `false`                                   | No     |
| `FABULO_ADMIN_PASSWORD`          | No              | Unset: `/admin/illustrations` is a 404    | Yes    |
| `LOCAL_MODE_SECURE_COOKIES`      | No              | `true` in production                      | No     |
| `LOCAL_MODE_SESSION_TTL_MINUTES` | No              | `180`                                     | No     |
| `LOCAL_MODE_ROOM_TTL_MINUTES`    | No              | `240`                                     | No     |
| `DATABASE_URL`                   | No              | `file:/data/fabulo.db` (the volume)       | No     |
| `PORT`, `HOSTNAME`               | No              | `3000`, `0.0.0.0`                         | No     |
| `APP_VERSION`                    | No              | Set by the release build, `dev` otherwise | No     |

- `LOCAL_MODE_TOKEN_SECRET` signs the session cookies: a long random value (`openssl rand -base64 32`).
  Changing it signs every player out.
- `LOCAL_MODE_SECURE_COOKIES=false` is needed when players reach the server over plain HTTP on the local
  network (`http://192.168.x.x:3000`); keep the default behind HTTPS.
- `FABULO_ADMIN_PASSWORD` opens `/admin/illustrations`, which spends the credits of the API key: a long
  random value, or nothing on a server that does not need the page. Attempts are not rate limited.
- `APP_VERSION` is reported by `/api/health`; do not set it by hand.

On GitHub, nothing to create but the environments: the workflows only use the automatic `GITHUB_TOKEN`.

- Environments `staging` and `production` (created by their first promotion): add required reviewers
  in Settings > Environments to approve each promotion.
- Variable `APP_URL` per environment (optional): the public URL of that deployment, reachable from GitHub
  runners. Without it, the promotion does not wait for the deployment nor smoke test it.
- The host needs `docker login ghcr.io` with a token that has `read:packages`, unless the package is made
  public in its settings.

Secrets never go into the image or a workflow log: the workflows print none, the entrypoint does not trace
its commands, and the application logs only diagnostics, never keys, tokens or texts (D-31).

## Release Checklist

1. `main` is green: Lint, Typecheck & Test; E2E; Container Build & Smoke.
2. Read the new migrations in `packages/db/prisma/migrations`: they are forward-only. If any, say so in
   the release notes: deploying it needs a backup, rolling it back a restore.
3. Tag and push: `git tag -a v1.2.0 -m v1.2.0 && git push origin v1.2.0`.
4. The Release workflow is green: `ghcr.io/tilodoss/fabulo:1.2.0` and the GitHub release exist.
5. Promote to `staging`, deploy, check; then promote to `production` and deploy.

If the Release workflow fails, the image has no version tag and there is no release: nothing can promote
it. Fix on `main` and tag the next version. The untagged image can be deleted from the package page.

## Deploy

First time on the host: Docker with the Compose plugin, `docker login ghcr.io`, and one directory with
`fabulo.env` and `docker-compose-deploy.yml` copied as `docker-compose.yml`, the name the commands below rely on.
The repository's own `docker-compose.yml` is the development server: do not use it on the host.

1. If the release has migrations, back up the database (below).
2. Actions > Promote > Run workflow: the version (`1.2.0`) and the environment. Approve it if required.
3. On the host: `docker compose pull && docker compose up -d` (with `FABULO_TAG=staging` for staging).
4. `docker compose ps` shows the container `healthy`; `docker compose logs fabulo` shows the migrations.
5. With `APP_URL`, the workflow waits up to 15 minutes until `/api/health` reports the version, then runs
   the smoke tests.

Prefer deploying between games: the server is down for a few seconds. Rooms and sessions are in the
database and survive the restart; a story being generated resumes on its own a minute later (D-26).

## Smoke Tests

The `@smoke` specs check that `/api/health` answers 200 with `database: ok`, that the home page works and
that a room can be created. They only use HTTP, and leave one room per run, which expires on its own.

They run automatically in CI against the image, in the Release workflow against the pushed image, and in
the Promote workflow against `APP_URL`. By hand, from a checkout:

```bash
yarn install && yarn db:generate
yarn workspace @fabulo/web playwright install chromium
E2E_BASE_URL=https://fabulo.example.com yarn workspace @fabulo/web test:e2e

# Or an image on a machine with Docker: start, health, smoke, SIGTERM, restart.
scripts/smoke-image.sh ghcr.io/tilodoss/fabulo:1.2.0
```

## Rollback

Promote the previous version, then `docker compose pull && docker compose up -d`. `/api/health` reports
the running version.

Migrations are forward-only: an older version may not work on a database migrated by a newer one. If the
release being rolled back applied a migration, stop the container, restore the backup taken before the
deploy, then start the previous version. Whatever was written since the backup is lost.

## Backup and Restore

The database is the file `/data/fabulo.db` on the `fabulo-data` volume. Stop the container so that the
copy is consistent (a few seconds of downtime):

```bash
# Backup
mkdir -p backups
docker compose stop fabulo
docker compose run --rm --no-deps -T fabulo cat /data/fabulo.db > "backups/fabulo-$(date +%Y%m%d-%H%M%S).db"
docker compose start fabulo

# Restore
docker compose stop fabulo
docker compose run --rm --no-deps -T fabulo sh -c 'rm -f /data/fabulo.db-* && cat > /data/fabulo.db' \
  < backups/fabulo-20261214-120000.db
docker compose up -d
```

Both run as the image user, so the restored file keeps the right owner. Keep a few backups off the host.

## When the Health Check Fails

`docker compose ps` shows `unhealthy` or a restarting container. Start with
`docker compose logs --tail 100 fabulo`.

- `LOCAL_MODE_TOKEN_SECRET: must be set`: add it to `fabulo.env`, then `docker compose up -d`.
- `unable to open database file` during the migrations: the volume is not writable by uid 1001 (a bind
  mount needs `chown 1001:1001`) or the disk is full (`df -h`).
- A migration fails (`P3009`, `P3018`): restore the backup and roll back, then fix the migration in a
  new release. Do not edit the database by hand.
- The server runs but `/api/health` answers 503 with `database: error` (the logs say `Health check
failed`): the database file is missing, unreadable or on a full disk. Check `docker compose exec fabulo
ls -l /data`, then restore a backup if the file is damaged.
- Healthy but the game does not work: run the smoke tests by hand against it, and roll back if they fail.
