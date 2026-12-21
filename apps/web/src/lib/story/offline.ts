import { createHash } from "node:crypto";
import type { ComposedStory, StoryPiece, StoryProvider } from "./types";

const TITLE_MAX_WORDS = 6;

export const OFFLINE_IMAGE_PROMPT = "Un paysage abstrait aux formes et aux couleurs douces";

/** The start of the first piece, up to its first punctuation mark or a few words. */
export function offlineTitle(pieces: StoryPiece[]): string {
  const words = (pieces[0]?.text ?? "").split(/[.!?;:,\n…]/)[0]!.split(/\s+/);
  const title = words
    .slice(0, TITLE_MAX_WORDS + 1)
    .join(" ")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .split(" ")
    .slice(0, TITLE_MAX_WORDS)
    .join(" ");
  return title ? title.charAt(0).toUpperCase() + title.slice(1) : "Notre histoire";
}

export function offlineStory(pieces: StoryPiece[]): ComposedStory {
  return {
    title: offlineTitle(pieces),
    artDirection: null,
    sections: pieces.map((piece) => ({ text: piece.text, imagePrompt: OFFLINE_IMAGE_PROMPT })),
  };
}

/**
 * A decorative landscape derived from a hash of the text: a sky, a few suns or bubbles and
 * rolling hills, in colours of its own. Deterministic, so the same text always looks the same.
 */
export function offlineIllustration(text: string): string {
  const bytes = createHash("sha256").update(text).digest();
  let index = 0;
  const next = () => bytes[index++ % bytes.length]!;
  const between = (min: number, max: number) => Math.round(min + (next() / 255) * (max - min));

  const hue = between(0, 359);
  const accent = (hue + between(40, 160)) % 360;
  const color = (h: number, s: number, l: number) => `hsl(${h % 360},${s}%,${l}%)`;

  const shapes = Array.from({ length: between(3, 6) }, (_, n) => {
    const h = n % 2 === 0 ? accent : hue + 20;
    return `<circle cx="${between(20, 380)}" cy="${between(20, 170)}" r="${between(12, 60)}" fill="${color(h, 70, between(60, 80))}" opacity="${(between(35, 80) / 100).toFixed(2)}"/>`;
  });

  const hills = [0, 1, 2].map((n) => {
    const base = 190 + n * 35;
    const [a, b, c] = [between(-35, 35), between(-35, 35), between(-25, 25)];
    return `<path d="M0 ${base + c} Q100 ${base + a} 200 ${base} T400 ${base + b} V300 H0 Z" fill="${color(hue + n * 12, 45, 52 - n * 10)}"/>`;
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">`,
    `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0" stop-color="${color(hue, 65, 88)}"/><stop offset="1" stop-color="${color(accent, 60, 94)}"/>`,
    `</linearGradient></defs>`,
    `<rect width="400" height="300" fill="url(#sky)"/>`,
    ...shapes,
    ...hills,
    `</svg>`,
  ].join("");
}

/** Works without network: the story is the winning pieces as they are. */
export const offlineProvider: StoryProvider = {
  name: "offline",
  model: null,
  illustrationModel: null,
  composeStory: async (pieces) => ({
    value: offlineStory(pieces),
    attempts: 0,
    inputTokens: 0,
    outputTokens: 0,
  }),
  drawIllustration: async ({ text }) => ({
    value: offlineIllustration(text),
    attempts: 0,
    inputTokens: 0,
    outputTokens: 0,
  }),
};
