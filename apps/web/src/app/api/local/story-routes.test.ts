import { prisma } from "@fabulo/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalRoomState } from "@/lib/local-mode/lobby";
import { getRoomState } from "@/lib/local-mode/lobby";
import { waitForStoryJobs } from "@/lib/story/job";
import { offlineProvider } from "@/lib/story/offline";
import { expectError, testAuthGuards } from "@/test/local-mode/auth-matrix";
import { createReadyLobby, playGame, playRounds, type Lobby } from "@/test/local-mode/lobby";
import { signIn } from "@/test/local-mode/next-headers";
import { GET as illustrationRoute } from "./rooms/[code]/illustrations/[position]/route";
import { GET as exportRoute } from "./rooms/[code]/story/export/route";
import { POST as retryRoute } from "./rooms/[code]/story/retry/route";

vi.mock("next/headers", () => import("@/test/local-mode/next-headers"));

const fake = vi.hoisted(() => ({ claude: false }));

vi.mock("@/lib/story/provider", () => ({
  // The offline provider stands in for Claude: no call ever leaves the tests.
  getStoryProvider: () => offlineProvider,
  isClaudeConfigured: () => fake.claude,
}));

function request(method = "GET", query = ""): Request {
  return new Request(`http://localhost/api/local${query}`, { method });
}

const getIllustration = (code: string, position = "1", query = "") =>
  illustrationRoute(request("GET", query), { params: Promise.resolve({ code, position }) });
const getExport = (code: string) => exportRoute(request(), { params: Promise.resolve({ code }) });
const postRetry = (code: string) =>
  retryRoute(request("POST"), { params: Promise.resolve({ code }) });

/** Plays the game of the lobby to the end and generates its story. */
async function generated({ host }: Lobby): Promise<void> {
  await playRounds(host, ["A <b>bold</b> start"]);
  await getRoomState(host);
  await waitForStoryJobs();
}

beforeEach(() => {
  fake.claude = false;
});

describe("GET /rooms/:code/illustrations/:position", () => {
  testAuthGuards((code) => getIllustration(code), {
    hostOnly: false,
    status: 200,
    prepare: generated,
  });

  it("serves the drawing as an image that cannot run anything", async () => {
    const { host } = await playGame(["Once"]);
    await getRoomState(host);
    await waitForStoryJobs();
    signIn(host.token);

    const response = await getIllustration(host.roomCode);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toMatch(/^private/);
    const svg = await response.text();
    expect(svg).toMatch(/^<svg /);
    expect(svg).not.toContain("animation:none");

    const still = await getIllustration(host.roomCode, "1", "?v=1&still=1");
    expect(await still.text()).toContain("animation:none");
  });

  it.each(["0", "2", "x", "1.5"])("answers 404 for the position %j", async (position) => {
    const { host } = await playGame(["Once"]);
    await getRoomState(host);
    await waitForStoryJobs();
    signIn(host.token);

    await expectError(
      await getIllustration(host.roomCode, position),
      404,
      "ILLUSTRATION_NOT_FOUND",
    );
  });
});

describe("GET /rooms/:code/story/export", () => {
  testAuthGuards(getExport, { hostOnly: false, status: 200, prepare: generated });

  it("downloads the story as one escaped HTML file", async () => {
    const { host, guests } = await playGame(["A <b>bold</b> start", "The end"]);
    await getRoomState(host);
    await waitForStoryJobs();
    signIn(guests[0]!.token);

    const response = await getExport(host.roomCode);
    const html = await response.text();

    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="fabulo-histoire-${host.roomCode}.html"`,
    );
    expect(html).toContain("A &lt;b&gt;bold&lt;/b&gt; start");
    expect(html).toContain("The end");
    expect(html.match(/<img src="data:image\/svg\+xml;base64,/g)).toHaveLength(2);
  });

  it("is refused before the story is written", async () => {
    const { host } = await playGame([null]);
    signIn(host.token);

    await expectError(await getExport(host.roomCode), 409, "STORY_NOT_READY");
  });
});

describe("POST /rooms/:code/story/retry", () => {
  async function withFallback(lobby: Lobby): Promise<void> {
    await generated(lobby);
    await prisma.storySection.updateMany({
      where: { story: { room: { code: lobby.roomCode } } },
      data: { imageErrorCode: "REFUSED" },
    });
    fake.claude = true;
  }

  testAuthGuards(postRetry, { hostOnly: true, status: 200, prepare: withFallback });

  it("answers the state with the story generating again", async () => {
    const lobby = await createReadyLobby();
    await withFallback(lobby);
    const { host } = lobby;
    signIn(host.token);

    const response = await postRetry(host.roomCode);
    const state = (await response.json()) as LocalRoomState;

    expect(state.game?.finalStory?.status).toBe("GENERATING");
    await waitForStoryJobs();
  });

  it("is refused when nothing failed", async () => {
    fake.claude = true;
    const { host } = await playGame(["Once"]);
    await getRoomState(host);
    await waitForStoryJobs();
    signIn(host.token);

    await expectError(await postRetry(host.roomCode), 409, "RETRY_UNAVAILABLE");
  });
});
