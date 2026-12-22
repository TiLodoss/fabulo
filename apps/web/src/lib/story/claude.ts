import Anthropic from "@anthropic-ai/sdk";
import { describeModel, type IllustrationModel } from "./models";
import {
  buildIllustrationPrompt,
  buildIllustrationSystemPrompt,
  buildStoryPrompt,
  STORY_SYSTEM_PROMPT,
} from "./prompts";
import { extractSvg } from "./svg";
import {
  GenerationError,
  type ComposedStory,
  type Generated,
  type GenerationErrorCode,
  type StoryProvider,
} from "./types";

export const DEFAULT_STORY_MODEL = "claude-opus-5-5";
/** Chosen after comparing the models on the admin page. */
export const DEFAULT_ILLUSTRATION_MODEL = "claude-sonnet-5-5";

/** Attempts per call, transport errors and invalid outputs included. The SDK does not retry. */
export const MAX_ATTEMPTS = 3;

const MAX_RETRY_DELAY_MS = 10_000;

type Options = {
  apiKey: string;
  /** Writes the story and its visual sheet. */
  model?: string;
  /** Draws the illustrations. */
  illustrationModel?: string;
  fastIllustrations?: boolean;
  /** Per attempt. */
  timeoutMs?: { story: number; illustration: number };
  /** For tests. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

const RETRYABLE: GenerationErrorCode[] = [
  "INVALID_OUTPUT",
  "TIMEOUT",
  "NETWORK_ERROR",
  "RATE_LIMITED",
  "PROVIDER_ERROR",
];

const STORY_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    artDirection: { type: "string" },
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: { text: { type: "string" }, imagePrompt: { type: "string" } },
        required: ["text", "imagePrompt"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "artDirection", "sections"],
  additionalProperties: false,
};

function toErrorCode(error: unknown): GenerationErrorCode {
  if (error instanceof Anthropic.APIConnectionTimeoutError) return "TIMEOUT";
  if (error instanceof Anthropic.APIConnectionError) return "NETWORK_ERROR";
  if (error instanceof Anthropic.RateLimitError) return "RATE_LIMITED";
  if (error instanceof Anthropic.InternalServerError) return "PROVIDER_ERROR";
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return "AUTH_ERROR";
  }
  if (error instanceof Anthropic.APIError) return "REQUEST_REJECTED";
  throw error;
}

function retryAfterMs(error: unknown): number | null {
  const seconds = Number(error instanceof Anthropic.APIError && error.headers?.get("retry-after"));
  return seconds > 0 ? Math.min(seconds * 1_000, MAX_RETRY_DELAY_MS) : null;
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;

/** The composed story, if the answer has the expected shape: one section per piece. */
export function parseStory(text: string, pieceCount: number): ComposedStory | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }

  const { title, artDirection, sections } = (value ?? {}) as Record<string, unknown>;

  if (
    !isText(title, 120) ||
    !isText(artDirection, 5_000) ||
    !Array.isArray(sections) ||
    sections.length !== pieceCount ||
    !sections.every(
      (section) => isText(section?.text, 2_000) && isText(section?.imagePrompt, 1_000),
    )
  ) {
    return null;
  }

  return {
    title: title.trim(),
    artDirection: artDirection.trim(),
    sections: sections.map(({ text: sectionText, imagePrompt }) => ({
      text: sectionText.trim(),
      imagePrompt: imagePrompt.trim(),
    })),
  };
}

export function createClaudeProvider(options: Options): StoryProvider {
  const model = options.model || DEFAULT_STORY_MODEL;
  const illustrationModel: IllustrationModel = {
    id: options.illustrationModel || DEFAULT_ILLUSTRATION_MODEL,
    fast: options.fastIllustrations ?? false,
  };
  const timeoutMs = options.timeoutMs ?? { story: 90_000, illustration: 300_000 };
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const client = new Anthropic({ apiKey: options.apiKey, maxRetries: 0, fetch: options.fetch });

  /** One call, with up to MAX_ATTEMPTS attempts. A refusal is final: retrying would not help. */
  async function generate<T>(
    request: {
      model: IllustrationModel;
      /** Goes on at the usual speed when fast mode is rate limited. */
      canSlowDown?: boolean;
      system: string;
      prompt: string;
      effort: "low" | "medium";
      /** Thinking included. */
      maxTokens: number;
      json: boolean;
    },
    timeout: number,
    parse: (text: string) => T | null,
  ): Promise<Generated<T>> {
    let inputTokens = 0;
    let outputTokens = 0;
    let { fast } = request.model;

    for (let attempt = 1; ; attempt += 1) {
      let code: GenerationErrorCode = "INVALID_OUTPUT";
      let delay = attempt * 1_000;

      try {
        const message = await client.beta.messages.create(
          {
            model: request.model.id,
            ...(fast && { speed: "fast" as const }),
            max_tokens: request.maxTokens,
            system: request.system,
            messages: [{ role: "user", content: request.prompt }],
            output_config: {
              effort: request.effort,
              ...(request.json && { format: { type: "json_schema", schema: STORY_SCHEMA } }),
            },
            // A policy decline is retried server-side on the model Anthropic recommends, except on
            // Haiku, which has none.
            ...(!request.model.id.startsWith("claude-haiku") && {
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default" as const,
            }),
          },
          { timeout },
        );
        inputTokens += message.usage.input_tokens;
        outputTokens += message.usage.output_tokens;

        if (message.stop_reason === "refusal") {
          throw new GenerationError("REFUSED", attempt, inputTokens, outputTokens);
        }

        const text = message.content.flatMap((block) =>
          block.type === "text" ? [block.text] : [],
        );
        const value = message.stop_reason === "max_tokens" ? null : parse(text.join(""));

        if (value !== null) {
          return { value, attempts: attempt, inputTokens, outputTokens };
        }
      } catch (error) {
        if (error instanceof GenerationError) {
          throw error;
        }
        code = toErrorCode(error);
        delay = retryAfterMs(error) ?? delay;
        // Fast mode has its own rate limit, which is zero for accounts without access to it.
        if (code === "RATE_LIMITED" && fast && request.canSlowDown) {
          fast = false;
          delay = 0;
        }
      }

      if (!RETRYABLE.includes(code) || attempt >= MAX_ATTEMPTS) {
        throw new GenerationError(code, attempt, inputTokens, outputTokens);
      }
      await sleep(delay);
    }
  }

  return {
    name: "claude",
    model,
    illustrationModel: describeModel(illustrationModel),
    composeStory: (pieces, theme, hook) =>
      generate(
        {
          model: { id: model, fast: false },
          system: STORY_SYSTEM_PROMPT,
          prompt: buildStoryPrompt(pieces, theme, hook),
          effort: "low",
          maxTokens: 16_000,
          json: true,
        },
        timeoutMs.story,
        (text) => parseStory(text, pieces.length),
      ),
    drawIllustration: (section, context) =>
      generate(
        {
          model: context?.model ?? illustrationModel,
          // A try on the admin page compares the models: it must not change speed silently.
          canSlowDown: !context?.model,
          system: buildIllustrationSystemPrompt(context?.style),
          prompt: buildIllustrationPrompt(section, context),
          effort: "medium",
          maxTokens: 40_000,
          json: false,
        },
        timeoutMs.illustration,
        extractSvg,
      ),
  };
}
