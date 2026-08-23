# Sprint 07 - Broadcast Mode: Auth, Identity, and Passkeys (Future Phase)

## Play Mode Context

This sprint implements **Broadcast Mode**, where players join from different physical
locations over the internet. Players need a persistent account to authenticate into the
system before participating in a game.

This sprint is intentionally deferred until Local Mode (Sprints 01–06) is stable and
released. Nothing in Sprints 01–06 depends on this sprint.

## Objective

Introduce account-based authentication using Better Auth with passkey support (WebAuthn),
giving remote players a persistent, secure identity across multiple game sessions.

## Scope

- User account creation and persistent identity model.
- Better Auth integration in NextJS app.
- Passkey registration and authentication flows (WebAuthn).
- Migration of Local Mode `Player` records to be optionally linked to a `User`.
- Session management, route protection, and multi-device support.

## User Stories

- As a remote player, I want to create an account and sign in with passkeys so I can
  join games from anywhere.
- As a user, I want my game history and identity to persist across sessions.
- As a developer, I want a shared auth layer so identity is consistent across game modes.

## Technical Tasks

1. Auth Domain Setup
- Implement Better Auth server config in `packages/auth`.
- Add `User`, `Credential`, and `AccountSession` tables to Prisma schema.
- Add forward migration from Local Mode `Player` (optional `userId` FK).
- Add migration and rollback documentation.

2. Passkey Flows
- Implement passkey registration challenge and verification.
- Implement passkey login challenge and verification.
- Handle browser compatibility and fallback messaging.

3. Client Integration
- Add auth provider wrapper for NextJS app routes and components.
- Protect broadcast-mode game routes with login guards.
- Implement logout, session expiry, and multi-device session revocation.

4. Security Controls
- Configure secure, same-site cookies and CSRF expectations.
- Add rate limiting for auth challenge endpoints.
- Add audit logs for login, register, and failed challenge attempts using non-sensitive metadata.

5. Mode Routing
- Detect and route players into Local Mode or Broadcast Mode based on game configuration.
- Ensure Local Mode sessions still function without account requirement.

## Acceptance Criteria

- Remote player can register an account with a passkey.
- Remote player can authenticate via passkey and join a broadcast game.
- Local Mode game flow is unaffected by this sprint.
- Protected routes for broadcast games reject unauthenticated access.
- Session termination works on logout and expiry.
- Auth events are logged with safe, non-sensitive metadata.

## Dependencies

- Sprints 01–06 complete and stable in production.
- Sprint 2.1 E2E system integration baseline complete (framework, CI smoke, conventions).
- Schema forward-compatibility from Sprint 02 (`Player` → optional `User` FK) verified.

## Risks and Mitigations

- Risk: WebAuthn browser support inconsistencies for remote players.
- Mitigation: Include capability checks and clear unsupported-flow messaging.

- Risk: Existing Local Mode sessions break after auth migration.
- Mitigation: Keep Local Mode session path independent; Broadcast Mode is additive only.

## Test Plan

- Unit tests for auth service methods, token validation, and session lifecycle.
- Integration tests for register/login/logout flows.
- Create and run E2E tests for protected broadcast-game route behavior.
- Add these broadcast scenarios to the Sprint 2.1 E2E suite and execute in CI.
- Regression tests confirming Local Mode flow is unaffected.
- Security checks for cookie flags, CSRF protection, and passkey ceremony.

## Deliverables

- Better Auth integrated for Broadcast Mode.
- Passkey register/login flows working end to end.
- Prisma user and credential schema with migration from Local Mode models.
- Mode routing logic for Local vs Broadcast game entry.
