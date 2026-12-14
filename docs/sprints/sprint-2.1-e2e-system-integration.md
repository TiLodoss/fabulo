# Sprint 2.1 - End-to-End System Integration Testing

## Context

Current test coverage is strong at unit and service-integration levels, but the project still
lacks browser-level and full-stack end-to-end verification of critical gameplay flows.

This sprint introduces an E2E testing layer to validate user-visible behavior across the real
UI, API routes, cookies/sessions, and database boundaries.

## Objective

Establish a reliable E2E test suite that validates critical user journeys across Local Mode and
future Broadcast Mode flows, and integrates this suite into CI as a quality gate.

## Scope

- Add E2E test infrastructure (runner, config, fixtures, test DB lifecycle).
- Implement core Local Mode E2E scenarios.
- Add deterministic test data and stable selectors.
- Integrate E2E execution in CI with clear reporting.
- Define conventions for future E2E expansion.

## User Stories

- As a player, I want confidence that joining and reconnecting flows work in a real browser.
- As a host, I want room creation and player lobby behavior to be validated end to end.
- As a maintainer, I want CI to catch regressions in full-stack gameplay flows before release.

## Technical Tasks

1. E2E Infrastructure
- Choose and configure E2E framework (recommended: Playwright for Next.js compatibility).
- Add project-level E2E config, scripts, and test directory conventions.
- Provide isolated test database setup/teardown (or reset) per run.
- Add test server bootstrapping suitable for local and CI runs.

2. Local Mode Critical Paths
- Host creates room and receives shareable code.
- Multiple players join the same room with unique usernames.
- Duplicate username in same room is rejected with clear UI error.
- Session reconnect works after page refresh.
- Expired/invalid session is handled gracefully (redirect/reset flow).

3. Concurrency and Realistic Timing
- Add an E2E scenario with near-simultaneous username claims to confirm one winner.
- Ensure assertions are robust against async UI updates and polling delays.

4. Testability and Stability Improvements
- Add explicit `data-testid` attributes for critical controls/messages.
- Ensure deterministic room/session TTL configuration for test runs.
- Reduce flaky timing dependencies with reusable wait helpers.

5. CI Integration
- Run E2E tests in CI pipeline with artifacts (screenshots/videos/traces on failure).
- Separate fast smoke subset from full E2E suite where needed.
- Document retry policy and flake triage approach.

## Acceptance Criteria

- E2E suite runs locally with one command and validates Local Mode core flows.
- CI executes at least a smoke E2E subset on PRs and blocks merges on failures.
- Duplicate username and reconnect scenarios are covered end to end.
- Failing E2E runs provide actionable artifacts/logs.
- Test conventions are documented for contributors.

## Dependencies

- Sprint 02 Local Mode and subsequent gameplay endpoints/UI available.
- CI environment capable of running headless browsers.

## Risks and Mitigations

- Risk: Flaky tests due to timing/polling race conditions.
- Mitigation: Stable selectors, explicit waits, deterministic test config, targeted retries.

- Risk: E2E duration slows developer and CI feedback loops.
- Mitigation: Keep smoke suite minimal; run full suite on main/nightly as needed.

- Risk: Environment drift between local and CI causes false negatives.
- Mitigation: Standardized scripts, pinned browser versions, documented env contract.

## Test Plan

- Validate E2E infra with a minimal smoke test (app boots, health/local landing reachable).
- Run Local Mode happy-path E2E scenario end to end.
- Run duplicate-username scenario and verify user-facing error.
- Run reconnect-after-refresh scenario and verify session continuity.
- Run concurrency E2E scenario and verify single successful duplicate claim.
- Confirm CI artifact capture by intentionally failing a test in a non-main branch.

## Deliverables

- E2E framework setup and documented execution commands.
- Initial Local Mode E2E coverage for critical paths.
- CI integration with failure artifacts and merge-gate behavior.
- Contributor guide for writing and stabilizing future E2E tests.
