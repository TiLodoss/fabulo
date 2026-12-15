# Decision Log

The important decisions taken while reviewing and implementing the sprints, with their reasons. Each entry
can be challenged: the "Open questions" section lists the ones that need a decision from the maintainer.

Status: **Applied** (in `main`), **In progress** (on a sprint branch) or **Planned**.

## Open questions

These were decided by default to keep moving; they deserve a look.

1. **Nothing is pushed.** Every sprint is merged into the local `main` only. The new CI jobs (formatting, E2E)
   have therefore never run on GitHub. Pushing `main` is the next step, then making the `E2E` check required
   in the branch protection so that it blocks merges.
2. **Illustrations drawn by Claude as SVG** (D-29). Simple and one vendor, but stylised. A raster image
   provider (OpenAI Images, Stability…) would look better at the cost of a second vendor and key.
3. **No real phone tested.** Everything is tested in Chromium, including a 375px viewport and plain HTTP over
   the LAN IP. Safari on iOS is the main gap.
4. **Players removed after 2 minutes away from the lobby** (D-18). A phone locked for longer than that must
   rejoin. Lengthen the delay if this proves annoying at real parties.
5. **Claude never called for real** (D-24). No API key was available: the Claude provider is only tested
   against a mocked API. The quality of the stories and drawings, the waiting time (one call for the text,
   then up to 10 drawings, 3 at a time) and the cost per game must be checked on a real game. The default
   model is the most capable Opus; a faster, cheaper one may be enough (`FABULO_STORY_MODEL`).

## Process

### D-01 Local merges, one branch per sprint — Applied

Each sprint has its branch (`feature/sprint-XX-…`), atomic commits, and is merged with `--no-ff` into `main`
once format, lint, typecheck, unit/integration tests, build and E2E pass locally. The previous sprints went
through GitHub pull requests; pushing is left to the maintainer (open question 1).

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
once at server start, so a production server without it still fails fast with a clear message.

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

Chromium only, Playwright pinned to 1.57 (the browser version available on the Ubuntu 20.04 development
machine). The suite builds the app and runs the standalone server, like the Docker image, on its own fresh
database. In CI the whole suite runs on every pull request (it is small); the `@smoke` tag remains for quick
local runs and future post-deploy checks. One retry in CI; a test that only passes on retry is a bug to fix.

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

### D-24 Offline by default, Claude when configured — In progress

Without an API key the game still ends with the story: the winning pieces verbatim, titled by the start of
the first one, with decorative SVG landscapes derived from a hash of each text, so a party without internet
works. With `ANTHROPIC_API_KEY`, Claude (`claude-opus-5-5` by default, `FABULO_STORY_MODEL` to change it)
composes the story with a structured output (title, light smoothing for continuity, a scene description per
section) and draws one SVG per section: one vendor and one key cover both needs (D-29). Player texts are sent
to Anthropic only in that case, which the README states. A refusal or an invalid output falls back to the
offline rendering of that part, and the host can retry those parts.

### D-25 SVG served safely — In progress

Generated SVG is only kept if it is an `<svg>` root under 100 KB without script, foreignObject, event
handler, animation, doctype, `data:`/`javascript:` URL or reference outside the document. It is served from
its own endpoint as `image/svg+xml` with `Content-Security-Policy: default-src 'none'; style-src
'unsafe-inline'; sandbox` and `nosniff`; the UI only uses it through `<img>`, and the export inlines it as a
data URI in `<img>`, in a page that allows no script. Validation is the second line of defence, the image
context the first.

### D-26 In-process generation job — In progress

No queue infrastructure: the story record (with the winning pieces as its input) is created in the
transaction that finishes the room. A state read starts its job as a plain promise on the long-running
server (`after()` would not run outside a request, in tests). A conditional update claims it with a 60 s
lease renewed by a heartbeat, each part is saved as soon as it is made, and an expired lease lets the next
read resume the missing parts. At most 2 stories run at a time per server, illustrations 3 at a time.

### D-29 Illustrations drawn by Claude as SVG — In progress

Claude draws vector illustrations as text: no second vendor or key, nothing binary to store, the same
format as the offline fallback, and an output that can be checked (D-25). They are simple and stylised; a
raster image provider would look better (open question 2).

### D-30 Bounded retries, then a dead letter — In progress

Each call makes at most 3 attempts in total, the SDK's own retries being off so that they do not multiply:
timeouts, network errors, 429 (honouring `retry-after` up to 10 s), 5xx and invalid or unsafe outputs are
retried; a refusal or another 4xx is final. A part that still fails is made offline and keeps its error
code: the game always ends with a readable story, and the state marks those parts (`isFallback`). A game
can make at most `3 × (1 + sections) × 2` calls, enough for one retry by the host; past it, parts are made
offline (`CALL_CAP`). Server-side fallback (`fallbacks: "default"`) lets Anthropic retry a policy decline
on another model before it counts as a refusal.

### D-31 Least data sent and logged — In progress

Only the winning texts are sent to Anthropic, as JSON data that the instructions declare untrusted; never
usernames nor losing texts. Logs and the story record keep diagnostics only: provider, model, attempts,
duration, tokens, error code. No moderation call of its own: the prompts ask for content suitable for all
ages, and a refusal falls back like any failure.
