import { createClaudeProvider } from "./claude";
import { offlineProvider } from "./offline";
import type { StoryProvider } from "./types";

/** Claude when an API key is configured, the offline provider otherwise. Read on use. */
export function getStoryProvider(): StoryProvider {
  const apiKey = process.env["ANTHROPIC_API_KEY"];

  return apiKey
    ? createClaudeProvider({
        apiKey,
        model: process.env["FABULO_STORY_MODEL"],
        illustrationModel: process.env["FABULO_ILLUSTRATION_MODEL"],
        fastIllustrations: process.env["FABULO_ILLUSTRATION_FAST"] === "true",
      })
    : offlineProvider;
}

export function isClaudeConfigured(): boolean {
  return Boolean(process.env["ANTHROPIC_API_KEY"]);
}
