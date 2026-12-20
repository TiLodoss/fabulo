/** The themes the host can give to the story, with their labels. Also used by the browser. */
export const STORY_THEMES = {
  christmas: "Noël",
  adventure: "Aventure",
  fantasy: "Conte fantastique",
  mystery: "Enquête et mystère",
  horror: "Histoire de peur",
  scifi: "Science-fiction",
  comedy: "Comédie absurde",
  romance: "Histoire d’amour",
} as const;

export type StoryTheme = keyof typeof STORY_THEMES;

export function isStoryTheme(value: unknown): value is StoryTheme {
  return typeof value === "string" && Object.hasOwn(STORY_THEMES, value);
}
