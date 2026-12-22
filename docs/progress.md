# Journal d’avancement

Suivi du lot « français, Noël, code QR, thème d’histoire », commencé le 2026-12-19. Les questions en attente
sont dans [`questions.md`](./questions.md), les décisions dans [`decisions.md`](./decisions.md).

| Priorité | Fonctionnalité                | Plan                | Branche                             | État       |
| -------- | ----------------------------- | ------------------- | ----------------------------------- | ---------- |
| 1        | Site en français              | direct, sans sprint | `feature/french-translation`        | ✅ Terminé |
| 2        | Thème de Noël (temporaire)    | sprint 08           | `feature/sprint-08-christmas-theme` | ✅ Terminé |
| 3        | Code QR pour rejoindre        | sprint 09           | `feature/sprint-09-qr-code`         | ✅ Terminé |
| 4        | Thème d’histoire (choix hôte) | sprint 10           | `feature/sprint-10-story-theme`     | ✅ Terminé |

## État de départ

`main` (`69b1901`) : format, lint et typecheck verts, 276 tests unitaires et d’intégration, 23 tests E2E.

## 1. Site en français

- Attentes des tests traduites en premier, puis l’interface, les messages d’erreur de l’API (affichés tels
  quels), le titre de secours, l’export HTML et `lang="fr"`.
- Vérifié : format, lint, typecheck, 276 tests unitaires, 23 tests E2E.

## 2. Thème de Noël (sprint 08)

- Couleurs de Noël, neige et guirlande, par-dessus les styles habituels qui restent intacts.
- Vérifié : 3 tests unitaires et 2 tests E2E ajoutés, suite complète verte, captures de chaque écran en format
  téléphone et bureau, contraste des textes d’au moins 5,4:1.
- Pour le retirer : `THEME = "default"` dans `apps/web/src/app/theme.ts`.
- Deuxième version (2026-12-21) : « Au coin du feu », un salon avec sapin, cheminée et feu animé, et de nouvelles
  polices. Maquette : `docs/mockups/christmas-fireside.html`.
- Pas vérifié : la fluidité du feu sur un vrai téléphone.

## 3. Code QR (sprint 09)

- Code QR du lien de partage dans la salle d’attente, avec un avertissement quand l’hôte utilise `localhost`.
- Vérifié : 6 tests unitaires et 1 test E2E ajoutés (le code est décodé depuis une capture d’écran, puis le lien
  ouvert par un nouveau joueur), suite complète verte.
- Pas vérifié : la lecture avec l’appareil photo d’un vrai téléphone.

## 4. Thème d’histoire (sprint 10)

- Liste « Thème de l’histoire » dans les réglages de la partie (« Libre » par défaut, 8 thèmes), rappel du thème
  pendant l’écriture, et thème transmis à Claude pour l’histoire finale.
- Migration : une colonne facultative sur `Room`, essayée sur une copie de base contenant une partie. Elle
  s’applique seule au démarrage des conteneurs; avec `yarn dev`, lancer `yarn install`, `yarn db:generate` et
  `yarn db:migrate:dev` une fois.
- Vérifié : 25 tests unitaires et 1 test E2E ajoutés, suite complète verte.
- Image Docker de production construite avec l’ensemble du lot : `scripts/smoke-image.sh` passe.
- Pas vérifié : le résultat avec la vraie API Claude (aucune clé disponible, comme au sprint 05).

## À faire plus tard

- **Changer de salle en scannant un code** (pas urgent). Un joueur encore dans une salle y reste quand il ouvre
  le lien ou le code QR d’une autre : lui proposer de quitter la première pour rejoindre la nouvelle. À prévoir :
  le cas de l’hôte, qui ne peut pas quitter sa salle sans la fermer, et celui d’une partie en cours, qu’on ne peut
  plus rejoindre après l’avoir quittée. En attendant, « Quitter » puis scanner de nouveau.
- **Retirer le thème de Noël** après les Fêtes, à la main : `THEME = "default"` dans `apps/web/src/app/theme.ts`.

## 5. Illustrations gouache et page d’essai (sprint 11)

- Branche `feature/sprint-11-illustrations`. Style « BD gouache » commun, fiche visuelle par histoire, premier
  dessin donné en référence aux suivants, animations lentes en CSS.
- Page cachée `/admin/illustrations`, active seulement avec `FABULO_ADMIN_PASSWORD`.
- Migration : une colonne facultative sur `Story`. Avec `yarn dev`, lancer `yarn db:generate` et
  `yarn db:migrate:dev` une fois.
- Vérifié avec la vraie API Claude : deux histoires de 3 scènes et un dessin seul, de 80 à 200 s par dessin.
- Pas vérifié : la fluidité des animations sur un vrai téléphone.
- Modèle des dessins réglable à part (`FABULO_ILLUSTRATION_MODEL`, `FABULO_ILLUSTRATION_FAST`), avec un
  sélecteur sur la page d’essai. Opus, Sonnet et Haiku répondent avec la clé actuelle; le mode rapide est refusé
  (limite de 0 pour l’organisation).
- Après essais, Sonnet 5.5 est retenu pour les dessins et devient le modèle par défaut (2026-12-21).

## 6. Accroches par thème (sprint 12)

- Branche `feature/sprint-12-story-hooks`. 4 accroches par thème; dans les réglages, 3 tirées au hasard une fois
  le thème choisi, « Aucune » par défaut et un bouton « D’autres idées ». L’accroche s’affiche sous le thème
  pendant l’écriture et part à Claude dans une balise `<hook>`.
- Dans la salle d’attente, les joueurs peuvent déplier « Voir les accroches possibles » : les noms des thèmes,
  chacun dépliable pour lire ses accroches, en lecture seule, pour en suggérer une à l’hôte. Le choix de l’hôte n’est pas partagé avant
  le lancement.
- Migration : une colonne facultative sur `Room`, essayée sur une copie de base contenant une partie. Avec
  `yarn dev`, lancer `yarn db:generate` et `yarn db:migrate:dev` une fois.
- Vérifié : 41 tests unitaires et d’intégration ajoutés (407 au total), test E2E du thème étendu à l’accroche
  (28 au total), suite complète verte; captures du salon d’attente et de l’écriture en format téléphone et
  bureau, avec le thème de Noël.
- Pas vérifié : le résultat avec la vraie API Claude.
