import { describe, expect, it, vi } from "vitest";
import { createClaudeProvider, MAX_ATTEMPTS, parseStory } from "./claude";
import { ILLUSTRATION_STYLE, STORY_SYSTEM_PROMPT } from "./prompts";
import type { StoryPiece } from "./types";

const pieces: StoryPiece[] = [
  { roundNumber: 1, submissionId: "a", author: "Ada", text: "A baker never slept." },
  { roundNumber: 2, submissionId: "b", author: "Nova", text: "A dragon knocked." },
];

const story = {
  title: "The night bakery",
  artDirection: "Palette: #1b2430 for the shadows. The baker: tall, flour on the apron.",
  sections: [
    { text: "A baker never slept.", imagePrompt: "A baker at night" },
    { text: "One night, a dragon knocked.", imagePrompt: "A dragon at a door" },
  ],
};

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect/></svg>';

type Reply = Response | ((init: RequestInit) => Promise<Response>);

function message(text: string, stopReason = "end_turn"): Response {
  return Response.json({
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    content: [{ type: "text", text }],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 50 },
  });
}

function apiError(status: number, headers: Record<string, string> = {}): Response {
  return Response.json(
    { type: "error", error: { type: "api_error", message: "Something failed" } },
    { status, headers },
  );
}

/** Answers the requests in order, and records them. */
function setup(...replies: Reply[]) {
  const requests: Array<Record<string, unknown>> = [];
  const sleep = vi.fn(async () => {});
  const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
    requests.push(JSON.parse(String(init?.body)));
    const reply = replies.shift();
    if (!reply) throw new Error("No reply left");
    return typeof reply === "function" ? reply(init ?? {}) : reply;
  });
  const provider = createClaudeProvider({
    apiKey: "test-key",
    fetch: fetch as unknown as typeof globalThis.fetch,
    sleep,
    timeoutMs: { story: 20, illustration: 20 },
  });
  return { provider, requests, sleep, fetch };
}

/** Never answers: the request ends when its timeout aborts it. */
const hang = (init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

describe("composeStory", () => {
  it("returns the composed story with its diagnostics", async () => {
    const { provider, requests } = setup(message(JSON.stringify(story)));

    expect(await provider.composeStory(pieces)).toEqual({
      value: story,
      attempts: 1,
      inputTokens: 100,
      outputTokens: 50,
    });
    expect(requests[0]).toMatchObject({
      model: "claude-opus-5-5",
      system: STORY_SYSTEM_PROMPT,
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema" } },
    });
    expect(JSON.stringify(requests[0])).not.toContain("Nova");
    expect(JSON.stringify(requests[0]!["messages"])).not.toContain("<theme>");
  });

  it("sends the theme", async () => {
    const { provider, requests } = setup(message(JSON.stringify(story)));

    await provider.composeStory(pieces, "horror");

    expect(JSON.stringify(requests[0]!["messages"])).toContain("<theme>Histoire de peur</theme>");
  });

  it("does not retry a refusal", async () => {
    const { provider, fetch } = setup(message("", "refusal"));

    await expect(provider.composeStory(pieces)).rejects.toMatchObject({
      code: "REFUSED",
      attempts: 1,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("retries an invalid output, then succeeds", async () => {
    const wrongCount = JSON.stringify({ ...story, sections: story.sections.slice(0, 1) });
    const { provider, sleep } = setup(
      message("not json"),
      message(wrongCount),
      message(JSON.stringify(story)),
    );

    expect(await provider.composeStory(pieces)).toMatchObject({
      value: story,
      attempts: 3,
      inputTokens: 300,
    });
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("retries rate limits and server errors, honouring retry-after", async () => {
    const { provider, sleep } = setup(
      apiError(429, { "retry-after": "4" }),
      apiError(529),
      message(JSON.stringify(story)),
    );

    expect((await provider.composeStory(pieces)).attempts).toBe(3);
    expect(sleep.mock.calls).toEqual([[4_000], [2_000]]);
  });

  it("gives up after the last attempt with the last error", async () => {
    const { provider, fetch } = setup(apiError(500), apiError(503), apiError(500));

    await expect(provider.composeStory(pieces)).rejects.toMatchObject({
      code: "PROVIDER_ERROR",
      attempts: MAX_ATTEMPTS,
    });
    expect(fetch).toHaveBeenCalledTimes(MAX_ATTEMPTS);
  });

  it("stops at once on an authentication error", async () => {
    const { provider } = setup(apiError(401));

    await expect(provider.composeStory(pieces)).rejects.toMatchObject({
      code: "AUTH_ERROR",
      attempts: 1,
    });
  });

  it("retries a timeout", async () => {
    const { provider } = setup(hang, message(JSON.stringify(story)));

    expect((await provider.composeStory(pieces)).attempts).toBe(2);
  });

  it("reports exhausted timeouts", async () => {
    const { provider } = setup(hang, hang, hang);

    await expect(provider.composeStory(pieces)).rejects.toMatchObject({ code: "TIMEOUT" });
  });
});

describe("drawIllustration", () => {
  const section = { text: "A dragon knocked.", imagePrompt: "A dragon at a door" };

  it("returns the drawing", async () => {
    const { provider, requests } = setup(message(`\`\`\`svg\n${SVG}\n\`\`\``));

    expect((await provider.drawIllustration(section)).value).toBe(SVG);
    expect(requests[0]).not.toHaveProperty("output_config.format");
  });

  it("draws after the sheet and the first drawing of the story, in the usual style", async () => {
    const { provider, requests } = setup(message(SVG), message(SVG));

    await provider.drawIllustration(section, { artDirection: "Palette: #1b2430", reference: SVG });
    await provider.drawIllustration(section, { style: "Pencil sketch" });

    const [first, second] = requests as [Record<string, unknown>, Record<string, unknown>];
    expect(first["system"]).toContain(ILLUSTRATION_STYLE);
    expect(JSON.stringify(first["messages"])).toContain("Palette: #1b2430");
    expect(JSON.stringify(first["messages"])).toContain("<reference><svg");
    expect(second["system"]).toContain("Pencil sketch");
    expect(second["system"]).not.toContain(ILLUSTRATION_STYLE);
    expect(JSON.stringify(second["messages"])).not.toContain("<reference>");
  });

  it("retries an unsafe drawing, then gives up", async () => {
    const unsafe = SVG.replace("<rect/>", "<script>alert(1)</script>");
    const { provider } = setup(message(unsafe), message(unsafe), message(unsafe));

    await expect(provider.drawIllustration(section)).rejects.toMatchObject({
      code: "INVALID_OUTPUT",
      attempts: 3,
      outputTokens: 150,
    });
  });

  it("treats a truncated answer as invalid", async () => {
    const { provider } = setup(message(SVG, "max_tokens"), message(SVG));

    expect((await provider.drawIllustration(section)).attempts).toBe(2);
  });
});

describe("parseStory", () => {
  it.each([
    ["", 2],
    ["[]", 2],
    [JSON.stringify({ ...story, title: "" }), 2],
    [JSON.stringify({ ...story, title: "x".repeat(121) }), 2],
    [JSON.stringify({ ...story, artDirection: "" }), 2],
    [JSON.stringify({ ...story, sections: [{ text: "a" }, { text: "b" }] }), 2],
    [JSON.stringify(story), 3],
  ])("rejects %j for %i pieces", (text, count) => {
    expect(parseStory(text, count)).toBeNull();
  });
});
