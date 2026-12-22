# Decision Log

The important decisions taken while reviewing and implementing the sprints, with their reasons. Each entry
can be challenged: the "Open questions" section lists the ones that need a decision from the maintainer.

Status: **Applied** (in `main`), **In progress** (on a sprint branch) or **Planned**.

## Open questions

These were decided by default to keep moving; they deserve a look.

1. **Release not exercised yet.** `main` is pushed and its CI is green on GitHub, including the Docker image
   build and its smoke test (after D-40). The Release and Promote workflows have never run. Next steps: make
   the `E2E` and `Container Build & Smoke` checks required in the branch protection; push a first tag
   (`v0.1.0`) to exercise the release; promote it to `staging` once the environments (reviewers, `APP_URL`)
   are set up. The GHCR package is private by default: the host needs `docker login ghcr.io`, or the package
   made public.
2. **Illustrations drawn by Claude as SVG** (D-29, D-46). One vendor and now a consistent style, but people
   seen up close stay simplified. A raster provider with reusable styles (Recraft) would paint better, at the
   cost of a second vendor and key; the visual sheet of D-46 could be sent to it as it is.
3. **No real phone tested.** Everything is tested in Chromium, including a 375px viewport and plain HTTP over
   the LAN IP. Safari on iOS is the main gap.
4. **Players removed after 2 minutes away from the lobby** (D-18). A phone locked for longer than that must
   rejoin. Lengthen the delay if this proves annoying at real parties.
5. **Waiting time of the illustrations.** With Opus 5.5, 80 to 200 s per drawing, the first one being drawn
   alone (D-46), so 3 to 6 minutes for 3 sections. Sonnet 5.5 now draws them (D-49): its times are shown on
   `/admin/illustrations` and in the logs, and are still to be noted here.

## Process

### D-01 Local merges, one branch per sprint — Applied

Each sprint has its branch (`feature/sprint-XX-…`), atomic commits, and is merged with `--no-ff` into `main`
once format, lint, typecheck, unit/integration tests, build and E2E pass locally. The previous sprints went
through GitHub pull requests; pushing is left to the maintainer, who approved pushing `main` after sprint 06.

### D-02 Sprint 2.1 before Sprint 03 — Applied

The sprint 03 to 07 documents list the E2E baseline of sprint 2.1 as a dependency, so it was done right
after sprint 02.

### D-03 Work split between agents — Applied

An orchestrating agent reviews and merges; sub-agents implement backend and UI in parallel where they do not
share files. Every sub-agent report is checked (diff review and re-run of all checks) before merging.

## Sprint 01 — Foundation

### D-04 Token secret read at runtime — Applied

`LOCAL_MODE_TOKEN_SECRET` was checked when the module was imported, which broke `next build` (and the Docker
job of the CI) since the build imports every route. It is now read on use, and `instrumentation.ts` checks it
once at server start and logs a clear message. Next.js keeps serving errors after that, so the container
entrypoint is what actually refuses to start without it (D-33).

### D-05 One database path convention — Applied

Prisma resolves relative SQLite paths from `packages/db/prisma/`, for the CLI and the runtime alike. The
README told the web app to use a path that did not exist. Both now use the same default; an absolute path is
recommended outside development.

### D-06 Formatting enforced in CI — Applied

`yarn format:check` existed but failed and was not run. The code was formatted and the check added to CI.
`docs/sprints` is excluded so that the sprint plans keep their authors' layout.

## Sprint 02 — Local Mode sessions

### D-07 Tests against a real SQLite database — Applied

The hand-written Prisma mock (345 lines) made the concurrency test meaningless and would have grown with each
model. Tests now run against a temporary SQLite database, migrated before each run and deleted after; any
`DATABASE_URL` is ignored so tests can never touch a real database. Server tests run in Node, component tests
in jsdom, test files one after another (one SQLite writer).

### D-08 One SQLite connection — Applied

Found by the real-database tests and confirmed by E2E: with Prisma's default pool, concurrent transactions
locked each other out, and 8 out of 10 simultaneous joins failed with a 500 after 5 seconds. `connection_limit=1`
queues them instead (40 simultaneous joins in 0.4 s). Consequence: inside a transaction, always use `tx`,
never the global client, and never wait on the network.

### D-09 One error contract — Applied

Every local route answers errors as `{ error, code }` through one helper (`lib/local-mode/http.ts`). Malformed
bodies give 400 instead of 500. Unexpected errors are logged with the existing structured logger (it was
unused and errors were swallowed) and never exposed to the client.

### D-10 Centralised auth guards and trusted actor — Applied

As planned in the sprint 02 document: every mutating route checks the session, its room and its role with
`lib/local-mode/auth.ts`, then passes the actor taken from the session (never from the body) to the service,
which checks it again before writing. A shared test matrix (`testAuthGuards`) covers every guarded route.

### D-11 Secure cookies can be disabled — Applied

Local Mode is typically played on a LAN over plain HTTP (`http://192.168.x.x:3000`), where browsers drop
`Secure` cookies. `LOCAL_MODE_SECURE_COOKIES=false` allows it; the default stays secure in production.

### D-12 Room sharing by link — Applied

The lobby shows `/?room=CODE`, which prefills the join form ("share a join code or link" user story). It uses
the address the host browses from, so the host should open the app through the LAN address.

## Sprint 2.1 — E2E

### D-13 Playwright against the production build — Applied

Chromium only, Playwright pinned to 1.57. The suite builds the app and runs the standalone server, like the
Docker image, on its own fresh database. In CI the whole suite runs on every pull request (it is small); the
`@smoke` tag remains for quick local runs and future post-deploy checks. One retry in CI; a test that only
passes on retry is a bug to fix.

The pin first came from the Ubuntu 20.04 development machine, whose browser version it matched. That
machine now runs Ubuntu 24.04 (December 2026), which 1.57 supports, as do the CI runners (D-40). The pin no
longer has to stay, but is kept until Playwright is upgraded on purpose, together with D-40. Upgrading the
OS required no change to the tests: only the system libraries of Chromium
(`playwright install --with-deps chromium`) and a rebuild without the Turborepo cache (see the README).

### D-14 Docker build context — Applied

The `.dockerignore` entries only matched the repository root, so files like `packages/db/.env` could end up in
the build context. They now use `**/`.

## Sprint 03 — Lobby

### D-15 No new tables for the game session — Applied

The plan mentions tables for game sessions and participants: `Room` already is the game session and `Player`
the participant, with username uniqueness enforced. They were extended (`IN_PROGRESS` status, `startedAt`,
`isReady`, `lastSeenAt`) instead of duplicated. Transitions are recorded by timestamps and structured audit
log lines rather than an event table.

### D-16 Polling instead of WebSocket/SSE — Applied

"Real time" is a poll of one room state endpoint every 1.5 s, which is also the presence heartbeat (written at
most every 5 s). For a party of up to ~20 players on one server it is near real time, needs no extra
infrastructure, survives reconnects for free and is easy to test. Measured: 13–40 ms per poll with 20 players.

### D-17 Start rule — Applied

At least 2 players, every player ready except the host. The same function computes `canStart` for the UI
and validates the start, so they cannot disagree.

### D-18 Stale players removed without a background job — Applied

A player unseen for 15 s shows offline. In the lobby, one unseen for 2 minutes no longer counts and is removed
by the next join or start, inside its transaction, so a ghost neither keeps a username nor blocks the start.

### D-19 Public player list removed — Applied

`GET /rooms/:code/players` exposed the usernames to anyone with a room code. The room-scoped state endpoint
replaces it.

### D-20 TanStack Query through `@fabulo/query` — Applied

The package existed but was unused. Queries poll the state, mutations write their response into the cache.
`networkMode: "always"`: a LAN party may have no internet, which browsers report as offline.

## Sprint 04 — Rounds and voting

### D-21 Lazy, server-authoritative round engine — Applied

No background worker: reading the room state ends a phase whose deadline has passed, with a conditional
update so that simultaneous polls end it once. Deadlines are server-side; clients only receive the remaining
time.

### D-22 Round rules — Applied

- A phase ends 2 s after its deadline (grace for requests sent just before), or as soon as nobody is left to
  wait for; players who left are never waited for. Results last 15 s.
- Drafts are autosaved on the server and become submissions at the deadline; blank ones are dropped.
- With fewer than two texts there is no vote. No self-vote; a vote cannot be changed.
- Winner: most votes, then earliest submission, then lowest id (deterministic).
- Requests carry the round and phase they were made for, so a late one is refused (`WRONG_PHASE`) instead of
  landing in the next round.
- Anonymity: random submission ids and texts sorted alphabetically during the vote; authors only appear in the
  results.
- Pause, resume and skip are host actions, logged like start and close.

### D-23 Finished games stay readable — Applied

A `FINISHED` room stays alive until it expires or the host closes it, so players can read the story. Playing
again means creating a new room.

### D-27 Drafts saved by the client, never lost at the deadline — Applied

The draft is sent 800 ms after typing stops, one request at a time with only the latest text, and at once
when one second is left or the page is hidden (the server accepts 2 s of grace). The countdown starts from
the remaining time received with the state, so the phone clock never matters. Not yet done: a "draft saved"
indicator, and a save guaranteed to survive a tab being killed (`sendBeacon`).

### D-28 Game settings chosen by the host — Applied

Rounds (1–10), writing time (30 s–10 min) and voting time (15 s–5 min) are picked from short preset lists
in the lobby, defaults 3 rounds, 2 min and 1 min.

## Sprint 05 — Story generation

### D-24 Offline by default, Claude when configured — Applied

Without an API key the game still ends with the story: the winning pieces verbatim, titled by the start of
the first one, with decorative SVG landscapes derived from a hash of each text, so a party without internet
works. With `ANTHROPIC_API_KEY`, Claude (`claude-opus-5-5` by default, `FABULO_STORY_MODEL` to change it)
composes the story with a structured output (title, light smoothing for continuity, a scene description per
section) and draws one SVG per section: one vendor and one key cover both needs (D-29). Player texts are sent
to Anthropic only in that case, which the README states. A refusal or an invalid output falls back to the
offline rendering of that part, and the host can retry those parts.

### D-25 SVG served safely — Applied

Generated SVG is only kept if it is an `<svg>` root under 100 KB without script, foreignObject, event
handler, animation, doctype, `data:`/`javascript:` URL or reference outside the document. It is served from
its own endpoint as `image/svg+xml` with `Content-Security-Policy: default-src 'none'; style-src
'unsafe-inline'; sandbox` and `nosniff`; the UI only uses it through `<img>`, and the export inlines it as a
data URI in `<img>`, in a page that allows no script. Validation is the second line of defence, the image
context the first.

### D-26 In-process generation job — Applied

No queue infrastructure: the story record (with the winning pieces as its input) is created in the
transaction that finishes the room. A state read starts its job as a plain promise on the long-running
server (`after()` would not run outside a request, in tests). A conditional update claims it with a 60 s
lease renewed by a heartbeat, each part is saved as soon as it is made, and an expired lease lets the next
read resume the missing parts. At most 2 stories run at a time per server, illustrations 3 at a time.

### D-29 Illustrations drawn by Claude as SVG — Applied

Claude draws vector illustrations as text: no second vendor or key, nothing binary to store, the same
format as the offline fallback, and an output that can be checked (D-25). They are simple and stylised; a
raster image provider would look better (open question 2).

### D-30 Bounded retries, then a dead letter — Applied

Each call makes at most 3 attempts in total, the SDK's own retries being off so that they do not multiply:
timeouts, network errors, 429 (honouring `retry-after` up to 10 s), 5xx and invalid or unsafe outputs are
retried; a refusal or another 4xx is final. A part that still fails is made offline and keeps its error
code: the game always ends with a readable story, and the state marks those parts (`isFallback`). A game
can make at most `3 × (1 + sections) × 2` calls, enough for one retry by the host; past it, parts are made
offline (`CALL_CAP`). Server-side fallback (`fallbacks: "default"`) lets Anthropic retry a policy decline
on another model before it counts as a refusal.

### D-31 Least data sent and logged — Applied

Only the winning texts are sent to Anthropic, as JSON data that the instructions declare untrusted; never
usernames nor losing texts. Logs and the story record keep diagnostics only: provider, model, attempts,
duration, tokens, error code. No moderation call of its own: the prompts ask for content suitable for all
ages, and a refusal falls back like any failure.

## Sprint 06 — Docker, CI/CD and release

### D-32 Migrations applied by the container at startup — Applied

A small entrypoint runs `prisma migrate deploy` on the database of the `/data` volume, then `exec`s the
server, which becomes PID 1 and exits with status 0 within milliseconds of a `SIGTERM`. The Prisma CLI is the
installed package and its dependencies, copied from the builder: the exact version, no download at runtime
(`npx` would fetch the latest), no migration logic of our own. It costs about 160 MB uncompressed, which was
not worth pruning. Prisma creates a missing database file and directory. Without Docker, the runtime layout
was reproduced as the Dockerfile copies it and run with Node 22: migrations, idempotent restart, smoke tests,
`SIGTERM`, missing secret and unwritable volume all behave. What only CI can check is Alpine itself (musl
engines, OpenSSL, busybox): `openssl` is installed as Prisma requires on Alpine.

### D-33 Secret checked by the entrypoint — Applied

Found while testing: when `instrumentation.ts` throws, Next.js logs the error and keeps serving 500s, so the
fail-fast of D-04 never stopped the server. The entrypoint now exits with a clear message when
`LOCAL_MODE_TOKEN_SECRET` is missing, before migrating, so the container stops instead of running broken.

### D-34 Health endpoint checks the database — Applied

`/api/health` runs `SELECT 1` and answers 503 with `database: error` when SQLite fails; it also reports
`version` (`APP_VERSION`, set by the release build). The image `HEALTHCHECK` calls it with busybox `wget`,
every 2 s during the start period, then every 30 s. The server runs as uid 1001, `/data` being its only
writable volume.

### D-35 Smoke tests are the `@smoke` specs — Applied

With `E2E_BASE_URL`, Playwright starts no server and only runs the `@smoke` specs, which use HTTP only and
create one room per run (idempotent; the room expires). The other specs prepare states in the local database,
so they never run against a deployment. Playwright still loads every spec file, hence `db:generate` before
it, but no database is opened. `yarn test:e2e:smoke` builds the app first, so deployments are tested with
`yarn workspace @fabulo/web test:e2e`. `scripts/smoke-image.sh`, shared by CI and the release, starts an
image with a test secret and a fresh volume, waits until it is healthy, runs the specs, then checks a clean
`SIGTERM` exit and a restart on the same volume, and prints the container logs on failure.

### D-36 Parallel CI with Yarn cache — Applied

Quality, E2E and container jobs run in parallel: the container job no longer waits for quality. The Yarn
cache comes from `setup-node`, with Corepack enabled before it so that it sees Yarn 4, not Yarn 1.

### D-37 Version tag only after the smoke tests — Applied

On a `vX.Y.Z` tag the image is pushed by digest only, pulled back and smoke tested, then tagged `X.Y.Z` and
`sha-<commit>`, and only then is the GitHub release created with generated notes. A failed release leaves
an untagged image that nothing can promote. The full E2E suite is not run again: the tagged commit passed it
on `main`. Permissions: `contents: write` and `packages: write` on that job only.

### D-38 Promotion by retagging, deployment by the operator — Applied

The Promote workflow points `:staging` or `:production` to a version with `docker buildx imagetools create`
(no rebuild), in the GitHub environment of that name, so approvals are set in the repository settings.
Rollback is the promotion of the previous version, plus a restore of the backup when a migration is rolled
back, since migrations are forward-only. The host is the operator's: a minimal `docker-compose-deploy.yml`
pulls the environment tag. As the workflow cannot deploy, with an `APP_URL` it waits up to 15 minutes until
`/api/health` reports the promoted version, then runs the smoke tests; without it, the summary says that
nothing was tested. No Kubernetes, Watchtower nor cloud provider.

### D-39 No secret in logs — Applied

Audited: the application logs only identifiers, codes and diagnostics (D-31); session lookups use the token
id, never the signed token; Prisma logs queries in development only, errors otherwise. The workflows use no
secret but the automatic `GITHUB_TOKEN`, passed to actions or as `GH_TOKEN`, never printed; the smoke tests
use a dummy secret; the entrypoint does not trace its commands. The runbook documents which settings are
secrets (`docs/release.md`).

### D-40 CI runners pinned to Ubuntu 24.04 — Applied

The first CI run on GitHub failed at "Install Chromium": `ubuntu-latest` now points to Ubuntu 26.04, which
Playwright 1.57 does not support. Every workflow job runs on `ubuntu-24.04` instead, a supported image, rather
than upgrading Playwright (pinned so that the local Chromium cache keeps working). Revisit when upgrading
Playwright.

### D-41 Development server in Docker — Applied

`docker-compose.yml` is the development server, so that `docker compose up` works in a checkout; the host's file
is `docker-compose-deploy.yml`, copied there as `docker-compose.yml` so that the runbook commands stay short. Only
the source directories are mounted: `node_modules` (built for Alpine) and `.next` stay in the container and never
mix with the machine's. The `dev` stage of the Dockerfile is not part of the released image. The Compose project
is named `fabulo-dev`, so that it never shares containers or volumes with the deployment file.

## After sprint 06 — French and party features

### D-42 French only, without an i18n library — Applied

The interface and the API messages (shown as they are) were translated in place: one language is needed, so no
message catalogue nor locale switch. Error `code`s, URLs, logs and the documentation stay in English. The
prompts sent to Claude too: they already ask for the language of the story. Texts use the typographic
apostrophe (`’`), which locators in tests must use as well.

### D-43 Christmas theme as style overrides — Applied

Temporary by design: `THEME` in `apps/web/src/app/theme.ts` switches it, and the usual styles are kept as they
were, with a set of overrides on top: colours, fonts and spacing, never the arrangement of a screen. A date or an environment variable would have saved one release
in January, but made the static page dynamic. The decorations stay behind the content, and stop with
reduced motion, which the E2E browsers also ask for since the animations slowed the suite down. They are pictures
rather than drawings made in the browser, which would cost each phone the drawing time and the app its code; only the
fire is drawn live, in WebGL. Fonts and pictures are part of the app, which must work without internet.

### D-44 QR code drawn in the browser — Applied

`qrcode.react` (no dependency, SVG) encodes the share link of D-12 on the page itself, so it works on a network
without internet. It stays black on white in every theme. As the link follows the address the host browses from,
the lobby warns on `localhost`, where a phone could not follow it. The E2E test reads the code from a screenshot
with `jsqr`, a development dependency.

### D-45 Story theme from a closed list — Applied

The host picks the theme with the other settings (D-28), and it is stored on the room as a key of a fixed list.
Free text would be more playful, but is one more player input to moderate, show to everyone and send to Claude;
with a list, only known labels reach the prompt. Claude uses it for the title, the tone and the illustrations,
without adding events. The offline story ignores it: it is the players' texts as they are.

### D-46 One style for every illustration — Applied

Each drawing is a separate call, which used to share nothing with the others. Four things now tie them: a fixed
house style in the prompt (graphic novel for adults, in gouache); a visual sheet (`Story.artDirection`) written
with the story, with the palette, the light, the recurring characters and places; the first drawing, made alone
and sent to the others as `<reference>`; and a texture added by the server when a drawing is shown
(`renderDrawing`), identical everywhere, offline landscapes included. Drawing the first one alone costs one
drawing of waiting time. An offline fallback is never the reference. The stored SVG stays as drawn, so the
texture can change without drawing again.

### D-47 Drawings animated with CSS — Applied

Claude may animate transforms and opacity with CSS, which runs in `<img>` and in the exported file; SMIL stays
refused (D-25). Measured in Chromium, the paper grain costs nothing next to an animation, while edge filters
lower the frame rate: the prompt limits them to 3 still groups. Chromium does not pass the reduced motion
preference on to an SVG shown in `<img>`, so a `<picture>` picks a version without animations, in the app and in
the export, which doubles the size of the illustrations in the exported file.

### D-48 Hidden page to try illustrations — Applied

`/admin/illustrations` runs the real prompts without a room. It only exists when `FABULO_ADMIN_PASSWORD` is set,
in development too since the server is open to the local network. The password goes with each request in the
`Authorization` header and stays in the tab's `sessionStorage`: no cookie, no account, no table, so nothing to
protect against cross-site requests. Nothing is stored, failures are shown instead of being replaced by an
offline drawing, and the style can be edited for a try. There is no rate limit on the password: the
documentation asks for a long random one.

### D-49 A model of their own for the illustrations — Applied

The drawings take nearly all the time and tokens of a story, while its text takes about 15 s and writes the
visual sheet that keeps the series consistent (D-46). `FABULO_ILLUSTRATION_MODEL` and
`FABULO_ILLUSTRATION_FAST` only change the drawings. The maintainer compared the models on the admin page and
chose Sonnet 5.5, now the default (2026-12-21); Opus 5.5 still writes the story and the sheet. The admin page
picks from a closed list (`ILLUSTRATION_MODELS`, with the prices used for its estimates) and keeps every
version of a scene to compare them. Fast mode has its own rate limit, zero on an account without access: a
game then goes on at the usual speed, while the admin page shows the error, as a silent change would spoil the
comparison. Haiku gets no server-side fallback: the API has none for it.

### D-50 Story hooks from a closed list — Applied

Once the host has chosen a theme (D-45), the lobby offers hooks: opening situations that every player sees while
writing. As for the themes, they come from a fixed list, 4 per theme, and the room stores a key; free text would
again be a player input to moderate and to send to Claude. The lobby shows 3 at a time, drawn in the browser, with
a button that draws again, those not shown first, and keeps the chosen one: the lists can grow without crowding
the screen. No hook is chosen by default, and there is none without a theme. Claude gets the label in a `<hook>`
tag, as a starting point the pieces may leave, never as events to add. An unknown key, after an update, is
dropped from the state and the prompt, and the game goes on without it.
