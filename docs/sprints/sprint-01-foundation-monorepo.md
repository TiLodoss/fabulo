# Sprint 01 - Foundation and Monorepo

## Objective

Establish a production-ready monorepo foundation that supports NextJS, TanStack Query, Better Auth, Prisma with sqlite, and Docker-first delivery via GitHub Actions.

## Scope

- Monorepo bootstrap with workspace package manager and task runner.
- App layout:
  - `apps/web` (NextJS runtime app for product surface and APIs).
- Shared packages:
  - `packages/db` for Prisma client and schema.
  - `packages/ui` for shared UI primitives.
  - `packages/query` for TanStack Query configuration and key factories.
- Local sqlite strategy with environment-aware paths.
- Baseline Dockerfile and GitHub CI workflow.

## User Stories

- As an engineer, I want a single monorepo setup so that features can be delivered consistently across apps.
- As a maintainer, I want CI checks on every pull request so that quality gates are enforced early.
- As a deployer, I want a single container build target so that operations remain simple.

## Technical Tasks

1. Workspace and Tooling
- Initialize root workspace configuration.
- Configure scripts for lint, typecheck, test, build, and db tasks.
- Add coding conventions and formatter settings.

2. App and Package Scaffolding
- Scaffold `apps/web` with NextJS and TypeScript.
- Create shared package templates and path aliases.

3. Data Layer
- Create initial Prisma schema in `packages/db`.
- Configure sqlite file per environment: local dev, CI, container runtime.
- Add migration and seed commands.

4. Docker and CI
- Write multi-stage Dockerfile that builds the monorepo and outputs one runtime image.
- Add GitHub Action for lint, typecheck, tests, and container build.
- Add `.dockerignore` and cache strategy.

5. Observability and Ops Baseline
- Add health endpoint in runtime app.
- Add basic structured logging format.

## Acceptance Criteria

- Monorepo installs and builds locally with one root command.
- `apps/web` compiles successfully.
- Prisma migration runs against sqlite in dev and CI.
- GitHub CI executes lint, typecheck, test, and container build.
- A single image can start and expose a healthy service endpoint.

## Dependencies

- None.

## Risks and Mitigations

- Risk: Monorepo package boundaries become blurry as features grow.
- Mitigation: Enforce clear ownership and import boundaries between `apps/web` and shared packages.

- Risk: sqlite file paths differ by environment.
- Mitigation: Centralize db path resolution in one configuration module.

## Test Plan

- Verify workspace scripts in clean install.
- Validate both app builds and package typechecks.
- Run Prisma migration and seed in CI mode.
- Build and run container locally, then hit health endpoint.

## Deliverables

- Monorepo skeleton with apps and packages.
- Root scripts and CI workflow.
- Docker build pipeline producing one image.
- Initial architecture and setup documentation.
