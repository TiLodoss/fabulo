# Sprint 03 - Join Phase and Game Session Core

## Objective

Deliver the multiplayer game session core and joining phase where users enter with a username and participate in a shared room.

## Scope

- Game session lifecycle: create, join, start, close.
- Username-based join flow using the ephemeral session from Local Mode.
- Presence tracking and lobby updates.
- Host controls for game setup and launch.

## User Stories

- As a user, I want to join a game with a username.
- As a host, I want to see who joined before starting.
- As a player, I want to see real-time lobby state so I know the game status.

## Technical Tasks

1. Data Model
- Add tables for game sessions, participants, and status transitions.
- Enforce username uniqueness per game session.

2. API and State
- Implement create/join/list/start endpoints in NextJS runtime.
- Define TanStack Query keys and mutations for lobby data.
- Add optimistic updates where safe.

3. Real-Time Sync
- Implement lightweight real-time channel for lobby presence updates.
- Handle reconnect and stale presence cleanup.

4. UX
- Build join form and lobby screen.
- Add host controls and player readiness indicators.

## Implementation notes

- No extra tables: `Room` is the game session and `Player` the participant. `startedAt`, `closedAt` and
  log lines record the transitions.
- Real time is polling: `GET /api/local/rooms/:code` returns the whole lobby and is also the heartbeat.
- Players unseen for 2 minutes are removed inside the claim and start transactions, without a background job.
- Joining checks the room in the same transaction as the insert, so nobody enters a game being started.

## Auth Guard Rule

Every new `POST`, `PUT`, `PATCH` or `DELETE` route under `api/local/**` must use the guards in
`apps/web/src/lib/local-mode/auth.ts`:

1. Call `requireRoomScopedSession(routeRoomCode)` first.
2. Then call `requireHostRole(session)` if the action is reserved to the host.
3. Pass the trusted actor to the service: `actorPlayerId`, `actorRole` and `roomCode` come from the
   session, never from the request body.
4. Catch errors with `errorResponse` (`lib/local-mode/http.ts`) to answer `{ error, code }`.

Service functions that change data must require these actor parameters and check that the actor belongs
to the room and has the required role before writing, so that a route mistake cannot corrupt a game.

Only the session bootstrap routes (create room, claim username) are exempt, by design.

Each new mutating route must be tested with: missing or invalid cookie (`401`), session of another room
(`403`), wrong role (`403`) and correct session (success). `testAuthGuards`
(`apps/web/src/test/local-mode/auth-matrix.ts`) covers all of them.

## Acceptance Criteria

- User can enter a username and join an active game.
- Duplicate usernames in the same game are rejected with clear errors.
- Lobby membership updates in near real time for all clients.
- Host can start game once constraints are satisfied.

## Dependencies

- Sprint 02 local mode session and game room complete.
- Sprint 2.1 E2E system integration baseline complete (framework, CI smoke, conventions).

## Risks and Mitigations

- Risk: Presence drift on dropped clients.
- Mitigation: Add heartbeat and server-side stale participant cleanup.

- Risk: Race conditions on username claim.
- Mitigation: Enforce unique constraints and transactional join logic.

## Test Plan

- API integration tests for create/join/start flows.
- Concurrency tests for simultaneous joins.
- Create and run E2E lobby tests across multiple browser contexts.
- Extend Sprint 2.1 E2E suite with this sprint's join/start coverage and run it in CI.

## Deliverables

- Join phase implemented.
- Lobby and host controls functioning.
- Session core APIs and data model complete.
