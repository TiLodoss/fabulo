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

## Implementation notes

- Two providers behind one interface (`apps/web/src/lib/story`): `offline` by default, with no network
  (the winning pieces verbatim, a title from the start of the first one, decorative SVG landscapes derived
  from a hash of each text), and `claude` when `ANTHROPIC_API_KEY` is set (model `FABULO_STORY_MODEL`,
  default `claude-opus-5-5`). One vendor and one key cover the text and the illustrations.
- Claude: one call composes the title and one section per piece with a structured output (content, order
  and language kept, light smoothing, a scene description per section); one call per section draws an SVG.
  Player texts are sent as JSON data inside tags, with `<` escaped, and the instructions say they are data.
  Usernames and losing texts are never sent. Server-side fallback (`fallbacks: "default"`) is enabled.
- Retries: at most 3 attempts per call in total (the SDK's own retries are off), on timeouts, network
  errors, 429, 5xx and invalid or unsafe outputs, honouring `retry-after` up to 10 s. A refusal or another
  4xx is final. A part that still fails is made offline (the dead letter) and keeps its error code, so every
  game ends with a readable story and the state tells which parts are fallbacks.
- Guardrails: the prompts ask for content suitable for all ages. Generated SVG is only kept if it is an
  `<svg>` root under 100 KB without script, foreignObject, event handler, animation, doctype, `data:` or
  `javascript:` URL, nor any reference outside the document. It is served from its own endpoint with
  `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` and `nosniff`, and
  the UI only shows it through `<img>`. No separate moderation call: the model's own safeguards and the
  fallback cover it.
- Persistence: `Story` (input = the winning pieces as JSON, created in the transaction that finishes the
  room; status, attempts, lease, title, provider, model, error code, call count, tokens) and `StorySection`
  (round, submission, author, text, scene description, SVG, illustration provider, attempts and error
  code). A game without any winning piece gets a `DONE` story with no section: the state says `EMPTY`.
- Orchestration without queue: a state read starts the job of a pending story, or of one whose lease
  expired, in the background (a plain promise on the long-running server). A conditional update claims it,
  a heartbeat renews the 60 s lease, and each part is saved as soon as it is made, so a run that dies only
  loses its current part. Provider calls never happen inside a transaction (one SQLite connection).
- Limits: 2 stories at a time per server, illustrations 3 at a time, and at most
  `3 × (1 + sections) × 2` calls per game (enough for one retry by the host); past it, parts are made
  offline with `CALL_CAP`.
- Diagnostics: provider, model, attempts, duration, tokens and error code are logged per part and summed
  on the story. Texts and keys are never logged.
- The Claude provider was only tested with a mocked API (no key was available): success, refusal, invalid
  JSON, unsafe SVG, truncated answer, timeouts, 429 with `retry-after`, 5xx, authentication error and
  exhausted attempts. Its output quality and latency on real games remain to be checked.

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
