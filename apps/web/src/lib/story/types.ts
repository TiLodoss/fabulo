import type { StoryTheme } from "./themes";

/** A winning piece of the game, as stored when the game ends. */
export type StoryPiece = {
  roundNumber: number;
  submissionId: string;
  author: string;
  text: string;
};

/** One section per piece, in the same order. */
export type ComposedStory = {
  title: string;
  sections: Array<{ text: string; imagePrompt: string }>;
};

export type StorySectionInput = { text: string; imagePrompt: string };

/** A provider output with the diagnostics worth keeping. */
export type Generated<T> = {
  value: T;
  attempts: number;
  inputTokens: number;
  outputTokens: number;
};

export type ProviderName = "claude" | "offline";

export interface StoryProvider {
  name: ProviderName;
  /** Null for the offline provider. */
  model: string | null;
  /** The theme chosen by the host, if any, guides the tone. */
  composeStory(pieces: StoryPiece[], theme?: StoryTheme | null): Promise<Generated<ComposedStory>>;
  /** Returns a validated SVG document. */
  drawIllustration(section: StorySectionInput): Promise<Generated<string>>;
}

/** Why a part could not be made by its provider: it is then made offline. */
export type GenerationErrorCode =
  | "REFUSED"
  | "INVALID_OUTPUT"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "RATE_LIMITED"
  | "PROVIDER_ERROR"
  | "AUTH_ERROR"
  | "REQUEST_REJECTED"
  | "CALL_CAP";

export class GenerationError extends Error {
  constructor(
    public readonly code: GenerationErrorCode,
    public readonly attempts: number,
    public readonly inputTokens = 0,
    public readonly outputTokens = 0,
  ) {
    super(`Generation failed: ${code}`);
  }
}
