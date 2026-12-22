# Questions en attente

Aucune n’est bloquante : un choix par défaut a été fait pour avancer, facile à changer.

## Français

1. **Tutoiement.** L’interface tutoie les joueurs (jeu de fête). Préfères-tu le vouvoiement?
   **Réponse (2026-12-19) :** on garde le tutoiement.
2. **Vocabulaire.** _Room_ est devenu « salle », _lobby_ « salle d’attente », _round_ « manche » et _username_
   « nom de joueur ». D’autres termes en tête?
3. **« Je suis prêt ».** Le bouton est au masculin, comme le statut « Prêt ». Une forme neutre (« Prêt·e »)
   serait-elle préférable?

## Thème de Noël

4. **Retrait après les Fêtes.** Le thème se retire en changeant une ligne (`apps/web/src/app/theme.ts`), puis en
   publiant une version. Aimerais-tu plutôt un retrait automatique à une date donnée?
   **Réponse (2026-12-19) :** non, le retrait reste manuel pour le moment.
5. **Histoire exportée.** Le fichier HTML téléchargé garde son apparence habituelle. Doit-il passer en mode Noël?

## Code QR

6. **Joueur déjà dans une autre salle.** Un téléphone encore dans une partie que l’hôte n’a pas fermée reste dans
   cette salle quand il scanne un nouveau code (comme avec le lien, avant ce lot). Il faut d’abord « Quitter », ou
   que l’hôte ferme l’ancienne salle. Faut-il proposer de changer de salle?
   **Réponse (2026-12-19) :** oui, sans urgence. Consigné dans [`progress.md`](./progress.md#à-faire-plus-tard).
7. **Visible par tous.** Chaque joueur voit le code QR dans la salle d’attente, pour inviter son voisin. Le
   réserver à l’hôte?

## Thème d’histoire

8. **Liste des thèmes.** Libre, Noël, Aventure, Conte fantastique, Enquête et mystère, Histoire de peur,
   Science-fiction, Comédie absurde, Histoire d’amour. À ajouter ou à retirer (`apps/web/src/lib/story/themes.ts`)?
9. **Thème personnalisé.** L’hôte choisit dans la liste. Voudrais-tu aussi un champ libre?
10. **Annonce du thème.** Les joueurs le découvrent au début de la première manche. L’afficher dès la salle
    d’attente?

## Accroches

11. **Accroche libre.** L’hôte choisit parmi les accroches du thème. Voudrais-tu aussi qu’il puisse écrire la
    sienne? Il faudrait alors la traiter comme les textes des joueurs dans le message envoyé à Claude.
12. **Thème « Libre ».** Sans thème, aucune accroche n’est proposée. Faut-il en offrir, tirées de tous les thèmes?
13. **Histoire finale.** L’accroche n’apparaît que pendant l’écriture. L’afficher aussi sous le titre de
    l’histoire finale et dans le fichier exporté?
