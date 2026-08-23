# Sprint 06 - Docker, GitHub CI/CD, and Release

## Objective

Harden the platform for release with a single production container image, dependable GitHub CI/CD, and repeatable deployment operations.

## Scope

- Single-image production Docker build.
- CI quality gates and artifact publishing.
- Deployment workflow with environment promotion.
- Startup migration handling for Prisma/sqlite.
- Smoke tests and rollback playbook.

## User Stories

- As an operator, I want CI/CD to produce one deployable container so release flow is simple.
- As a maintainer, I want automated quality gates so regressions are blocked.
- As a team, I want rollback and recovery guidance so incidents are manageable.

## Technical Tasks

1. Container Finalization
- Finalize multi-stage Dockerfile for runtime-only image.
- Include migration bootstrapping strategy for sqlite file setup.
- Validate image startup health and graceful shutdown.

2. GitHub Actions Pipelines
- CI workflow: lint, typecheck, unit tests, integration tests, E2E smoke tests, image build.
- CD workflow: tag-based or protected-branch deployment.
- Cache dependencies and Docker layers for speed.

3. Environment and Secrets
- Define required secrets and environment variables contract.
- Add `.env.example` and deployment documentation.
- Ensure secrets are not logged.

4. Release Operations
- Add post-deploy smoke tests.
- Add rollback procedure with previous image promotion.
- Add release checklist and runbook.

## Acceptance Criteria

- GitHub CI passes and publishes one production image artifact.
- Deployed service starts successfully with db migration strategy applied.
- Smoke tests pass after deployment.
- Rollback procedure is documented and validated in dry run.

## Dependencies

- Sprint 01 foundation complete.
- Sprint 02 to Sprint 05 features integrated.
- Sprint 2.1 E2E system integration suite available for CI gating.

## Risks and Mitigations

- Risk: sqlite persistence in containerized environments.
- Mitigation: Explicit volume strategy and migration startup checks.

- Risk: Hidden integration failures despite unit tests.
- Mitigation: Mandatory smoke tests against deployed instance.

## Test Plan

- Pipeline simulation on pull request and release branch.
- Run Sprint 2.1 E2E smoke suite in CI and full E2E suite in release validation.
- End-to-end smoke tests on deployed target.
- Recovery drill for rollback procedure.

## Deliverables

- Single deployable container image.
- CI/CD workflows for build, test, publish, and deploy.
- Release runbook with smoke and rollback steps.
