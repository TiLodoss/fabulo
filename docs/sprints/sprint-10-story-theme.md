# Sprint 10 - Story Theme Chosen by the Host

## Objective

Let the host give the story a theme, which the players see while they write and which guides the final story.

## Scope

- Theme picked by the host among a short list, with the other game settings of the lobby.
- Theme shown to every player during the writing phase.
- Theme given to Claude when it composes the final story.

Out of scope: free-text themes, a theme per round, a vote on the theme, changing it once the game has started,
the offline story (it uses the winning pieces as they are).

## User Stories

- As a host, I want to choose a theme so that the story fits the mood of the party.
- As a player, I want to see the theme while I write.
- As a host, I want to keep playing without a theme.

## Technical Tasks

1. Data and API
- Add a nullable `storyTheme` column to `Room`: existing rooms and databases stay valid.
- Accept an optional `storyTheme` in `POST /rooms/:code/start`, checked against the list (`400 INVALID_BODY`).
- Add `storyTheme` to the game state (`null` without a theme).

2. Lobby and Writing
- Add a "Thème de l’histoire" list to the game settings, on "Libre" (no theme) by default.
- Show the theme above the text being written.

3. Story Generation
- Tell Claude the theme, to guide the title, the tone and the illustrations, without adding events.
- Without a theme, the message sent is the same as before.

## Acceptance Criteria

- A game started without a theme behaves exactly as before.
- The chosen theme is visible to every player in every writing phase, and survives a page reload.
- An unknown theme is refused and the room stays in the lobby.
- The theme reaches the story provider; the players' texts stay data, never instructions.

## Dependencies

- Sprint 04 game settings.
- Sprint 05 story generation.

## Risks and Mitigations

- Risk: a theme used to slip instructions into the prompt.
- Mitigation: a closed list; only its labels reach the prompt.

- Risk: the migration breaks an existing database.
- Mitigation: one nullable column is added; no table is rebuilt.

## Test Plan

- Unit and integration: accepted and refused themes, the game state with and without a theme, the prompt, the
  provider call, the list in the lobby, the theme in the writing phase.
- E2E: the host picks a theme; every player sees it, including in the next round and after a reload.
- Migration applied to a copy of a database that has rooms.

## Deliverables

- Theme setting in the lobby.
- Migration.
- API documentation.
