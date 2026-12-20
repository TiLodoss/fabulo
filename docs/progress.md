# Journal d’avancement

Suivi du lot « français, Noël, code QR, thème d’histoire », commencé le 2026-12-19. Les questions en attente
sont dans [`questions.md`](./questions.md), les décisions dans [`decisions.md`](./decisions.md).

| Priorité | Fonctionnalité                | Plan                | Branche                             | État       |
| -------- | ----------------------------- | ------------------- | ----------------------------------- | ---------- |
| 1        | Site en français              | direct, sans sprint | `feature/french-translation`        | ✅ Terminé |
| 2        | Thème de Noël (temporaire)    | sprint 08           | `feature/sprint-08-christmas-theme` | ✅ Terminé |
| 3        | Code QR pour rejoindre        | sprint 09           | `feature/sprint-09-qr-code`         | ✅ Terminé |
| 4        | Thème d’histoire (choix hôte) | sprint 10           |                                     | 🔲 À faire |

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

## 3. Code QR (sprint 09)

- Code QR du lien de partage dans la salle d’attente, avec un avertissement quand l’hôte utilise `localhost`.
- Vérifié : 6 tests unitaires et 1 test E2E ajoutés (le code est décodé depuis une capture d’écran, puis le lien
  ouvert par un nouveau joueur), suite complète verte.
- Pas vérifié : la lecture avec l’appareil photo d’un vrai téléphone.
