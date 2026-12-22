# Fabulo

> A collaborative party game where players write a story together — one round at a time — and vote on the best pieces, finishing with an AI-illustrated narrative.

[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)](https://tanstack.com/query)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![Turborepo](https://img.shields.io/badge/Turborepo-2-EF4444?logo=turborepo&logoColor=white)](https://turbo.build/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

---

## Table of Contents

- [About](#about)
- [Play Modes](#play-modes)
- [Tech Stack](#tech-stack)
- [Monorepo Structure](#monorepo-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Database Setup](#database-setup)
  - [Story Generation](#story-generation)
- [Development](#development)
- [Testing](#testing)
- [Testing Everything Locally](#testing-everything-locally)
- [Local Mode API](#local-mode-api)
- [Docker and Release](#docker-and-release)
- [Roadmap](#roadmap)
- [License](#license)

---

## About

Fabulo is a real-time multiplayer party game played in rounds. Each round, every player writes a piece of a shared story. At the end of the round, all submissions are revealed and players vote for the best one. The winner of each round contributes their piece to the final narrative. Once all rounds are complete, the winning pieces are assembled into a coherent story and illustrated with AI-generated images.

---

## Play Modes

| Mode                     | Description                                                          | Auth required       |
| ------------------------ | -------------------------------------------------------------------- | ------------------- |
| **Local**                | All players are in the same room. Players identify by username only. | No                  |
| **Broadcast** _(future)_ | Players join remotely over the internet.                             | Yes — passkey-based |

---

## Tech Stack

| Layer           | Technology                                                                      |
| --------------- | ------------------------------------------------------------------------------- |
| Framework       | [Next.js 15](https://nextjs.org/) (App Router)                                  |
| UI              | [React 19](https://react.dev/)                                                  |
| Language        | [TypeScript 5](https://www.typescriptlang.org/)                                 |
| Database        | [Prisma 6](https://www.prisma.io/) + SQLite                                     |
| Data Fetching   | [TanStack Query 5](https://tanstack.com/query)                                  |
| Auth _(future)_ | [Better Auth](https://better-auth.com/) — passkeys                              |
| Testing         | [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/) |
| Monorepo        | [Turborepo 2](https://turbo.build/) + [Yarn 4](https://yarnpkg.com/)            |
| Container       | [Docker](https://www.docker.com/) — multi-stage, single image                   |
| CI/CD           | GitHub Actions                                                                  |

---

## Monorepo Structure

```
fabulo/
├── apps/
│   └── web/              # Next.js application (product surface + API routes)
├── packages/
│   ├── db/               # Prisma schema, client, migrations, and seed
│   ├── query/            # TanStack Query configuration and key factories
│   └── ui/               # Shared UI primitives
└── docs/
    └── sprints/          # Sprint backlog and implementation plans
```

---

## Getting Started

### Prerequisites

- [Node.js 22+](https://nodejs.org/)
- [Yarn 4](https://yarnpkg.com/) — enabled via Corepack (`corepack enable`)
- [Docker](https://www.docker.com/) _(optional, for container builds)_

### Installation

```bash
# Clone the repository
git clone https://github.com/your-org/fabulo.git
cd fabulo

# Enable Corepack so Yarn 4 is used automatically
corepack enable

# Install all dependencies
yarn install
```

### Database Setup

```bash
# Configure the database path for the Prisma CLI
cp packages/db/.env.example packages/db/.env

# Generate the Prisma client
yarn db:generate

# Run migrations (creates the SQLite database)
yarn db:migrate:dev

# Seed initial data (optional)
yarn db:seed
```

The web app uses the same database by default, so no extra configuration is needed. To use another
one, set `DATABASE_URL` in both `packages/db/.env` (Prisma CLI) and `apps/web/.env.local` (Next.js).
Relative paths are resolved from `packages/db/prisma/` in both cases; prefer an absolute path
(`file:/absolute/path/fabulo.db`) outside of development.

Local Mode session settings, in `apps/web/.env.local` (optional, defaults shown):

```env
# Required in production. Optional in development.
LOCAL_MODE_TOKEN_SECRET="replace-with-long-random-secret"

# Default: 180
LOCAL_MODE_SESSION_TTL_MINUTES="180"

# Default: 240
LOCAL_MODE_ROOM_TTL_MINUTES="240"

# Default: true in production, false otherwise.
# Set to "false" when production is reached over plain HTTP (see Docker).
LOCAL_MODE_SECURE_COOKIES="false"
```

### Story Generation

When the game ends, the winning pieces become the final story, with one illustration per piece. It works
offline by default: the story is the winning pieces as written, titled by the start of the first one, with
decorative illustrations drawn from a hash of each text. Nothing leaves the server.

To have Claude compose and illustrate the story, set in `apps/web/.env.local`:

```env
# Enables Claude. Without it, the offline generation is used.
ANTHROPIC_API_KEY="sk-ant-..."

# Optional. Default: claude-opus-5-5
FABULO_STORY_MODEL="claude-opus-5-5"

# Optional. Draws the illustrations. Default: claude-sonnet-5-5
FABULO_ILLUSTRATION_MODEL="claude-opus-5-5"

# Optional. Fast mode for the illustrations: faster, at twice the price. The Anthropic account needs a fast mode
# rate limit above zero; otherwise they are drawn at the usual speed. Only with Opus above: Sonnet, the default, and
# Haiku refuse it, and every drawing would then be made offline
FABULO_ILLUSTRATION_FAST="true"
```

With a key, once a game ends, the server sends Anthropic the winning texts, and the theme and the hook chosen by
the host, if any (never usernames, nor the texts that lost): one request composes the title and smooths the
sections for continuity, and writes a visual sheet (palette, light, characters, places). Then one request per
section draws an SVG illustration, in a style shared by every game: a graphic novel painted in gouache. The
first one is drawn alone and given to the others as their reference, so that the series looks alike. Drawings
have slow CSS animations, which stop for people who ask their system for reduced motion.
A refusal, an invalid or unsafe answer, or an unreachable API after 3 attempts falls back to the offline
rendering of that part, and the host can retry those parts. The logs only record diagnostics (error
code, attempts, model, duration, tokens), never texts or keys.

#### Trying Illustrations Without Playing

Set `FABULO_ADMIN_PASSWORD` next to the API key, restart, and open `/admin/illustrations`. Nothing links to
this page, and it answers 404 while the password is not set. From texts separated by an empty line, it can:

- make a whole series exactly as at the end of a game (story, visual sheet, then drawings);
- draw the texts as they are, as image descriptions;
- draw one scene again after editing its description, the visual sheet or the style;
- draw with another model (Opus, Opus in fast mode, Sonnet or Haiku). Each scene keeps its versions, with
  their duration, tokens and estimated price.

Nothing is stored, and each drawing shows its duration and tokens. A style edited there only applies to that
page: to keep it, copy it into `ILLUSTRATION_STYLE` in `apps/web/src/lib/story/prompts.ts`.

---

## Development

```bash
# Start all apps and packages in watch mode
yarn dev

# Type-check the entire monorepo
yarn typecheck

# Lint the entire monorepo
yarn lint

# Format source files (checked in CI)
yarn format
```

The web app is available at [http://localhost:3000](http://localhost:3000).  
The health endpoint is available at [http://localhost:3000/api/health](http://localhost:3000/api/health).

### With Docker

[`docker-compose.yml`](./docker-compose.yml) runs the same development server in a container, with hot reload:
only Docker is needed, and the steps of [Getting Started](#getting-started) can be skipped.

```bash
cp .env.example .env         # optional: settings such as ANTHROPIC_API_KEY (ignored by git)
docker compose up --build    # then open http://localhost:3000
docker compose down          # add -v to delete the database too
```

The migrations are applied at startup, to a database on a Docker volume, separate from the one of `yarn dev`.
The sources are mounted; after changing dependencies or configuration files, run it again with `--build`.
After changing `.env`, run `docker compose up` again. `yarn dev` does not read this `.env`, but
`apps/web/.env.local`. Both use port 3000: run one at a time.

---

## Testing

```bash
# Run all tests across the monorepo
yarn test
```

Tests use Vitest. Server tests (`*.test.ts`) run in Node against a real SQLite database; component tests
(`*.test.tsx`) run in jsdom with React Testing Library.

Each run creates a temporary database, applies the migrations to it, and deletes it afterwards
(`apps/web/src/test/global-setup.ts`). `DATABASE_URL` is ignored, so tests never touch your development
database.

### E2E

```bash
# Once: install the browser
yarn workspace @fabulo/web playwright install chromium

# Build the app and run the full suite, or only the specs tagged @smoke
yarn test:e2e
yarn test:e2e:smoke

# Playwright options are passed through
yarn test:e2e session.spec.ts --headed
```

Playwright starts the production build on port 3130 with a fresh SQLite database
(`apps/web/e2e/e2e.db`, recreated on each run); the development database is never used.
With `E2E_BASE_URL` set, no server is started and only the `@smoke` specs run, against that URL: they
are the post-deploy smoke tests (see the [release runbook](./docs/release.md#smoke-tests)).

Conventions for new specs, in `apps/web/e2e/*.spec.ts`:

- Import `test` and `expect` from `./fixtures`. Use `newPlayer()` for each player (own browser
  context) and create a new room per test: specs run in parallel on the same server.
- Prefer role and label locators. Add a `data-testid` only when neither identifies the element.
- Never sleep. Use assertions that wait (`await expect(locator)...`), and set up states such as an
  expired session in the database with `prisma` from `@fabulo/db`.
- Tag a test `@smoke` only if it must pass for the app to be usable at all. Smoke tests also run
  against deployments: they may only use HTTP, never the database.

When a test fails, open the trace: `yarn workspace @fabulo/web playwright show-report`. In CI, the
report is attached to the run as the `playwright-report` artifact. CI retries a failed test once; a
test that passes on retry is reported as flaky and must be fixed, not ignored. Reproduce it with
`yarn test:e2e -g "test title" --repeat-each=20`.

---

## Testing Everything Locally

A walkthrough to check the whole project on your machine before a release. Step 1 runs the same checks as
the CI; the next steps cover what only a person can judge. Commands run from the repository root.

### 1. Run the CI Checks

```bash
corepack enable
yarn install
yarn db:generate

# Once: install the browser used by the E2E tests
yarn workspace @fabulo/web playwright install chromium

yarn format:check
yarn lint
yarn typecheck
yarn test       # unit and integration tests
yarn test:e2e   # builds the app, then runs the browser tests
```

These checks create their own temporary databases: your development database is never used. If Chromium
does not start because system libraries are missing, install them with
`yarn workspace @fabulo/web playwright install --with-deps chromium` (asks for `sudo`).

Turborepo caches the results of `build`, `lint`, `typecheck` and `test` in `.turbo/`, keyed by the source
files and the lockfile, not by the operating system. After upgrading the OS or Node.js, add `--force` to run
the tasks again instead of replaying the cache (`yarn build --force`, `yarn test --force`), or delete
`.turbo/`. Otherwise the E2E tests can start an old build whose Prisma engine no longer matches the system:
the server fails with `Prisma Client could not locate the Query Engine`, and Playwright times out waiting
for it.

### 2. Play a Game in the Browser

Set up the database once (see [Database Setup](#database-setup)), then run `yarn dev` and open
[http://localhost:3000](http://localhost:3000).

Each player is a session cookie, so each one needs a separate cookie store: a normal window, a private
window, another browser or another browser profile. All the private windows of a browser share their
cookies, so they count as a single player.

For a short game, choose 1 round, 30 seconds of writing and 15 seconds of voting in the lobby. Then check
that:

- the host creates a room, and other players join with the code, the share link or the QR code of the lobby;
- the game can start only once every player except the host is ready;
- a text being written survives a page reload (drafts are saved as you type);
- the vote is anonymous, and nobody can vote for their own text;
- the results show the winner, and the host can pause, resume and skip a phase;
- after the last round, the final story appears with its illustrations, and "Télécharger l’histoire" saves an
  HTML file that opens offline;
- "Fermer la salle" sends every player back to the home page, with a message.

### 3. Play on Phones

Phones on the same Wi-Fi network can join the development server: open `http://<computer-ip>:3000` on
them, where `<computer-ip>` is the local network address of the computer (for example `192.168.1.20`).
Open the app through that address on the computer too, so that the share link points to it. In development
the cookies work over plain HTTP; Safari on iOS is the browser most worth trying.

On Windows with WSL 2, the address printed by Next.js is internal to WSL and phones cannot reach it. Enable
[mirrored networking](https://learn.microsoft.com/windows/wsl/networking#mirrored-mode-networking) so that
the app answers on the Windows address, and allow port 3000 in the Windows firewall.

### 4. Generate the Story with Claude

Add `ANTHROPIC_API_KEY` to `apps/web/.env.local` (see [Story Generation](#story-generation)) and restart
`yarn dev`, or to `.env` [with Docker](#with-docker), and play a game to the end. The story should be
rewritten as one text, with drawings that match each section. The server logs one `Story part generated`
line for the text, then one per illustration, with the duration and tokens used; `Story part made offline`
means Claude failed for that part. A game costs one call for the text and one per section; set
`FABULO_STORY_MODEL` or `FABULO_ILLUSTRATION_MODEL` to compare a cheaper model. Without the key, the offline story is used.

### 5. Test the Docker Image

Requires [Docker](https://docs.docker.com/get-docker/). On Windows, either install
[Docker Engine](https://docs.docker.com/engine/install/ubuntu/) in the WSL 2 distro, or Docker Desktop with WSL
integration, not both: each one has its own daemon and its own containers. With Docker Engine in WSL, run the
commands below from WSL and keep a WSL session open while using Docker: WSL stops the daemon when its last
session closes. A Windows Docker client pointed at that daemon sees the same containers, but resolves volume
paths in Linux (`/mnt/c/...`, not `C:\...`).

Build the image, then run the same smoke test as the CI: it starts the container on a new volume, waits for
the health check, runs the `@smoke` specs against it, then checks that it stops cleanly and starts again.

```bash
docker build -t fabulo --build-arg APP_VERSION=local .
scripts/smoke-image.sh fabulo   # uses port 3000; set SMOKE_PORT to use another one
```

To run it the way the host does, with [`docker-compose-deploy.yml`](./docker-compose-deploy.yml), give the
local image the name the compose file expects and create the settings file (ignored by git). Stop the development
server first, as it uses the same port:

```bash
docker tag fabulo ghcr.io/tilodoss/fabulo:local
cp .env.example fabulo.env
# In fabulo.env: set LOCAL_MODE_TOKEN_SECRET (openssl rand -base64 32), and
# LOCAL_MODE_SECURE_COOKIES=false to play over plain HTTP.

FABULO_TAG=local docker compose -f docker-compose-deploy.yml up -d
curl http://localhost:3000/api/health    # {"status":"ok","database":"ok","version":"local",...}

# The post-deploy smoke tests, against the running container
E2E_BASE_URL=http://localhost:3000 yarn workspace @fabulo/web test:e2e

docker compose -f docker-compose-deploy.yml down    # add -v to delete the database volume too
```

The container is a production server, so you can also play on it from phones (step 3), as the players of a
real party would.

The Release and Promote workflows only run on GitHub. The [release runbook](./docs/release.md) describes
how to use them.

---

## Local Mode API

Sprint 02 introduces anonymous Local Mode rooms with cookie-backed ephemeral sessions.

### Sharing a Room

The lobby shows a link (`/?room=AB12CD`), also as a QR code, that fills in the room code for whoever opens it. It uses the
address the host is browsing from, so open the app through the network address (for example
`http://192.168.1.20:3000`) rather than `localhost` before sharing it. Browsers only allow the copy button
over HTTPS or on `localhost`; over plain HTTP, select the link instead.

### Session Cookie

- Cookie name: `fabulo_local_session`
- Set on room creation and username claim.
- Attributes: `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production unless
  `LOCAL_MODE_SECURE_COOKIES` is `false`.
- Expiry: minimum of room TTL and session TTL.

### Errors

Every error response has the same shape:

```json
{
  "error": "Ce nom est déjà pris dans cette salle.",
  "code": "USERNAME_TAKEN"
}
```

`error` is meant for humans; clients should rely on `code`. Any endpoint can answer `500 INTERNAL_ERROR`;
the cause is only written to the server logs.

Creating a room and claiming a username open a session, so they need no authentication. Every other
route that changes data must use the guards in `apps/web/src/lib/local-mode/auth.ts`.

### Endpoints

#### Create Room

- `POST /api/local/rooms`
- Request body:

```json
{
  "username": "Host"
}
```

- `username` is optional and defaults to `Hôte`.
- Success response (`201`):

```json
{
  "roomCode": "AB12CD",
  "roomExpiresAt": "2026-06-09T12:00:00.000Z",
  "sessionExpiresAt": "2026-06-09T11:00:00.000Z",
  "player": {
    "id": "player-id",
    "username": "Host",
    "role": "HOST"
  }
}
```

- Errors: `400 INVALID_BODY`, `400 INVALID_USERNAME`, `503 ROOM_CODE_RETRY_LIMIT`.

#### Claim Username

- `POST /api/local/rooms/:code/claim-username`
- Request body:

```json
{
  "username": "Nova"
}
```

- Success response (`201`):

```json
{
  "roomCode": "AB12CD",
  "roomExpiresAt": "2026-06-09T12:00:00.000Z",
  "sessionExpiresAt": "2026-06-09T11:00:00.000Z",
  "player": {
    "id": "player-id",
    "username": "Nova",
    "role": "PLAYER"
  }
}
```

- Errors: `400 INVALID_BODY`, `400 INVALID_USERNAME`, `404 ROOM_NOT_FOUND`, `409 USERNAME_TAKEN`,
  `409 GAME_ALREADY_STARTED`.

#### Room Endpoints

These endpoints require the session cookie of the room. They share the errors
`401 LOCAL_SESSION_MISSING`, `401 LOCAL_SESSION_INVALID`, `403 ROOM_SCOPE_MISMATCH` and
`404 ROOM_NOT_FOUND`. Host-only endpoints add `403 FORBIDDEN_ROLE`.

| Endpoint                            | Who             | Success       | Specific errors                                                               |
| ----------------------------------- | --------------- | ------------- | ----------------------------------------------------------------------------- |
| `GET /api/local/rooms/:code`        | Anyone inside   | `200` + state |                                                                               |
| `POST /api/local/rooms/:code/ready` | Anyone inside   | `200` + state | `400 INVALID_BODY`, `409 GAME_ALREADY_STARTED`                                |
| `POST /api/local/rooms/:code/start` | Host            | `200` + state | `409 NOT_ENOUGH_PLAYERS`, `409 PLAYERS_NOT_READY`, `409 GAME_ALREADY_STARTED` |
| `POST /api/local/rooms/:code/close` | Host            | `204`         |                                                                               |
| `POST /api/local/rooms/:code/leave` | Anyone but host | `204`         | `409 HOST_CANNOT_LEAVE`                                                       |

`ready` takes `{ "ready": true }` or `{ "ready": false }`. `start` takes optional settings:
`{ "roundCount": 3, "writingSeconds": 120, "votingSeconds": 60 }` (1 to 10, 30 to 600 and 15 to 300;
defaults shown) and `storyTheme`, one of the keys of `apps/web/src/lib/story/themes.ts`, such as `"christmas"`
(`null`, the default, for no theme), and `storyHook`, one of the keys of that theme's hooks in
`apps/web/src/lib/story/hooks.ts`, such as `"stolen-sack"` (`null`, the default, for no hook; there is none without
a theme), or `400 INVALID_BODY`. The other `POST` endpoints take no body.
The state is:

```json
{
  "roomCode": "AB12CD",
  "status": "OPEN",
  "minPlayers": 2,
  "canStart": true,
  "players": [
    {
      "id": "host-id",
      "username": "Host",
      "role": "HOST",
      "isReady": false,
      "isOnline": true
    },
    {
      "id": "player-id",
      "username": "Nova",
      "role": "PLAYER",
      "isReady": true,
      "isOnline": true
    }
  ],
  "game": null
}
```

- `status` is `OPEN` (lobby), `IN_PROGRESS` or `FINISHED` (the story stays readable until the room expires or
  is closed). Players can only join while it is `OPEN`. `game` is described below, and `null` in the lobby.
- Clients poll the state every 1.5 seconds (`apps/web/src/lib/local-mode/queries.ts`). Each read also marks
  the caller as present: a player is online when seen in the last 15 seconds.
- `canStart` follows the rule applied by `start`: at least `minPlayers` players, all ready except the host,
  who does not need to be.
- In the lobby, a player unseen for 2 minutes no longer counts, and is removed by the next join or start.
- `close` ends every session of the room. `leave` frees the username in the lobby; once the game has started,
  the player stays listed and only their session ends. Both clear the cookie of the caller.
- A player whose room was closed, or who was removed, gets `401 LOCAL_SESSION_INVALID`.

#### Game Endpoints

A round goes through `WRITING`, `VOTING` and `RESULTS` (15 seconds). The access rules are the same as above.
Each endpoint answers `200` with the whole state, `400 INVALID_BODY` for a malformed body, or
`409 WRONG_PHASE` when the round or phase of the request is not the current one: read the state again.

| Endpoint                                | Who           | Specific errors                                                                     |
| --------------------------------------- | ------------- | ----------------------------------------------------------------------------------- |
| `PUT /api/local/rooms/:code/submission` | Anyone inside | `400 INVALID_TEXT`, `409 ALREADY_SUBMITTED`, `409 GAME_PAUSED`                      |
| `POST /api/local/rooms/:code/vote`      | Anyone inside | `404 SUBMISSION_NOT_FOUND`, `409 SELF_VOTE`, `409 ALREADY_VOTED`, `409 GAME_PAUSED` |
| `POST /api/local/rooms/:code/control`   | Host          | `403 FORBIDDEN_ROLE`                                                                |

- `submission` takes `{ "roundNumber": 1, "text": "Once", "final": false }`. It saves a draft, or the final text
  with `final: true`. Texts are trimmed and limited to 500 characters.
- `vote` takes `{ "roundNumber": 1, "submissionId": "submission-id" }`.
- `control` takes `{ "action": "pause", "roundNumber": 1, "phase": "WRITING" }`, with the round and phase the
  host is looking at. The other actions are `resume` and `skip`.
- Sending the same final text or the same vote again during the phase is accepted.

The `game` part of the state, here during a vote:

```json
{
  "roundCount": 3,
  "storyTheme": "christmas",
  "storyHook": "stolen-sack",
  "story": [{ "roundNumber": 1, "text": "Once upon a time", "author": "Nova" }],
  "round": {
    "number": 2,
    "phase": "VOTING",
    "remainingMs": 42000,
    "isPaused": false,
    "submittedCount": 2,
    "expectedSubmissions": 2,
    "votedCount": 0,
    "expectedVotes": 2,
    "mySubmission": { "text": "A dragon came", "isFinal": true },
    "myVote": null,
    "canVote": true,
    "submissions": [
      {
        "id": "submission-id",
        "text": "A dragon came",
        "isMine": true,
        "author": null,
        "voteCount": null,
        "isWinner": false
      }
    ]
  }
}
```

- `story` holds the winning texts, including the current round once its results are known. `round` is `null`
  when the game is finished, and `finalStory` is `null` until then.
- `submissions` is empty while writing, anonymous and sorted by text during the vote, and ranked with the
  winner first in the results.
- Counts only include the players still in the game.

#### Final Story

Once the game is `FINISHED`, the state reads generate the story in the background (see
[Story Generation](#story-generation)) and `game.finalStory` shows it as it comes:

```json
{
  "status": "READY",
  "title": "The night bakery",
  "provider": "claude",
  "sections": [
    {
      "position": 1,
      "roundNumber": 1,
      "text": "Once upon a time, a baker never slept.",
      "author": "Nova",
      "imageUrl": "/api/local/rooms/AB12CD/illustrations/1?v=1797296949656",
      "imageAlt": "A baker kneading dough under the moon",
      "isFallback": false
    }
  ],
  "exportUrl": "/api/local/rooms/AB12CD/story/export",
  "canRetry": false
}
```

- `status` is `GENERATING`, `READY`, or `EMPTY` when no round had a winner. `title`, `sections` and
  `exportUrl` appear together once the text is written; each `imageUrl` stays `null` until its illustration
  is drawn. Rounds without a winner have no section.
- `provider` is `claude` or `offline`. `isFallback` marks a section that Claude failed to write or
  illustrate, made offline instead. `canRetry` is only true for the host, with Claude configured.

| Endpoint                                             | Who           | Success                     | Specific errors              |
| ---------------------------------------------------- | ------------- | --------------------------- | ---------------------------- |
| `GET /api/local/rooms/:code/illustrations/:position` | Anyone inside | `200` SVG image             | `404 ILLUSTRATION_NOT_FOUND` |
| `GET /api/local/rooms/:code/story/export`            | Anyone inside | `200` HTML file to download | `409 STORY_NOT_READY`        |
| `POST /api/local/rooms/:code/story/retry`            | Host          | `200` + state               | `409 RETRY_UNAVAILABLE`      |

- Illustrations are only served as `image/svg+xml` with a Content-Security-Policy that blocks scripts and
  any external resource; show them with `<img>`.
- An illustration with `&still=1` added to its URL comes without its animations.
- The export is one self-contained HTML file (illustrations inlined), readable offline.
- `retry` generates the fallback parts again: the whole text if it failed, otherwise the failed
  illustrations.

#### Resolve Current Session

- `GET /api/local/session`
- Reads `fabulo_local_session` cookie and resolves active session.
- Success response (`200`):

```json
{
  "roomCode": "AB12CD",
  "sessionExpiresAt": "2026-06-09T11:00:00.000Z",
  "player": {
    "id": "player-id",
    "username": "Nova",
    "role": "PLAYER"
  }
}
```

- Errors: `401 LOCAL_SESSION_MISSING`, `401 LOCAL_SESSION_INVALID` (invalid or expired; clears the cookie).

---

## Docker and Release

The multi-stage Dockerfile produces a single runtime image. At startup it applies the pending migrations
to the SQLite database on its `/data` volume, then starts the server; `/api/health` checks the database
and serves as the container health check.

```bash
# Build and run the image
docker build -t fabulo .
docker run -p 3000:3000 \
  -e LOCAL_MODE_TOKEN_SECRET="replace-with-long-random-secret" \
  -v fabulo-data:/data \
  fabulo
```

Add `-e ANTHROPIC_API_KEY="sk-ant-..."` to generate the story with Claude (see
[Story Generation](#story-generation)).

Session cookies are `Secure` by default, so browsers only keep them over HTTPS. If players reach the
container over plain HTTP on your local network (for example `http://192.168.1.20:3000`), add
`-e LOCAL_MODE_SECURE_COOKIES="false"`. Keep the default when the app is served over HTTPS.

Releases are published to `ghcr.io/tilodoss/fabulo` by pushing a `vX.Y.Z` tag, then promoted to staging
or production with the Promote workflow and run on the host with
[`docker-compose-deploy.yml`](./docker-compose-deploy.yml).
The [release runbook](./docs/release.md) covers the settings and secrets, the release checklist, deploying,
smoke tests, rollback, backups and what to do when the health check fails.

---

## Roadmap

Delivery is organized into ordered sprints. See [`docs/sprints/`](./docs/sprints/) for full details.
Important decisions and open questions are recorded in [`docs/decisions.md`](./docs/decisions.md).

| Sprint | Title                             | Status    |
| ------ | --------------------------------- | --------- |
| 01     | Foundation and Monorepo           | ✅ Done   |
| 02     | Anonymous Session and Game Room   | ✅ Done   |
| 2.1    | End-to-End Integration Testing    | ✅ Done   |
| 03     | Join Phase and Game Session Core  | ✅ Done   |
| 04     | Writing Rounds and Voting         | ✅ Done   |
| 05     | Generation and AI Illustrations   | ✅ Done   |
| 06     | Docker, GitHub CI/CD, and Release | ✅ Done   |
| 07     | Broadcast Mode: Auth and Passkeys | 🔲 Future |
| 08     | Christmas Theme (Temporary)       | ✅ Done   |
| 09     | QR Code to Join a Room            | ✅ Done   |
| 10     | Story Theme Chosen by the Host    | ✅ Done   |
| 11     | Gouache Illustrations, Test Page  | ✅ Done   |
| 12     | Story Hooks for Each Theme        | ✅ Done   |

---

## License

Distributed under the MIT License. See [LICENSE](./LICENSE) for more information.
