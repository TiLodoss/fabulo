# Sprint 12 - Story Hooks for Each Theme

## Objective

Help the players start the story: once the host has chosen a theme, suggest a few opening situations, a hook,
that every player sees while writing and that Claude knows when it composes the final story.

## Scope

- A closed list of 4 hooks for each theme of sprint 10, written in French, kept with the themes.
- In the game settings, once a theme is chosen: 3 hooks drawn at random, "Aucune" (no hook) chosen by default,
  and a button to draw others.
- Every hook of every theme, folded under the players' ready button, so that they can suggest one to the host
  aloud without looking at the host's screen.
- Hook shown to every player in every writing phase, under the theme.
- Hook given to Claude when it composes the final story.

Out of scope: showing the players what the host is choosing before the start, free-text hooks, hooks without a theme ("Libre"), a vote on the hook, changing it once the game has
started, showing it on the final story or in the exported file, the admin page (it keeps the theme only), the
offline story (it uses the winning pieces as they are).

## Hooks

| Theme              | Hooks                                                                                                                                                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Noël               | Rudolphe est malade le soir de Noël · La hotte du Père Noël a été volée ! · Un lutin distrait a livré tous les cadeaux du monde dans la même maison · À minuit, le sapin du salon s’est mis à parler                                          |
| Aventure           | Une carte au trésor tombe d’un vieux livre de bibliothèque · Naufragés sur une île qui n’apparaît sur aucune carte · Le dernier dirigeable pour la cité perdue décolle dans une heure · Une course autour du monde dont personne ne connaît le prix |
| Conte fantastique  | Le dragon du royaume a peur du feu · La fée des dents a perdu sa baguette sous un lit d’enfant · Un apprenti sorcier a changé son maître en grenouille par erreur · Chaque nuit, la forêt enchantée rétrécit un peu plus                     |
| Enquête et mystère | Le gâteau d’anniversaire a disparu cinq minutes avant la fête · Cette nuit, tous les tableaux du musée ont été retournés contre le mur · Le maire du village reçoit des lettres signées… de sa propre main · Le train de nuit s’arrête en pleine campagne, et un passager a disparu |
| Histoire de peur   | Depuis hier, la maison de grand-mère a une pièce de plus · Les reflets dans les miroirs ont une seconde de retard · Le téléphone sonne : c’est ton propre numéro qui appelle · Dans cette colonie de vacances, les moniteurs ne dorment jamais |
| Science-fiction    | Le robot ménager de la famille réclame des vacances · Un signal venu de l’espace répète en boucle une recette de crêpes · L’équipage atterrit sur une planète où rire est interdit · Le dernier arbre de la Terre est mis aux enchères          |
| Comédie absurde    | Un pigeon est élu maire de la ville · Du jour au lendemain, toutes les chaussettes du monde ont disparu · Papi se réveille avec le don de parler aux grille-pain · La finale du championnat du monde de sieste tourne mal                     |
| Histoire d’amour   | Deux voisins qui se détestent restent coincés dans l’ascenseur · Une lettre d’amour arrive avec cinquante ans de retard · Deux pâtissiers rivaux doivent faire ensemble le gâteau de mariage du siècle · Un fantôme tombe amoureux du nouveau locataire |

The first list, chosen with the maintainer; `apps/web/src/lib/story/hooks.ts` is the reference. Each hook has a
stable key within its theme, such as `christmas` / `stolen-sack`: the room stores the key, so that a label can be
reworded without touching the database.

## User Stories

- As a host, I want hook ideas for the theme I chose so that the players do not start from a blank page.
- As a host, I want other ideas when none of those shown suits the group.
- As a player, I want to read the possible hooks in the lobby, to suggest one without sharing a screen.
- As a player, I want to see the hook while I write.
- As a host, I want to keep playing with a theme and without a hook.

## Technical Tasks

1. Hooks
- Add `STORY_HOOKS` next to the themes: for each theme, its hooks by key, typed so that every theme has some.
- `isStoryHook(theme, value)`: only a key of that theme's hooks, never an inherited property, never without a
  theme.
- `drawStoryHooks(theme, shown, kept, random)`: 3 hooks, the chosen one kept, the others taken first among those
  that were not shown, so that every draw brings something new.

2. Data and API
- Add a nullable `storyHook` column to `Room`: existing rooms and databases stay valid.
- Accept an optional `storyHook` in `POST /rooms/:code/start`, checked against the hooks of the theme sent
  with it (`400 INVALID_BODY`, also for a hook without a theme).
- Add `storyHook` to the game state (`null` without a hook, or if the key no longer exists after an update).

3. Lobby and Writing
- Under "Thème de l’histoire", once a theme is chosen: an "Accroche" radio group with "Aucune" and 3 hooks, and
  a "D’autres idées" button. Changing the theme draws again and goes back to "Aucune".
- Show the hook under the theme, above the text being written; in the first round, invite the players to start
  from it.
- For the players: "Voir les accroches possibles", folded, listing the names of the themes, each one unfolding
  on its own to show its hooks. Nothing to choose, nothing sent to the server.
- Christmas theme: the same look as the other fields of the card.

4. Story Generation
- Tell Claude the hook in a `<hook>` tag after the theme: the starting point the players were given, to
  understand the pieces and inspire the title, never to add events the pieces do not tell.
- Without a hook, the message sent is the same as before.

## Acceptance Criteria

- A game started without a hook, with or without a theme, behaves exactly as before.
- Before any theme is chosen, no hook is shown; once one is, "Aucune" is chosen and 3 hooks of that theme are
  offered.
- "D’autres idées" shows at least one hook that was not shown, and keeps the chosen one.
- In the lobby, every player but the host can unfold every hook of every theme.
- The chosen hook is visible to every player in every writing phase, and survives a page reload.
- An unknown hook, a hook of another theme, or a hook without a theme is refused and the room stays in the lobby.
- The hook reaches the story provider; the players' texts stay data, never instructions.

## Dependencies

- Sprint 10 story theme.
- Sprint 05 story generation.

## Risks and Mitigations

- Risk: a hook used to slip instructions into the prompt.
- Mitigation: a closed list of keys, as for the themes; only our own labels reach the prompt.

- Risk: Claude bends the story toward the hook and invents what the players did not write.
- Mitigation: the prompt presents it as a starting point that the pieces may leave, and keeps the rule against
  adding events.

- Risk: a hook removed or renamed between two versions while a game is running.
- Mitigation: the state and the prompt ignore an unknown key; the game goes on without a hook.

- Risk: the migration breaks an existing database.
- Mitigation: one nullable column is added; no table is rebuilt.

## Test Plan

- Unit and integration: the list (4 hooks per theme, unique labels), accepted and refused hooks, the draws, the
  game state with and without a hook, the prompt, the provider call, the radio group and its draws in the lobby,
  the list of the players, the hook in the writing phase.
- E2E: the host picks a theme and a hook; every player sees it, including after a reload.
- Migration applied to a copy of a database that has rooms.

## Deliverables

- Hook setting in the lobby.
- Migration.
- API documentation.
