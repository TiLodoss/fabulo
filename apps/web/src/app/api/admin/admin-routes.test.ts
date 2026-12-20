import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { offlineProvider } from "@/lib/story/offline";
import { GenerationError, type StoryProvider } from "@/lib/story/types";
import { expectError } from "@/test/local-mode/auth-matrix";
import { POST as drawRoute } from "./illustrations/draw/route";
import { GET as configRoute } from "./illustrations/route";
import { POST as storyRoute } from "./illustrations/story/route";

const fake = vi.hoisted(() => ({ provider: null as unknown as StoryProvider }));

// No call ever leaves the tests.
vi.mock("@/lib/story/provider", () => ({ getStoryProvider: () => fake.provider }));

const PASSWORD = "mot de passe très secret";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect/></svg>';

const bearer = (password: string) => `Bearer ${Buffer.from(password).toString("base64")}`;

function request(body?: unknown, authorization: string | null = bearer(PASSWORD)): Request {
  return new Request("http://localhost/api/admin/illustrations", {
    method: body === undefined ? "GET" : "POST",
    headers: authorization === null ? {} : { authorization },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("FABULO_ADMIN_PASSWORD", PASSWORD);
  fake.provider = { ...offlineProvider };
});

afterEach(() => vi.unstubAllEnvs());

describe.each([
  ["GET /illustrations", configRoute, undefined],
  ["POST /illustrations/story", storyRoute, { passages: ["Once"] }],
  ["POST /illustrations/draw", drawRoute, { imagePrompt: "A cat" }],
])("%s", (_name, route, body) => {
  it("answers with the password", async () => {
    expect((await route(request(body))).status).toBe(200);
  });

  it.each([
    ["no header", null],
    ["another password", bearer("other")],
    ["an empty password", "Bearer "],
    ["another scheme", `Basic ${Buffer.from(PASSWORD).toString("base64")}`],
  ])("refuses %s", async (_case, authorization) => {
    await expectError(await route(request(body, authorization)), 401, "INVALID_PASSWORD");
  });

  it("does not exist without a configured password", async () => {
    vi.stubEnv("FABULO_ADMIN_PASSWORD", "");

    await expectError(await route(request(body, bearer(""))), 404, "NOT_FOUND");
  });
});

describe("POST /illustrations/story", () => {
  it("composes the passages like the winning pieces of a game", async () => {
    const composeStory = vi.spyOn(fake.provider, "composeStory");

    const response = await storyRoute(
      request({ passages: [" Once. ", "The end."], theme: "horror" }),
    );

    expect(composeStory.mock.calls[0]![0].map((piece) => piece.text)).toEqual([
      "Once.",
      "The end.",
    ]);
    expect(composeStory.mock.calls[0]![1]).toBe("horror");
    expect(await response.json()).toMatchObject({
      title: "Once",
      artDirection: null,
      sections: [{ text: "Once." }, { text: "The end." }],
      durationMs: expect.any(Number),
    });
  });

  it.each([
    {},
    { passages: [] },
    { passages: [" "] },
    { passages: [1] },
    { passages: ["x".repeat(2_001)] },
    { passages: Array(11).fill("Once") },
    { passages: ["Once"], theme: "western" },
  ])("refuses %j", async (body) => {
    await expectError(await storyRoute(request(body)), 400, "INVALID_BODY");
  });
});

describe("POST /illustrations/draw", () => {
  it("draws with the sheet, the reference and the style given", async () => {
    const drawIllustration = vi.fn(async () => ({
      value: SVG,
      attempts: 2,
      inputTokens: 10,
      outputTokens: 5,
    }));
    fake.provider.drawIllustration = drawIllustration;

    const response = await drawRoute(
      request({
        imagePrompt: "A cat",
        text: "It purred.",
        artDirection: "Palette",
        reference: SVG,
        style: "Ink",
        model: "opus-fast",
      }),
    );

    expect(drawIllustration).toHaveBeenCalledWith(
      { imagePrompt: "A cat", text: "It purred." },
      {
        artDirection: "Palette",
        reference: SVG,
        style: "Ink",
        model: { id: "claude-opus-5-5", fast: true },
      },
    );
    const drawing = await response.json();
    expect(drawing).toMatchObject({ svg: SVG, attempts: 2, inputTokens: 10, outputTokens: 5 });
    expect(drawing.image).toContain("gouache-grain");
  });

  it("uses the usual style and no sheet by default", async () => {
    const drawIllustration = vi.spyOn(fake.provider, "drawIllustration");

    await drawRoute(request({ imagePrompt: "A cat", style: " " }));

    expect(drawIllustration).toHaveBeenCalledWith(
      { imagePrompt: "A cat", text: "" },
      { artDirection: null, reference: null, style: undefined, model: undefined },
    );
  });

  it.each([
    {},
    { imagePrompt: "" },
    { imagePrompt: 1 },
    { imagePrompt: "x".repeat(2_001) },
    { imagePrompt: "A cat", style: "x".repeat(10_001) },
    { imagePrompt: "A cat", model: "claude-opus-5-5" },
    { imagePrompt: "A cat", reference: "<p>hi</p>" },
    { imagePrompt: "A cat", reference: SVG.replace("<rect/>", "<script>1</script>") },
  ])("refuses %j", async (body) => {
    await expectError(await drawRoute(request(body)), 400, "INVALID_BODY");
  });

  it("tells why a drawing failed instead of drawing it offline", async () => {
    fake.provider.drawIllustration = async () => {
      throw new GenerationError("AUTH_ERROR", 1);
    };

    await expectError(await drawRoute(request({ imagePrompt: "A cat" })), 502, "AUTH_ERROR");
  });
});
