import { prisma } from "@fabulo/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRoomState } from "@/lib/local-mode/lobby";
import { castVote, controlRound, saveSubmission } from "@/lib/local-mode/rounds";
import { createGame, playGame, reachDeadline, type Member } from "@/test/local-mode/lobby";
import { retryStory } from "./final-story";
import { getCallCap, waitForStoryJobs } from "./job";
import { offlineProvider } from "./offline";
import { GenerationError, type Generated, type StoryProvider } from "./types";

const fake = vi.hoisted(() => ({
  provider: null as unknown as StoryProvider,
  claude: false,
}));

vi.mock("./provider", () => ({
  getStoryProvider: () => fake.provider,
  isClaudeConfigured: () => fake.claude,
}));

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect/></svg>';

function generated<T>(value: T, attempts = 1): Generated<T> {
  return { value, attempts, inputTokens: 10, outputTokens: 5 };
}

function deferred() {
  let resolve = () => {};
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

/** A stand-in for Claude that records its calls. */
function useFakeClaude(overrides: Partial<StoryProvider> = {}) {
  const calls = { compose: 0, draw: [] as string[] };
  fake.claude = true;
  fake.provider = {
    name: "claude",
    model: "claude-test",
    illustrationModel: "claude-test-drawing",
    composeStory: async (pieces) => {
      calls.compose += 1;
      return generated({
        title: "The composed story",
        artDirection: "Palette: #1b2430",
        sections: pieces.map((piece) => ({
          text: `Smoothed: ${piece.text}`,
          imagePrompt: `A picture of ${piece.text}`,
        })),
      });
    },
    drawIllustration: async (section) => {
      calls.draw.push(section.text);
      return generated(SVG);
    },
    ...overrides,
  };
  return calls;
}

async function finalStory(member: Member) {
  return (await getRoomState(member)).game?.finalStory;
}

/** Reads the state, which starts the job, and waits until the job is over. */
async function generate(member: Member) {
  await getRoomState(member);
  await waitForStoryJobs();
  return finalStory(member);
}

function findStory(roomCode: string) {
  return prisma.story.findFirstOrThrow({
    where: { room: { code: roomCode } },
    include: { sections: { orderBy: { position: "asc" } } },
  });
}

beforeEach(() => {
  fake.provider = offlineProvider;
  fake.claude = false;
});

describe("offline generation", () => {
  it("tells the winning pieces in round order, with their illustrations", async () => {
    const { host, guests } = await playGame(["Once upon a time, a baker.", null, "The end."]);

    expect(await finalStory(host)).toMatchObject({ status: "GENERATING", sections: [] });
    await waitForStoryJobs();

    const story = await finalStory(guests[0]!);
    expect(story).toMatchObject({
      status: "READY",
      title: "Once upon a time",
      provider: "offline",
      canRetry: false,
      sections: [
        { position: 1, roundNumber: 1, text: "Once upon a time, a baker.", author: "Captain" },
        { position: 2, roundNumber: 3, text: "The end.", author: "Captain" },
      ],
    });
    expect(story?.exportUrl).toMatch(/\/story\/export$/);
    for (const section of story?.sections ?? []) {
      expect(section.imageUrl).toMatch(/\/illustrations\/\d\?v=\d+$/);
      expect(section.isFallback).toBe(false);
    }
    expect(JSON.stringify(story)).not.toContain("<svg");
  });

  it("uses the winners only, as stored when the game ended", async () => {
    const { roomCode, host, guests } = await createGame(2, { roundCount: 1 });
    const [nova, leo] = guests as [Member, Member];
    await saveSubmission(host, { roundNumber: 1, text: "Winner", final: true });
    await saveSubmission(nova, { roundNumber: 1, text: "Loser", final: true });
    await saveSubmission(leo, { roundNumber: 1, text: "Other loser", final: true });
    const ids = Object.fromEntries(
      (await getRoomState(host)).game!.round!.submissions.map((entry) => [entry.text, entry.id]),
    );
    await castVote(host, { roundNumber: 1, submissionId: ids["Loser"]! });
    await castVote(nova, { roundNumber: 1, submissionId: ids["Winner"]! });
    await castVote(leo, { roundNumber: 1, submissionId: ids["Winner"]! });
    expect((await getRoomState(host)).game?.round?.phase).toBe("RESULTS");
    await reachDeadline(roomCode);

    const story = await generate(host);

    expect(story?.sections.map((section) => section.text)).toEqual(["Winner"]);
    expect(JSON.parse((await findStory(roomCode)).input)).toEqual([
      { roundNumber: 1, submissionId: ids["Winner"], author: "Captain", text: "Winner" },
    ]);
  });

  it.each([
    ["mystery", null],
    ["mystery", "night-train"],
    [null, null],
  ] as const)(
    "gives the theme %s and the hook %s to the provider",
    async (storyTheme, storyHook) => {
      useFakeClaude();
      const composeStory = vi.spyOn(fake.provider, "composeStory");
      const { host } = await createGame(1, { roundCount: 1, storyTheme, storyHook });
      await saveSubmission(host, { roundNumber: 1, text: "Who did it?", final: true });
      await controlRound(host, { action: "skip", roundNumber: 1, phase: "WRITING" });
      await controlRound(host, { action: "skip", roundNumber: 1, phase: "RESULTS" });

      expect(await generate(host)).toMatchObject({ status: "READY", title: "The composed story" });
      expect(composeStory).toHaveBeenCalledTimes(1);
      expect(composeStory).toHaveBeenCalledWith(expect.any(Array), storyTheme, storyHook);
    },
  );

  it("drops a hook that no longer exists", async () => {
    useFakeClaude();
    const composeStory = vi.spyOn(fake.provider, "composeStory");
    const { roomCode, host } = await createGame(1, { roundCount: 1, storyTheme: "mystery" });
    await prisma.room.update({ where: { code: roomCode }, data: { storyHook: "removed-hook" } });
    expect((await getRoomState(host)).game?.storyHook).toBeNull();
    await saveSubmission(host, { roundNumber: 1, text: "Who did it?", final: true });
    await controlRound(host, { action: "skip", roundNumber: 1, phase: "WRITING" });
    await controlRound(host, { action: "skip", roundNumber: 1, phase: "RESULTS" });

    expect(await generate(host)).toMatchObject({ status: "READY" });
    expect(composeStory).toHaveBeenCalledWith(expect.any(Array), "mystery", null);
  });

  it("generates nothing without any winning piece", async () => {
    const calls = useFakeClaude();
    const { host } = await playGame([null, null]);

    expect(await generate(host)).toEqual({
      status: "EMPTY",
      title: null,
      provider: null,
      sections: [],
      exportUrl: null,
      canRetry: false,
    });
    expect(calls.compose).toBe(0);
  });
});

describe("the job", () => {
  it("runs once under concurrent polls, without holding a transaction during calls", async () => {
    const gate = deferred();
    const calls = useFakeClaude();
    const composeStory = fake.provider.composeStory;
    fake.provider.composeStory = async (pieces) => {
      // With a transaction open, this query would wait forever: SQLite has one connection.
      await prisma.room.count();
      await gate.promise;
      return composeStory(pieces);
    };
    const { host, guests } = await playGame(["One", "Two"]);

    await Promise.all([host, guests[0]!, host, guests[0]!, host].map(getRoomState));
    expect((await finalStory(host))?.status).toBe("GENERATING");
    gate.resolve();
    await waitForStoryJobs();

    expect(calls.compose).toBe(1);
    expect(calls.draw).toEqual(["Smoothed: One", "Smoothed: Two"]);
    expect(await finalStory(host)).toMatchObject({
      status: "READY",
      title: "The composed story",
      provider: "claude",
      sections: [
        { text: "Smoothed: One", imageAlt: "A picture of One", isFallback: false },
        { text: "Smoothed: Two", isFallback: false },
      ],
    });
    expect(await findStory(host.roomCode)).toMatchObject({
      attempts: 1,
      callCount: 3,
      inputTokens: 30,
      outputTokens: 15,
      model: "claude-test",
    });
  });

  it("draws the first illustration alone, then the others after it and the sheet", async () => {
    useFakeClaude();
    const gate = deferred();
    const contexts: Array<[string, unknown]> = [];
    fake.provider.drawIllustration = async (section, context) => {
      contexts.push([section.text, context]);
      if (contexts.length === 1) await gate.promise;
      return generated(SVG.replace("<rect/>", `<rect id="d${contexts.length}"/>`));
    };
    const { host } = await playGame(["One", "Two", "Three"]);

    await getRoomState(host);
    await vi.waitFor(() => expect(contexts).toHaveLength(1));
    gate.resolve();
    await waitForStoryJobs();

    const reference = SVG.replace("<rect/>", '<rect id="d1"/>');
    expect(contexts).toEqual([
      ["Smoothed: One", { artDirection: "Palette: #1b2430", reference: null }],
      ["Smoothed: Two", { artDirection: "Palette: #1b2430", reference }],
      ["Smoothed: Three", { artDirection: "Palette: #1b2430", reference }],
    ]);
  });

  it("never takes an offline landscape as the reference, and reuses a drawing on retry", async () => {
    let fail = true;
    useFakeClaude();
    const references: Array<string | null | undefined> = [];
    fake.provider.drawIllustration = async (section, context) => {
      references.push(context?.reference);
      if (fail && section.text.endsWith("One")) throw new GenerationError("REFUSED", 1);
      return generated(SVG);
    };
    const { host } = await playGame(["One", "Two"]);

    await generate(host);
    expect(references).toEqual([null, null]);

    fail = false;
    await retryStory(host);
    await generate(host);
    expect(references).toEqual([null, null, SVG]);
  });

  it("resumes the missing parts only once the lease of a dead run expires", async () => {
    const { roomCode, host } = await playGame(["One", "Two", "Three"]);
    await generate(host);
    const story = await findStory(roomCode);
    // A run that died after the text and the first illustration.
    await prisma.storySection.updateMany({
      where: { storyId: story.id, position: { gt: 1 } },
      data: { svg: null, imageProvider: null },
    });
    await prisma.story.update({
      where: { id: story.id },
      data: { status: "RUNNING", leaseUntil: new Date(Date.now() + 30_000) },
    });
    const calls = useFakeClaude();

    expect((await generate(host))?.status).toBe("GENERATING");
    expect(calls.draw).toEqual([]);

    await prisma.story.update({
      where: { id: story.id },
      data: { leaseUntil: new Date(Date.now() - 1) },
    });
    const resumed = await generate(host);

    expect(calls).toEqual({ compose: 0, draw: ["Two", "Three"] });
    expect(resumed?.status).toBe("READY");
    expect(resumed?.sections.every((section) => section.imageUrl)).toBe(true);
    expect((await findStory(roomCode)).attempts).toBe(2);
  });

  it("runs two stories at a time at most", async () => {
    const gate = deferred();
    const calls = useFakeClaude();
    const composeStory = fake.provider.composeStory;
    fake.provider.composeStory = async (pieces) => {
      await gate.promise;
      return composeStory(pieces);
    };
    const games = [await playGame(["A"]), await playGame(["B"]), await playGame(["C"])];

    await Promise.all(games.map(({ host }) => getRoomState(host)));
    gate.resolve();
    await waitForStoryJobs();
    expect(calls.compose).toBe(2);

    const states = await Promise.all(games.map(({ host }) => generate(host)));
    expect(calls.compose).toBe(3);
    expect(states.map((state) => state?.status)).toEqual(["READY", "READY", "READY"]);
  });
});

describe("fallbacks", () => {
  it("draws a refused illustration offline, and the host can retry it", async () => {
    let refuse = true;
    const calls = useFakeClaude({
      drawIllustration: async (section) => {
        calls.draw.push(section.text);
        if (refuse && section.text.endsWith("Two")) throw new GenerationError("REFUSED", 1);
        return generated(SVG);
      },
    });
    const { roomCode, host, guests } = await playGame(["One", "Two"]);

    const story = await generate(host);

    expect(story?.sections.map((section) => section.isFallback)).toEqual([false, true]);
    expect(story?.canRetry).toBe(true);
    expect((await finalStory(guests[0]!))?.canRetry).toBe(false);
    const sections = (await findStory(roomCode)).sections;
    expect(sections[1]).toMatchObject({
      imageProvider: "offline",
      imageErrorCode: "REFUSED",
      imageAttempts: 1,
    });
    expect(sections[1]?.svg).toContain("<svg");

    await expect(retryStory(guests[0]!)).rejects.toMatchObject({ code: "FORBIDDEN_ROLE" });
    refuse = false;
    await retryStory(host);
    expect((await finalStory(host))?.status).toBe("GENERATING");
    await waitForStoryJobs();

    expect(calls.compose).toBe(1);
    expect(calls.draw.filter((text) => text.endsWith("Two"))).toHaveLength(2);
    expect(await finalStory(host)).toMatchObject({
      status: "READY",
      canRetry: false,
      sections: [{ isFallback: false }, { isFallback: false }],
    });
    await expect(retryStory(host)).rejects.toMatchObject({ code: "RETRY_UNAVAILABLE" });
  });

  it("tells the pieces verbatim when the text cannot be composed, and retries it all", async () => {
    let fail = true;
    const calls = useFakeClaude();
    const composeStory = fake.provider.composeStory;
    fake.provider.composeStory = async (pieces) => {
      if (fail) throw new GenerationError("INVALID_OUTPUT", 3, 30, 15);
      return composeStory(pieces);
    };
    const { roomCode, host } = await playGame(["One", "Two"]);

    const story = await generate(host);

    expect(story).toMatchObject({
      status: "READY",
      title: "One",
      provider: "offline",
      canRetry: true,
      sections: [
        { text: "One", isFallback: true },
        { text: "Two", isFallback: true },
      ],
    });
    expect(await findStory(roomCode)).toMatchObject({
      errorCode: "INVALID_OUTPUT",
      callCount: 5,
      inputTokens: 50,
    });

    fail = false;
    await retryStory(host);
    expect(await generate(host)).toMatchObject({
      title: "The composed story",
      sections: [{ text: "Smoothed: One", isFallback: false }, { text: "Smoothed: Two" }],
    });
    expect(calls.draw).toEqual(["One", "Two", "Smoothed: One", "Smoothed: Two"]);
  });

  it("makes the parts offline once the calls of the game are used up", async () => {
    const calls = useFakeClaude();
    const { roomCode, host } = await playGame(["One", "Two"]);
    await prisma.story.updateMany({
      where: { room: { code: roomCode } },
      data: { callCount: getCallCap(2) - 2 },
    });

    const story = await generate(host);

    expect(calls).toEqual({ compose: 0, draw: [] });
    expect(story).toMatchObject({ status: "READY", provider: "offline", canRetry: false });
    expect((await findStory(roomCode)).errorCode).toBe("CALL_CAP");
  });

  it("cannot retry without Claude", async () => {
    const { roomCode, host } = await playGame(["One"]);
    await generate(host);
    await prisma.story.updateMany({
      where: { room: { code: roomCode } },
      data: { errorCode: "REFUSED" },
    });

    await expect(retryStory(host)).rejects.toMatchObject({ code: "RETRY_UNAVAILABLE" });
  });
});
