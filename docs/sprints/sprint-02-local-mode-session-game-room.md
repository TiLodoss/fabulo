# Sprint 02 - Local Mode: Anonymous Session and Game Room

## Play Mode Context

This sprint implements **Local Mode**, where all players are physically in the same room.
No account creation or persistent identity is needed. Players identify themselves only by
a username chosen at join time.

Persistent account authentication (Broadcast Mode) is deferred to Sprint 07.

## Objective

Enable a host to create a game room and allow players in the same physical space to join
by picking a username — with no login, no password, and no account required.

## Scope

- Temporary, ephemeral player sessions identified by a server-issued token stored in a
  secure cookie or sessionStorage.
- Game room creation by a host.
- Username-only join flow with no identity persistence beyond the current game.
- Username uniqueness enforced per room.
- Graceful session expiry tied to game lifecycle.

## User Stories

- As a player, I want to join a game by entering only a username so I can start playing
  immediately.
- As a host, I want to create a game room and share a join code or link with players in
  the same room.
- As a player, I want to reconnect to the same session if I accidentally refresh the page.

## Technical Tasks

1. Ephemeral Session Model
- Design a lightweight session token (short-lived, signed, scoped to one game).
- Issue tokens server-side on username claim; store in secure, same-site cookie.
- Add session cleanup on game close or expiry.

2. Game Room API
- Implement create-room endpoint: returns a room code and host session token.
- Implement claim-username endpoint: validates uniqueness per room, returns player token.
- Add list-players endpoint for lobby polling.

3. Prisma Schema
- Add `Room`, `LocalSession`, and `Player` models scoped to local mode.
- Keep schema forward-compatible with the future `User` model from Broadcast Mode.

4. Client Integration
- Build username entry form and room creation flow in NextJS.
- Store session token and room code in client state and cookie.
- Surface clear errors for duplicate usernames.

5. Security Controls
- Tokens must be signed and non-guessable (sufficient entropy).
- Validate token on every state-mutating request.
- Prevent username squatting between game sessions.

## Acceptance Criteria

- Host can create a room and receive a shareable join code.
- Player can join by entering a username; duplicate names in the same room are rejected.
- Player receives a session token that allows reconnection within the game lifecycle.
- No account or persistent identity is created.
- Session tokens expire when the game closes or after a configurable TTL.

## Dependencies

- Sprint 01 foundation complete.

## Risks and Mitigations

- Risk: Session tokens can be guessed or replayed.
- Mitigation: Use cryptographically signed tokens with game-scoped claims; enforce TTL.

- Risk: Schema designed now conflicts with future Broadcast Mode user model.
- Mitigation: Keep `LocalSession` separate and documented as ephemeral; design `Player`
  to optionally reference a future `User` foreign key.

## Test Plan

- Unit tests for token generation, signing, and expiry logic.
- Integration tests for create-room and claim-username endpoints.
- Concurrency test for simultaneous username claims.
- E2E test: host creates room, multiple players join, one duplicate rejected.

## Deliverables

- Ephemeral session and game room foundation for Local Mode.
- Prisma schema with forward-compatible models.
- Username claim and reconnect flows working end to end.

## To fix before completion (_remove this section once done_)
### A) New auth helper module

- **Create** `apps/web/src/lib/local-mode/auth.ts`

Implement:

1. `readLocalModeCookieToken()`  
   - Source: `next/headers` cookies
   - Cookie name from `LOCAL_MODE_SESSION_COOKIE` (`cookie.ts`)

2. `requireAuthenticatedLocalSession()`  
   - Uses `resolveLocalSession(token)` from `service.ts`
   - Throws typed `LocalModeError`-compatible errors:
     - `401 LOCAL_SESSION_MISSING`
     - `401 LOCAL_SESSION_INVALID`

3. `requireRoomScopedSession(expectedRoomCode: string)`  
   - Calls `requireAuthenticatedLocalSession()`
   - Compares normalized room codes
   - Throws `403 ROOM_SCOPE_MISMATCH`

4. `requireHostRole(session)`  
   - Verifies `session.player.role === "HOST"`
   - Throws `403 FORBIDDEN_ROLE`

---

### B) Route usage policy (current routes)

Current local API routes:

- `apps/web/src/app/api/local/rooms/route.ts` (`POST`)
- `apps/web/src/app/api/local/rooms/[code]/claim-username/route.ts` (`POST`)
- `apps/web/src/app/api/local/rooms/[code]/players/route.ts` (`GET`)
- `apps/web/src/app/api/local/session/route.ts` (`GET`)

#### Apply now

1. **`GET /api/local/session`** (`.../local/session/route.ts`)
   - Refactor to use `requireAuthenticatedLocalSession()` for consistency.
   - Keep current behavior of clearing cookie on invalid/expired session.

2. **Document carve-out in code/docs**
   - `POST /api/local/rooms` and `POST /api/local/rooms/[code]/claim-username`
   - Explicitly note: “session bootstrap endpoints; auth not required by design.”

#### Apply as soon as next mutating endpoints land (Sprint 03+)

For every new `POST|PUT|PATCH|DELETE` under `api/local/**`:

- First call `requireRoomScopedSession(routeRoomCode)`
- Then call `requireHostRole()` if host-only action
- Pass trusted actor context into service layer

---

### C) Service-layer contract hardening (future-facing, but scoped)

In `apps/web/src/lib/local-mode/service.ts`, for upcoming mutating operations (start game, pause, submit, vote, etc.):

- Require parameters like:
  - `actorPlayerId`
  - `actorRole`
  - `roomCode` (or `roomId`)
- Validate actor-room and role constraints in service before writes.

This ensures route bypasses can’t mutate state incorrectly.

---

### D) Error contract normalization

Across guarded routes, standardize response payload to:

```json
{ "error": "<human-readable>", "code": "<MACHINE_CODE>" }
```

Recommended codes:

- `LOCAL_SESSION_MISSING`
- `LOCAL_SESSION_INVALID`
- `ROOM_SCOPE_MISMATCH`
- `FORBIDDEN_ROLE`

This aligns with existing `LocalModeError` route handling style.

---

### E) Tests to add (specific files)

1. **New test file**  
   - `apps/web/src/lib/local-mode/auth.test.ts` (unit tests for guard helper)
   - Cases:
     - no cookie token
     - invalid token
     - valid token
     - room mismatch
     - non-host role rejection

2. **Route-level tests** (if route tests exist pattern-wise; otherwise add minimal)
   - Validate `GET /api/local/session` returns consistent auth errors via helper
   - Confirm bootstrap routes still unauthenticated:
     - `POST /api/local/rooms` works without prior cookie
     - `POST /api/local/rooms/[code]/claim-username` works without prior cookie

3. **Future regression template** (for Sprint 03 routes)
   - Add shared auth test matrix for every new mutating route:
     - missing/invalid cookie -> `401`
     - wrong room -> `403`
     - wrong role -> `403`
     - correct auth -> success

---

### F) Documentation updates

- Add short “Auth Guard Rule” section to:
  - `docs/sprints/sprint-03-join-and-session-core.md` (implementation note)
- Optional engineering note in repo docs:
  - “All local mutating routes must use centralized auth guard.”
