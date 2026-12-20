/** What draws the illustrations. Fast mode writes faster, at a higher price. */
export type IllustrationModel = { id: string; fast: boolean };

/**
 * The choices of the admin page, with their prices in US dollars per million tokens (December 2026:
 * https://platform.claude.com/docs/en/about-claude/pricing). Also used by the browser.
 */
export const ILLUSTRATION_MODELS = {
  opus: { label: "Opus 5.5", id: "claude-opus-5-5", fast: false, input: 4, output: 20 },
  "opus-fast": {
    label: "Opus 5.5, mode rapide (accès requis)",
    id: "claude-opus-5-5",
    fast: true,
    input: 8,
    output: 40,
  },
  sonnet: { label: "Sonnet 5.5", id: "claude-sonnet-5-5", fast: false, input: 2, output: 10 },
  haiku: { label: "Haiku 5.5", id: "claude-haiku-5-5", fast: false, input: 0.1, output: 0.5 },
} as const satisfies Record<
  string,
  IllustrationModel & { label: string; input: number; output: number }
>;

export type IllustrationModelKey = keyof typeof ILLUSTRATION_MODELS;

export function isIllustrationModelKey(value: unknown): value is IllustrationModelKey {
  return typeof value === "string" && Object.hasOwn(ILLUSTRATION_MODELS, value);
}

/** For the logs and the admin page. */
export function describeModel({ id, fast }: IllustrationModel): string {
  return fast ? `${id} (fast)` : id;
}
