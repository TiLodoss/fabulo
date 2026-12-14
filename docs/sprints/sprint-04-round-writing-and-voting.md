# Sprint 04 - Writing Rounds and Voting

## Objective

Implement the round loop where players write story pieces over X rounds and vote on the best contribution at the end of each round.

## Scope

- Configurable number of rounds per game.
- Timed writing phase for each round.
- Submission persistence and lock-at-timeout behavior.
- Voting phase at round end.
- Selection of winning piece per round.

## User Stories

- As a user, I want to write a piece of the story during a round.
- As a user, I want to vote for the best story piece at the end of each round.
- As a host, I want clear round progression and timing controls.

## Technical Tasks

1. Round Engine
- Add game round state machine: writing, voting, results.
- Persist deadlines and server-authoritative phase transitions.
- Add host controls for pause, resume, and skip with audit logs.

2. Writing Flow
- Build writing UI with countdown and autosave draft behavior.
- Persist one submission per player per round.
- Lock submissions at timeout with grace-period policy.

3. Voting Flow
- Build voting UI showing anonymized round submissions.
- Enforce one vote per player per round and prevent self-vote if required.
- Compute winning submission and tie-break policy.

4. Query and Cache Strategy
- Implement TanStack Query invalidation map for round transitions.
- Add subscription-driven cache updates for real-time state changes.

## Implementation notes

- No background job: reading the room state ends a phase that is over. A conditional write makes sure that
  simultaneous reads end it once, and the next deadline is computed from that moment.
- A phase ends 2 seconds after its deadline, to accept requests sent just before it, or as soon as nobody is
  left to wait for. Players who left are never waited for. Results last 15 seconds.
- At the end of the writing phase, drafts become submissions and blank ones are dropped. With fewer than two
  texts there is no vote: the only text wins, or the round has no winner.
- Winner: most votes, then earliest submission (the end of the phase for a draft), then lowest id.
- Requests carry the round they were made for, so a late one is refused instead of landing in the next round.
- Pause, resume and skip are logged with the room code, the host, the round and the phase.

## Acceptance Criteria

- Game runs for configured round count without manual db intervention.
- Players can submit exactly one piece per round within time window.
- Players can cast one valid vote at round end.
- Winning piece is selected and stored for each round.
- Round state remains consistent across refresh and reconnect.

## Dependencies

- Sprint 03 join and session core complete.
- Sprint 2.1 E2E system integration baseline complete (framework, CI smoke, conventions).

## Risks and Mitigations

- Risk: Client clock drift causes timing inconsistencies.
- Mitigation: Server-authoritative timers and phase checks on submit/vote.

- Risk: Duplicate vote writes under retries.
- Mitigation: Unique constraints and idempotent mutation design.

## Test Plan

- Unit tests for state machine and tie-break logic.
- Integration tests for writing and voting constraints.
- Create and run multi-client E2E for complete multi-round scenario.
- Extend Sprint 2.1 E2E suite with writing/voting regressions and execute in CI.

## Deliverables

- End-to-end round writing and voting loop.
- Persisted round winners for downstream generation.
- Stable query invalidation and real-time updates.
