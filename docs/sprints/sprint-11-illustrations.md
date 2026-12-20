# Sprint 11 - Consistent Gouache Illustrations and Test Page

## Objective

Give the final story illustrations that look like one series, less childish, quietly animated, and a way to try
them without playing a game.

## Scope

- One style for every illustration: a graphic novel painted in gouache, neither childish nor realistic.
- Slow ambient animations, off with reduced motion.
- Hidden, password-protected page to generate illustrations from texts.

Out of scope: another image provider, videos, styles chosen by the host, storing or sharing the tries.

## User Stories

- As a player, I want the illustrations of a story to look drawn by the same hand.
- As a maintainer, I want to try prompts and styles without creating a room and playing rounds.

## Technical Tasks

1. Generation
- Add a house style to the illustration prompt, and a visual sheet to the composed story (`artDirection`).
- Draw the first illustration alone, then give it to the others as their reference.
- Add the same texture to every illustration when it is shown.

2. Animation
- Allow CSS animations of transforms and opacity; keep refusing SMIL and anything external.
- Serve and export a still version for reduced motion.

3. Test Page
- `/admin/illustrations` and its API, enabled by `FABULO_ADMIN_PASSWORD`.

## Acceptance Criteria

- The illustrations of a story share their palette, line, texture and characters.
- A failed first drawing does not prevent the others, and is never their reference.
- Without `FABULO_ADMIN_PASSWORD`, the page and its API answer 404; with it, nothing works without the password.
- Nothing generated on the page is stored.

## Dependencies

- Sprint 05 story generation.

## Risks and Mitigations

- Risk: animated textures slow phones down.
- Mitigation: a still grain, and few edge filters, never on what moves.

- Risk: somebody finds the page and spends the API credits.
- Mitigation: off by default, password checked by every request.

## Test Plan

- Unit and integration: prompts, order and reference of the drawings, still version, admin API and its access.
- E2E: the admin page makes a series offline.
- Real series generated with Claude and reviewed by eye.

## Deliverables

- New prompts, migration, test page, documentation.
