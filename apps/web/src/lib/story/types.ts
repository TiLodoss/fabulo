import type { IllustrationModel } from "./models";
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
  /** The visual sheet shared by the illustrations. Null for the offline provider. */
  artDirection: string | null;
  sections: Array<{ text: string; imagePrompt: string }>;
};

export type StorySectionInput = { text: string; imagePrompt: string };

/** What makes the illustrations of a story look alike. */
export type DrawingContext = {
  artDirection?: string | null;
  /** The first illustration of the story, as drawn by the provider. */
  reference?: string | null;
  /** Replaces the usual style, for a try on the admin page. */
  style?: string;
  /** Replaces the configured model, for a try on the admin page. */
  model?: IllustrationModel;
};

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
  /** Writes the story. Null for the offline provider. */
  model: string | null;
  /** Draws the illustrations, as shown in the logs. Null for the offline provider. */
  illustrationModel: string | null;
  /**
   * The theme chosen by the host, if any, guides the tone. The hook, a key of STORY_HOOKS[theme], is where the
   * players were invited to start.
   */
  composeStory(
    pieces: StoryPiece[],
    theme?: StoryTheme | null,
    hook?: string | null,
  ): Promise<Generated<ComposedStory>>;
  /** Returns a validated SVG document. */
  drawIllustration(
    section: StorySectionInput,
    context?: DrawingContext,
  ): Promise<Generated<string>>;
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
