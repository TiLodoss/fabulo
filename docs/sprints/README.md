# Fabulo Sprint Backlog

This folder contains the implementation sprints for the Fabulo monorepo.

## Play Modes

- **Local Mode** (Sprints 01–06): All players are in the same physical room. No account
  or authentication required — players identify by username only.
- **Broadcast Mode** (Sprint 07, future phase): Players join remotely over the internet.
  Requires persistent accounts with passkey-based authentication.

## Sprint Order

### Phase 1 — Local Mode (current focus)

1. Sprint 01 - Foundation and Monorepo
2. Sprint 02 - Local Mode: Anonymous Session and Game Room
3. Sprint 2.1 - End-to-End System Integration Testing
4. Sprint 03 - Join Phase and Game Session Core
5. Sprint 04 - Writing Rounds and Voting
6. Sprint 05 - Generation and AI Illustrations
7. Sprint 06 - Docker, GitHub CI/CD, and Release

### Phase 1.5 — Party Features (Local Mode)

8. Sprint 08 - Christmas Theme (Temporary)
9. Sprint 09 - QR Code to Join a Room
10. Sprint 10 - Story Theme Chosen by the Host
11. Sprint 11 - Consistent Gouache Illustrations and Test Page
12. Sprint 12 - Story Hooks for Each Theme

### Phase 2 — Broadcast Mode (future)

7. Sprint 07 - Broadcast Mode: Auth, Identity, and Passkeys

## Delivery Strategy

- Production foundation first.
- One deployable container image.
- Monorepo with clear app and package boundaries.
- Every sprint includes security, tests, and acceptance criteria.

## Definition of Done Across All Sprints

- Feature scope implemented and reviewed.
- Automated checks pass in CI.
- Documentation updated for new decisions.
- Risks and follow-up items recorded.
