# Sprint 05 - Generation and AI Illustrations

## Objective

Generate the final collaborative story from winning round pieces and produce AI-generated illustrations.

## Scope

- Aggregation pipeline for selected round pieces.
- Prompt composition pipeline for narrative continuity.
- Illustration generation for major story beats.
- Output persistence and retrieval.
- Retry, fallback, and moderation-safe failure handling.

## User Stories

- As a system, I want to take every story piece that has been voted to create a complete story.
- As a user, I want the final story to include generated illustrations.
- As an operator, I want resilient generation jobs that recover from provider failures.

## Technical Tasks

1. Aggregation and Prompting
- Build service that assembles winning pieces in chronological order.
- Generate structured prompts for text and image providers.
- Persist generation inputs and outputs for traceability.

2. Generation Orchestration
- Implement async job workflow for text and image generation.
- Add retry policy with max attempts and dead-letter handling.
- Add provider abstraction to avoid lock-in.

3. Content Safety and Guardrails
- Apply moderation checks before and after generation.
- Enforce output constraints and fallback messaging.
- Capture non-sensitive diagnostics for failed jobs.

4. Result Experience
- Build final story view with sectioned text and illustrations.
- Add download/share export format for final story package.

## Acceptance Criteria

- Final story is generated from stored winning pieces only.
- At least one illustration is generated per configured story beat.
- Failed provider calls retry and surface deterministic error states.
- Generation record includes metadata for observability and reprocessing.

## Dependencies

- Sprint 04 writing rounds and voting complete.
- Sprint 2.1 E2E system integration baseline complete (framework, CI smoke, conventions).

## Risks and Mitigations

- Risk: AI output quality variability.
- Mitigation: Use prompt templates, validation rules, and post-processing checks.

- Risk: Cost spikes under concurrent games.
- Mitigation: Queue limits, budget thresholds, and per-game generation caps.

## Test Plan

- Unit tests for aggregation and prompt builders.
- Integration tests with mocked provider adapters.
- Create and run E2E test from game completion to rendered final story.
- Extend Sprint 2.1 E2E suite with generation-output rendering coverage and execute in CI.

## Deliverables

- AI generation pipeline for final story and images.
- Final story page with persisted outputs.
- Operational controls for retries, limits, and moderation.
