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
- [Development](#development)
- [Testing](#testing)
- [Local Mode API](#local-mode-api)
- [Docker](#docker)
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
```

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

---

## Testing

```bash
# Run all tests across the monorepo
yarn test
```

Tests use Vitest with jsdom and React Testing Library. Test setup lives in `apps/web/src/test/setup.ts`.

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

Conventions for new specs, in `apps/web/e2e/*.spec.ts`:

- Import `test` and `expect` from `./fixtures`. Use `newPlayer()` for each player (own browser
  context) and create a new room per test: specs run in parallel on the same server.
- Prefer role and label locators. Add a `data-testid` only when neither identifies the element.
- Never sleep. Use assertions that wait (`await expect(locator)...`), and set up states such as an
  expired session in the database with `prisma` from `@fabulo/db`.
- Tag a test `@smoke` only if it must pass for the app to be usable at all.

When a test fails, open the trace: `yarn workspace @fabulo/web playwright show-report`. In CI, the
report is attached to the run as the `playwright-report` artifact. CI retries a failed test once; a
test that passes on retry is reported as flaky and must be fixed, not ignored. Reproduce it with
`yarn test:e2e -g "test title" --repeat-each=20`.

---

## Local Mode API

Sprint 02 introduces anonymous Local Mode rooms with cookie-backed ephemeral sessions.

### Session Cookie

- Cookie name: `fabulo_local_session`
- Set on room creation and username claim.
- Attributes: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production.
- Expiry: minimum of room TTL and session TTL.

### Endpoints

#### Create Room

- `POST /api/local/rooms`
- Request body:

```json
{
  "username": "Host"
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
    "username": "Host",
    "role": "HOST"
  }
}
```

- Errors: `400` invalid input, `503` room code retry limit, `500` server error.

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

- Errors: `400` invalid body/username, `404` room unavailable, `409` username taken, `500` server error.

#### List Players

- `GET /api/local/rooms/:code/players`
- Success response (`200`):

```json
{
  "roomCode": "AB12CD",
  "players": [
    { "id": "host-id", "username": "Host" },
    { "id": "player-id", "username": "Nova" }
  ]
}
```

- Errors: `404` room unavailable, `500` server error.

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

- Errors: `401` missing/expired/invalid session (invalid sessions clear cookie).

---

## Docker

The project ships with a multi-stage Dockerfile that produces a single minimal runtime image.

```bash
# Build the container image
docker build -t fabulo .

# Run the container
docker run -p 3000:3000 \
  -e DATABASE_URL="file:/data/fabulo.db" \
  -e LOCAL_MODE_TOKEN_SECRET="replace-with-long-random-secret" \
  -v fabulo-data:/data \
  fabulo
```

---

## Roadmap

Delivery is organized into ordered sprints. See [`docs/sprints/`](./docs/sprints/) for full details.

| Sprint | Title                             | Status         |
| ------ | --------------------------------- | -------------- |
| 01     | Foundation and Monorepo           | ✅ Done        |
| 02     | Anonymous Session and Game Room   | 🚧 In progress |
| 2.1    | End-to-End Integration Testing    | ✅ Done        |
| 03     | Join Phase and Game Session Core  | 🔲 Planned     |
| 04     | Writing Rounds and Voting         | 🔲 Planned     |
| 05     | Generation and AI Illustrations   | 🔲 Planned     |
| 06     | Docker, GitHub CI/CD, and Release | 🔲 Planned     |
| 07     | Broadcast Mode: Auth and Passkeys | 🔲 Future      |

---

## License

Distributed under the MIT License. See [LICENSE](./LICENSE) for more information.
