# Sprint 08 - Christmas Theme (Temporary)

## Objective

Dress the interface for the holidays, without changing how it works, in a way that is removed in one line.

## Scope

- Christmas colours for the existing screens.
- Light decorations: falling snow and a string of lights (replaced, see [Second version](#second-version)).
- A single switch between the Christmas and the usual look.

Out of scope: a theme picker for players, a switch by date or by environment variable, sounds, the exported
story (a keepsake that outlives the holidays).

## User Stories

- As a player, I want the game to look festive at a Christmas party.
- As a maintainer, I want to go back to the usual look after the holidays without risk.

## Technical Tasks

1. Theme Switch
- Add one `THEME` constant (`christmas` or `default`) in `apps/web/src/app/theme.ts`.
- Keep the current styles as they are; the theme only overrides some of them.

2. Christmas Look
- Override colours only (backgrounds, borders, text), never the layout.
- Keep text contrast at WCAG AA (4.5:1) or better.

3. Decorations
- Draw snow and lights in CSS, without image, dependency or network access.
- Keep them behind the content, ignored by the pointer and by screen readers.
- Stop the animations when the device asks for reduced motion.

## Acceptance Criteria

- Every screen (home, lobby, writing, vote, results, story) shows the Christmas look.
- With `THEME` set to `default`, the styles are exactly the previous ones and no decoration is rendered.
- Decorations never cover, move or block a control, on a phone as on a desktop.
- The existing unit and E2E suites pass unchanged.

## Dependencies

- Sprint 03 to Sprint 05 screens.

## Risks and Mitigations

- Risk: the theme stays after the holidays.
- Mitigation: one line to change, described below, and a reminder in the open questions.

- Risk: snow slows down old phones.
- Mitigation: a few elements, animated with transforms only.

## Test Plan

- Unit: the default theme equals the base styles; the Christmas theme only changes colours; decorations are
  hidden from assistive technologies, and absent from the default theme.
- E2E: decorations on the home page and in a room, not animated with reduced motion; full existing suite.
- Visual check of every screen at phone and desktop sizes.

## Deliverables

- Christmas theme, enabled.

## Second version

The first look was too plain. It is now a living room in the evening, "Au coin du feu", first tried in
`docs/mockups/christmas-fireside.html`. It replaces these points of the scope and tasks above:

- The theme also changes fonts, sizes and spacing, but never how a screen arranges its elements (unit tested).
- Titles use Great Vibes, and everything else EB Garamond. Both fonts are served by the app, with their licences.
- The tree, its lights, the fireplace and the garland are pictures (about 500 KB in total), exported as WebP from the
  canvases of `docs/mockups/christmas-fireside.html`. The wall, the floor and the light are CSS.
- The fire is a small WebGL drawing (`christmas-fire.ts`). Without WebGL, the logs and embers of the picture remain.
- Up to 1100 px wide, the scene stands at the end of the page: there is no wall left beside the cards.

Still true: no dependency, nothing loaded from another server, decorations behind the content, and no animation when
the device asks for reduced motion.

## Removing the theme

Set `THEME` to `"default"` in `apps/web/src/app/theme.ts` and release. To delete it for good, also remove
`christmas.ts`, `christmas.css`, `christmas-decor.tsx`, `christmas-fire.ts`, the `christmas` folder, their tests and
their uses.
