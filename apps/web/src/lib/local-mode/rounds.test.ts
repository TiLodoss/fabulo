import { prisma } from "@fabulo/db";
import { describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/logger";
import { createGame, createReadyLobby, reachDeadline, type Member } from "@/test/local-mode/lobby";
import { closeRoom, getRoomState, leaveRoom, startGame } from "./lobby";
import { castVote, controlRound, saveSubmission, type RoundState } from "./rounds";
import { claimLocalUsername, resolveLocalSession } from "./service";

async function getRound(member: Member): Promise<RoundState> {
  const round = (await getRoomState(member)).game?.round;
  if (!round) {
    throw new Error("No current round");
  }
  return round;
}

function submit(member: Member, text: string, roundNumber = 1): Promise<void> {
  return saveSubmission(member, { roundNumber, text, final: true });
}

function draft(member: Member, text: string, roundNumber = 1): Promise<void> {
  return saveSubmission(member, { roundNumber, text, final: false });
}

async function findText(member: Member, text: string): Promise<string> {
  const entry = (await getRound(member)).submissions.find((candidate) => candidate.text === text);
  return entry?.id ?? "";
}

async function vote(member: Member, text: string, roundNumber = 1): Promise<void> {
  await castVote(member, { roundNumber, submissionId: await findText(member, text) });
}

/** A game of four players in its voting phase; the last guest has not written anything. */
async function createVote() {
  const game = await createGame(3);
  const [nova, leo, mia] = game.guests as [Member, Member, Member];
  await submit(game.host, "By Captain");
  await submit(nova, "By Nova");
  await submit(leo, "By Leo");
  await reachDeadline(game.roomCode);
  expect((await getRound(game.host)).phase).toBe("VOTING");
  return { ...game, nova, leo, mia };
}

describe("game settings", () => {
  it("uses the defaults, or what the host chose", async () => {
    const defaults = await createGame(1);
    const state = await getRoomState(defaults.host);
    expect(state.status).toBe("IN_PROGRESS");
    expect(state.game).toMatchObject({ roundCount: 3, story: [] });
    expect(state.game?.round).toMatchObject({ number: 1, phase: "WRITING", isPaused: false });
    expect(state.game?.round?.remainingMs).toBeGreaterThan(115_000);
    expect(state.game?.round?.remainingMs).toBeLessThanOrEqual(120_000);

    const custom = await createGame(1, { roundCount: 1, writingSeconds: 30, votingSeconds: 15 });
    expect((await getRoomState(custom.host)).game?.roundCount).toBe(1);
    expect((await getRound(custom.host)).remainingMs).toBeLessThanOrEqual(30_000);

    await submit(custom.host, "A");
    await submit(custom.guests[0]!, "B");
    expect((await getRound(custom.host)).remainingMs).toBeLessThanOrEqual(15_000);
  });

  it("creates no round when the start is refused", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    await leaveRoom(guest);

    await expect(startGame(host, { roundCount: 5 })).rejects.toMatchObject({
      code: "NOT_ENOUGH_PLAYERS",
    });

    expect(await prisma.round.count({ where: { room: { code: roomCode } } })).toBe(0);
    expect(await prisma.room.findUnique({ where: { code: roomCode } })).toMatchObject({
      roundCount: 3,
    });
  });
});

describe("writing", () => {
  it("saves drafts until the final text", async () => {
    const { host, guests } = await createGame(1);

    await draft(host, "Once");
    await draft(host, " Once upon a time ");
    expect(await getRound(host)).toMatchObject({
      mySubmission: { text: "Once upon a time", isFinal: false },
      submittedCount: 0,
      expectedSubmissions: 2,
    });

    await submit(host, "The end");
    await submit(host, "The end");
    await draft(host, "The end");
    for (const save of [submit, draft]) {
      await expect(save(host, "Changed")).rejects.toMatchObject({
        code: "ALREADY_SUBMITTED",
        status: 409,
      });
    }

    expect(await getRound(guests[0]!)).toMatchObject({ mySubmission: null, submittedCount: 1 });
    expect(await getRound(host)).toMatchObject({
      phase: "WRITING",
      mySubmission: { text: "The end", isFinal: true },
    });
  });

  it("validates the text", async () => {
    const { host } = await createGame(1);

    await draft(host, "");
    await draft(host, "x".repeat(500));
    await expect(submit(host, "  ")).rejects.toMatchObject({ code: "INVALID_TEXT", status: 400 });
    await expect(draft(host, "x".repeat(501))).rejects.toMatchObject({ code: "INVALID_TEXT" });
  });

  it("accepts writes during the grace period only", async () => {
    const { roomCode, host } = await createGame(1);

    await reachDeadline(roomCode, 1);
    await draft(host, "Just in time");
    expect(await getRound(host)).toMatchObject({ phase: "WRITING", remainingMs: 0 });

    await reachDeadline(roomCode, 3);
    await expect(draft(host, "Too late")).rejects.toMatchObject({ code: "WRONG_PHASE" });
    expect((await getRound(host)).mySubmission?.text).toBe("Just in time");
  });

  it("locks drafts and drops blank ones at the deadline", async () => {
    const { roomCode, host, guests } = await createGame(2);
    await submit(host, "Final");
    await draft(guests[0]!, "Draft");
    await draft(guests[1]!, " ");
    await reachDeadline(roomCode);

    const round = await getRound(guests[0]!);

    expect(round).toMatchObject({
      phase: "VOTING",
      mySubmission: { text: "Draft", isFinal: true },
      submissions: [{ text: "Draft" }, { text: "Final" }],
    });
    expect((await getRound(guests[1]!)).mySubmission).toBeNull();
  });

  it("goes straight to the results without a choice", async () => {
    const empty = await createGame(1);
    await reachDeadline(empty.roomCode);
    expect(await getRound(empty.host)).toMatchObject({ phase: "RESULTS", submissions: [] });
    expect((await getRoomState(empty.host)).game?.story).toEqual([]);

    const single = await createGame(1);
    await draft(single.host, "Alone");
    await reachDeadline(single.roomCode);
    expect(await getRound(single.host)).toMatchObject({
      phase: "RESULTS",
      submissions: [{ text: "Alone", author: "Captain", voteCount: 0, isWinner: true }],
    });
  });

  it("does not wait for a player who left", async () => {
    const { host, guests } = await createGame(2);
    await submit(host, "A");
    await submit(guests[0]!, "B");
    expect((await getRound(host)).phase).toBe("WRITING");

    await leaveRoom(guests[1]!);

    expect(await getRound(host)).toMatchObject({ phase: "VOTING", expectedVotes: 2 });
    expect((await getRoomState(host)).players[2]).toMatchObject({ isOnline: false });
  });

  it("never applies a late text to the next round", async () => {
    const { roomCode, host } = await createGame(1);
    await reachDeadline(roomCode);
    await getRoomState(host);
    await reachDeadline(roomCode);
    expect(await getRound(host)).toMatchObject({ number: 2, phase: "WRITING" });

    await expect(draft(host, "From round 1", 1)).rejects.toMatchObject({
      code: "WRONG_PHASE",
      status: 409,
    });

    expect((await getRound(host)).mySubmission).toBeNull();
  });
});

describe("secrecy", () => {
  it("hides texts while writing and authors until the results", async () => {
    const { roomCode, host, guests } = await createGame(2);
    await submit(guests[0]!, "Zebra");
    await draft(guests[1]!, "Apple");

    const writing = JSON.stringify(await getRoomState(host));
    expect(writing).not.toContain("Zebra");
    expect(writing).not.toContain("Apple");

    await reachDeadline(roomCode);
    const voting = (await getRoomState(guests[1]!)).game;
    expect(voting?.round?.submissions).toEqual([
      { id: expect.any(String), text: "Apple", isMine: true, ...HIDDEN },
      { id: expect.any(String), text: "Zebra", isMine: false, ...HIDDEN },
    ]);
    const playerIds = [host, ...guests].map((member) => member.actorPlayerId);
    for (const secret of [...playerIds, "Captain", "Nova", "Guest"]) {
      expect(JSON.stringify(voting)).not.toContain(secret);
    }
  });
});

const HIDDEN = { author: null, voteCount: null, isWinner: false };

describe("voting", () => {
  it("accepts one vote per player, for someone else", async () => {
    const { host, nova, mia } = await createVote();
    expect(await getRound(mia)).toMatchObject({ canVote: true, votedCount: 0, expectedVotes: 4 });

    await vote(mia, "By Nova");
    await vote(mia, "By Nova");

    await expect(vote(mia, "By Leo")).rejects.toMatchObject({ code: "ALREADY_VOTED", status: 409 });
    await expect(vote(host, "By Captain")).rejects.toMatchObject({
      code: "SELF_VOTE",
      status: 409,
    });
    await expect(castVote(nova, { roundNumber: 1, submissionId: "?" })).rejects.toMatchObject({
      code: "SUBMISSION_NOT_FOUND",
      status: 404,
    });
    expect(await getRound(mia)).toMatchObject({
      canVote: false,
      votedCount: 1,
      myVote: await findText(mia, "By Nova"),
    });
    expect(await getRound(nova)).toMatchObject({ canVote: true, myVote: null });
  });

  it("refuses a text of another round, and votes outside the vote", async () => {
    const other = await createVote();
    const { host } = await createVote();
    const submissionId = await findText(other.host, "By Nova");

    await expect(castVote(host, { roundNumber: 1, submissionId })).rejects.toMatchObject({
      code: "SUBMISSION_NOT_FOUND",
    });
    await expect(castVote(host, { roundNumber: 2, submissionId })).rejects.toMatchObject({
      code: "WRONG_PHASE",
    });
    await expect(submit(host, "Late")).rejects.toMatchObject({ code: "WRONG_PHASE" });

    const writing = await createGame(1);
    await expect(castVote(writing.host, { roundNumber: 1, submissionId })).rejects.toMatchObject({
      code: "WRONG_PHASE",
    });
  });

  it("reveals the winner when the last voter has voted", async () => {
    const { host, nova, leo, mia } = await createVote();
    await vote(host, "By Leo");
    await vote(nova, "By Leo");
    await vote(leo, "By Nova");
    expect((await getRound(host)).phase).toBe("VOTING");

    await vote(mia, "By Nova");

    const { game } = await getRoomState(host);
    expect(game?.round).toMatchObject({
      phase: "RESULTS",
      // Nova and Leo are tied: Nova submitted first.
      submissions: [
        { text: "By Nova", author: "Nova", voteCount: 2, isWinner: true },
        { text: "By Leo", author: "Guest 2", voteCount: 2, isWinner: false },
        { text: "By Captain", author: "Captain", voteCount: 0, isWinner: false, isMine: true },
      ],
    });
    expect(game?.story).toEqual([{ roundNumber: 1, text: "By Nova", author: "Nova" }]);
  });

  it("does not wait for a voter who left", async () => {
    const { host, nova, leo, mia } = await createVote();
    await vote(host, "By Leo");
    await vote(nova, "By Leo");
    await vote(leo, "By Nova");

    await leaveRoom(mia);

    expect((await getRound(host)).phase).toBe("RESULTS");
  });
});

describe("concurrency", () => {
  it("ends a phase once for many simultaneous polls", async () => {
    const { roomCode, host, guests } = await createGame(3);
    const members = [host, ...guests];
    const pollTogether = async () => {
      await reachDeadline(roomCode);
      const states = await Promise.all(
        [...members, ...members, ...members].map((member) => getRound(member)),
      );
      return new Set(states.map((round) => `${round.number} ${round.phase}`));
    };
    await draft(host, "A");
    await draft(guests[0]!, "B");

    expect(await pollTogether()).toEqual(new Set(["1 VOTING"]));
    expect(await pollTogether()).toEqual(new Set(["1 RESULTS"]));
    expect(await pollTogether()).toEqual(new Set(["2 WRITING"]));
    expect(await prisma.round.count({ where: { room: { code: roomCode } } })).toBe(2);
  });

  it("handles simultaneous last submissions and last votes", async () => {
    const { host, guests } = await createGame(3);
    const members = [host, ...guests];

    await Promise.all(
      members.map(async (member, index) => {
        await submit(member, `Text ${index}`);
        await getRoomState(member);
      }),
    );
    expect(await getRound(host)).toMatchObject({ phase: "VOTING", expectedVotes: 4 });

    const ids = await Promise.all(members.map((_, index) => findText(host, `Text ${index}`)));
    await Promise.all(
      members.map(async (member, index) => {
        await castVote(member, { roundNumber: 1, submissionId: ids[(index + 1) % 4]! });
        await getRoomState(member);
      }),
    );

    const round = await getRound(host);
    expect(round.phase).toBe("RESULTS");
    expect(round.submissions.map((entry) => entry.voteCount)).toEqual([1, 1, 1, 1]);
  });

  it("stores one vote when a player sends different ones at once", async () => {
    const { roomCode, mia } = await createVote();
    const ids = [await findText(mia, "By Nova"), await findText(mia, "By Leo")];

    const attempts = await Promise.allSettled(
      ids.map((submissionId) => castVote(mia, { roundNumber: 1, submissionId })),
    );

    expect(attempts.filter((attempt) => attempt.status === "rejected")).toMatchObject([
      { reason: { code: "ALREADY_VOTED" } },
    ]);
    expect(await prisma.vote.count({ where: { round: { room: { code: roomCode } } } })).toBe(1);
  });
});

describe("host controls", () => {
  const WRITING = { roundNumber: 1, phase: "WRITING" } as const;

  it("pauses and resumes with the same remaining time", async () => {
    const { roomCode, host, guests } = await createGame(1);
    await prisma.round.updateMany({
      where: { room: { code: roomCode } },
      data: { phaseEndsAt: new Date(Date.now() + 40_000) },
    });

    await controlRound(host, { action: "pause", ...WRITING });
    const paused = await getRound(host);
    expect(paused).toMatchObject({ isPaused: true, phase: "WRITING" });
    expect(paused.remainingMs).toBeGreaterThan(35_000);
    expect(paused.remainingMs).toBeLessThanOrEqual(40_000);

    await controlRound(host, { action: "pause", ...WRITING });
    expect((await getRound(host)).remainingMs).toBe(paused.remainingMs);
    for (const save of [submit, draft]) {
      await expect(save(guests[0]!, "Text")).rejects.toMatchObject({
        code: "GAME_PAUSED",
        status: 409,
      });
    }

    // The clock does not matter during the pause.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 600_000 });
    try {
      expect(await getRound(host)).toMatchObject({
        phase: "WRITING",
        remainingMs: paused.remainingMs,
      });
      await controlRound(host, { action: "resume", ...WRITING });
      const resumed = await getRound(host);
      expect(resumed.isPaused).toBe(false);
      expect(resumed.remainingMs).toBeGreaterThan(paused.remainingMs - 2_000);
      expect(resumed.remainingMs).toBeLessThanOrEqual(paused.remainingMs);
      await submit(guests[0]!, "Text");
    } finally {
      vi.useRealTimers();
    }
  });

  it("blocks votes while paused", async () => {
    const { host, mia } = await createVote();
    await controlRound(host, { action: "pause", roundNumber: 1, phase: "VOTING" });

    expect((await getRound(mia)).canVote).toBe(false);
    await expect(vote(mia, "By Nova")).rejects.toMatchObject({ code: "GAME_PAUSED" });
  });

  it("skips each phase like its deadline, even while paused", async () => {
    const { host, guests } = await createGame(1, { roundCount: 1 });
    await draft(host, "A");
    await draft(guests[0]!, "B");

    await controlRound(host, { action: "pause", ...WRITING });
    await controlRound(host, { action: "skip", ...WRITING });
    expect(await getRound(host)).toMatchObject({
      phase: "VOTING",
      isPaused: false,
      mySubmission: { isFinal: true },
    });

    await controlRound(host, { action: "skip", roundNumber: 1, phase: "VOTING" });
    expect((await getRound(host)).phase).toBe("RESULTS");

    await controlRound(host, { action: "skip", roundNumber: 1, phase: "RESULTS" });
    expect(await getRoomState(host)).toMatchObject({ status: "FINISHED", game: { round: null } });
  });

  it("skips one phase only on a double click, and logs it once", async () => {
    const log = vi.spyOn(logger, "info").mockImplementation(() => {});
    const { roomCode, host, guests } = await createGame(1);
    await draft(host, "A");
    await draft(guests[0]!, "B");
    log.mockClear();

    const attempts = await Promise.allSettled([
      controlRound(host, { action: "skip", ...WRITING }),
      controlRound(host, { action: "skip", ...WRITING }),
    ]);

    expect(attempts.filter((attempt) => attempt.status === "rejected")).toMatchObject([
      { reason: { code: "WRONG_PHASE", status: 409 } },
    ]);
    expect((await getRound(host)).phase).toBe("VOTING");
    expect(log.mock.calls).toEqual([
      [
        "Round controlled",
        { roomCode, actorPlayerId: host.actorPlayerId, action: "skip", ...WRITING },
      ],
    ]);
    log.mockRestore();
  });

  it("is reserved to the host", async () => {
    const { guests } = await createGame(1);

    await expect(controlRound(guests[0]!, { action: "skip", ...WRITING })).rejects.toMatchObject({
      code: "FORBIDDEN_ROLE",
    });
  });
});

describe("finished game", () => {
  it("stays readable but refuses new players and actions", async () => {
    const { roomCode, host, guests } = await createGame(1, { roundCount: 1 });
    await submit(host, "The story");
    await reachDeadline(roomCode);
    await getRoomState(host);
    await reachDeadline(roomCode);

    expect(await getRoomState(guests[0]!)).toMatchObject({
      status: "FINISHED",
      canStart: false,
      game: {
        story: [{ roundNumber: 1, text: "The story", author: "Captain" }],
        round: null,
      },
    });
    expect(await resolveLocalSession(host.token)).not.toBeNull();
    expect(await prisma.room.findUnique({ where: { code: roomCode } })).toMatchObject({
      closedAt: null,
    });

    await expect(claimLocalUsername({ roomCode, username: "Late" })).rejects.toMatchObject({
      code: "GAME_ALREADY_STARTED",
    });
    await expect(startGame(host)).rejects.toMatchObject({ code: "GAME_ALREADY_STARTED" });
    await expect(submit(host, "More")).rejects.toMatchObject({ code: "WRONG_PHASE" });

    await leaveRoom(guests[0]!);
    expect((await getRoomState(host)).players).toHaveLength(2);
    await closeRoom(host);
    expect(await resolveLocalSession(host.token)).toBeNull();
  });

  it("deletes everything with the room", async () => {
    const { roomCode, host, guests } = await createGame(1);
    await submit(host, "A");
    await submit(guests[0]!, "B");
    await vote(host, "B");
    await vote(guests[0]!, "A");
    expect((await getRound(host)).phase).toBe("RESULTS");
    const { id } = await prisma.round.findFirstOrThrow({ where: { room: { code: roomCode } } });

    await prisma.room.delete({ where: { code: roomCode } });

    expect(await prisma.round.count({ where: { id } })).toBe(0);
    expect(await prisma.submission.count({ where: { roundId: id } })).toBe(0);
    expect(await prisma.vote.count({ where: { roundId: id } })).toBe(0);
  });
});
