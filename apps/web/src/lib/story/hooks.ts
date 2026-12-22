import type { StoryTheme } from "./themes";

/**
 * Opening situations the host can give the players, for each theme. The room stores the key: a label can be
 * reworded freely, while a key removed here only drops the hook of the games that used it. Also used by the
 * browser.
 */
export const STORY_HOOKS: Record<StoryTheme, Readonly<Record<string, string>>> = {
  christmas: {
    "sick-reindeer": "Rudolphe est malade le soir de Noël",
    "stolen-sack": "La hotte du Père Noël a été volée\u00a0!",
    "wrong-address": "Un lutin distrait a livré tous les cadeaux du monde dans la même maison",
    "talking-tree": "À minuit, le sapin du salon s’est mis à parler",
  },
  adventure: {
    "treasure-map": "Une carte au trésor tombe d’un vieux livre de bibliothèque",
    "unknown-island": "Naufragés sur une île qui n’apparaît sur aucune carte",
    "last-airship": "Le dernier dirigeable pour la cité perdue décolle dans une heure",
    "mystery-race": "Une course autour du monde dont personne ne connaît le prix",
  },
  fantasy: {
    "fire-shy-dragon": "Le dragon du royaume a peur du feu",
    "lost-wand": "La fée des dents a perdu sa baguette sous un lit d’enfant",
    "frog-master": "Un apprenti sorcier a changé son maître en grenouille par erreur",
    "shrinking-forest": "Chaque nuit, la forêt enchantée rétrécit un peu plus",
  },
  mystery: {
    "missing-cake": "Le gâteau d’anniversaire a disparu cinq minutes avant la fête",
    "turned-paintings": "Cette nuit, tous les tableaux du musée ont été retournés contre le mur",
    "own-letters": "Le maire du village reçoit des lettres signées… de sa propre main",
    "night-train": "Le train de nuit s’arrête en pleine campagne, et un passager a disparu",
  },
  horror: {
    "extra-room": "Depuis hier, la maison de grand-mère a une pièce de plus",
    "late-reflections": "Les reflets dans les miroirs ont une seconde de retard",
    "own-number": "Le téléphone sonne\u00a0: c’est ton propre numéro qui appelle",
    "sleepless-camp": "Dans cette colonie de vacances, les moniteurs ne dorment jamais",
  },
  scifi: {
    "robot-holidays": "Le robot ménager de la famille réclame des vacances",
    "pancake-signal": "Un signal venu de l’espace répète en boucle une recette de crêpes",
    "no-laughing": "L’équipage atterrit sur une planète où rire est interdit",
    "last-tree": "Le dernier arbre de la Terre est mis aux enchères",
  },
  comedy: {
    "pigeon-mayor": "Un pigeon est élu maire de la ville",
    "missing-socks": "Du jour au lendemain, toutes les chaussettes du monde ont disparu",
    "toaster-talk": "Papi se réveille avec le don de parler aux grille-pain",
    "nap-final": "La finale du championnat du monde de sieste tourne mal",
  },
  romance: {
    "stuck-lift": "Deux voisins qui se détestent restent coincés dans l’ascenseur",
    "late-letter": "Une lettre d’amour arrive avec cinquante ans de retard",
    "rival-bakers": "Deux pâtissiers rivaux doivent faire ensemble le gâteau de mariage du siècle",
    "ghost-in-love": "Un fantôme tombe amoureux du nouveau locataire",
  },
};

/** How many hooks the lobby offers at a time. */
export const SHOWN_HOOKS = 3;

/** A hook of that theme. A story without a theme has none. */
export function isStoryHook(theme: StoryTheme | null, value: unknown): value is string {
  return theme !== null && typeof value === "string" && Object.hasOwn(STORY_HOOKS[theme], value);
}

/** The label of the hook, or null if it is not one of that theme. */
export function getStoryHookLabel(theme: StoryTheme | null, hook: string | null): string | null {
  return theme !== null && isStoryHook(theme, hook) ? STORY_HOOKS[theme][hook]! : null;
}

/**
 * Hooks of the theme to offer: the kept one first, then the others at random, those not shown yet first, so
 * that a new draw always brings something new when the theme has more.
 */
export function drawStoryHooks(
  theme: StoryTheme,
  { shown = [], kept = null }: { shown?: readonly string[]; kept?: string | null } = {},
  random: () => number = Math.random,
): string[] {
  const keepsOne = isStoryHook(theme, kept);
  const others = Object.keys(STORY_HOOKS[theme]).filter((hook) => hook !== kept);
  const fresh = shuffle(
    others.filter((hook) => !shown.includes(hook)),
    random,
  );
  const seen = shuffle(
    others.filter((hook) => shown.includes(hook)),
    random,
  );
  const drawn = [...fresh, ...seen].slice(0, SHOWN_HOOKS - (keepsOne ? 1 : 0));

  return keepsOne ? [kept, ...drawn] : drawn;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other]!, shuffled[index]!];
  }

  return shuffled;
}
