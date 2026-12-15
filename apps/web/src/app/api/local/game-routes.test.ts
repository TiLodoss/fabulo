import { prisma } from "@fabulo/db";
import { describe, expect, it, vi } from "vitest";
import type { LocalRoomState } from "@/lib/local-mode/lobby";
import { startGame } from "@/lib/local-mode/lobby";
import { controlRound, saveSubmission } from "@/lib/local-mode/rounds";
import { expectError, testAuthGuards } from "@/test/local-mode/auth-matrix";
import {
  createGame,
  createReadyLobby,
  joinLobby,
  reachDeadline,
  type Lobby,
  type Member,
} from "@/test/local-mode/lobby";
import { signIn } from "@/test/local-mode/next-headers";
import { POST as controlRoute } from "./rooms/[code]/control/route";
import { POST as readyRoute } from "./rooms/[code]/ready/route";
import { GET as stateRoute } from "./rooms/[code]/route";
import { POST as startRoute } from "./rooms/[code]/start/route";
import { PUT as submissionRoute } from "./rooms/[code]/submission/route";
import { POST as voteRoute } from "./rooms/[code]/vote/route";

vi.mock("next/headers", () => import("@/test/local-mode/next-headers"));

type Route = (
  request: Request,
  context: { params: Promise<{ code: string }> },
) => Promise<Response>;

function call(route: Route, code: string, body?: unknown): Promise<Response> {
  const request = new Request("http://localhost/api/local", {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return route(request, { params: Promise.resolve({ code }) });
}

async function callAs(member: Member, route: Route, body?: unknown): Promise<LocalRoomState> {
  signIn(member.token);
  const response = await call(route, member.roomCode, body);
  expect(response.status).toBe(200);
  return (await response.json()) as LocalRoomState;
}

const SKIP_WRITING = { action: "skip", roundNumber: 1, phase: "WRITING" } as const;

describe("POST /rooms/:code/start", () => {
  it("accepts optional settings", async () => {
    const { host } = await createReadyLobby();

    const state = await callAs(host, startRoute, { roundCount: 10, writingSeconds: 600 });

    expect(state.game).toMatchObject({ roundCount: 10, round: { number: 1, phase: "WRITING" } });
    expect(state.game?.round?.remainingMs).toBeGreaterThan(590_000);
  });

  it.each([
    null,
    { roundCount: 0 },
    { roundCount: 11 },
    { roundCount: 2.5 },
    { roundCount: "3" },
    { writingSeconds: 29 },
    { writingSeconds: 601 },
    { votingSeconds: 14 },
    { votingSeconds: 301 },
  ])("rejects the settings %j", async (body) => {
    const { roomCode, host } = await createReadyLobby();
    signIn(host.token);

    await expectError(await call(startRoute, roomCode, body), 400, "INVALID_BODY");
  });
});

describe("PUT /rooms/:code/submission", () => {
  const body = { roundNumber: 1, text: "Hello", final: false };

  testAuthGuards((code) => call(submissionRoute, code, body), {
    hostOnly: false,
    status: 200,
    prepare: ({ host }) => startGame(host),
  });

  it.each([null, {}, { ...body, text: 1 }, { ...body, final: 1 }, { ...body, roundNumber: "1" }])(
    "rejects the body %j",
    async (invalid) => {
      const { roomCode, host } = await createGame(1);
      signIn(host.token);

      await expectError(await call(submissionRoute, roomCode, invalid), 400, "INVALID_BODY");
    },
  );

  it("is refused in the lobby", async () => {
    const { roomCode, host } = await createReadyLobby();
    signIn(host.token);

    await expectError(await call(submissionRoute, roomCode, body), 409, "WRONG_PHASE");
  });
});

describe("POST /rooms/:code/vote", () => {
  const voteForCaptain = async (code: string) => {
    const submission = await prisma.submission.findFirst({
      where: { round: { room: { code } }, player: { username: "Captain" } },
    });
    return call(voteRoute, code, { roundNumber: 1, submissionId: submission?.id });
  };

  testAuthGuards(voteForCaptain, {
    hostOnly: false,
    status: 200,
    prepare: async ({ host, guest }: Lobby) => {
      await startGame(host);
      await saveSubmission(host, { roundNumber: 1, text: "A", final: false });
      await saveSubmission(guest, { roundNumber: 1, text: "B", final: false });
      await controlRound(host, SKIP_WRITING);
    },
  });

  it.each([null, {}, { roundNumber: 1 }, { roundNumber: 0, submissionId: "a" }])(
    "rejects the body %j",
    async (invalid) => {
      const { roomCode, host } = await createGame(1);
      signIn(host.token);

      await expectError(await call(voteRoute, roomCode, invalid), 400, "INVALID_BODY");
    },
  );
});

describe("POST /rooms/:code/control", () => {
  testAuthGuards((code) => call(controlRoute, code, SKIP_WRITING), {
    hostOnly: true,
    status: 200,
    prepare: ({ host }) => startGame(host),
  });

  it.each([
    null,
    { ...SKIP_WRITING, action: "stop" },
    { ...SKIP_WRITING, phase: "LOBBY" },
    { ...SKIP_WRITING, roundNumber: undefined },
  ])("rejects the body %j", async (invalid) => {
    const { roomCode, host } = await createGame(1);
    signIn(host.token);

    await expectError(await call(controlRoute, roomCode, invalid), 400, "INVALID_BODY");
  });
});

describe("a full game", () => {
  it("plays three rounds through the routes", async () => {
    const { roomCode, host, guest: nova } = await createReadyLobby();
    const leo = await joinLobby(roomCode, "Leo");
    await callAs(leo, readyRoute, { ready: true });
    await callAs(host, startRoute);
    const members = [host, nova, leo];

    for (const roundNumber of [1, 2, 3]) {
      // A different player wins each round, with the votes of the two others.
      const winner = members[roundNumber - 1]!;
      const textOf = (member: Member) => `Round ${roundNumber} by ${members.indexOf(member)}`;

      let state = await callAs(leo, stateRoute);
      expect(state.game?.round).toMatchObject({ number: roundNumber, phase: "WRITING" });

      for (const member of members) {
        state = await callAs(member, submissionRoute, {
          roundNumber,
          text: textOf(member),
          final: true,
        });
      }
      expect(state.game?.round).toMatchObject({ number: roundNumber, phase: "VOTING" });
      const idOf = (member: Member) =>
        state.game?.round?.submissions.find((entry) => entry.text === textOf(member))?.id;
      const [winnerId, otherId] = [idOf(winner), idOf(members[roundNumber % 3]!)];

      for (const member of members) {
        const submissionId = member === winner ? otherId : winnerId;
        state = await callAs(member, voteRoute, { roundNumber, submissionId });
      }
      expect(state.game?.round?.phase).toBe("RESULTS");
      expect(state.game?.story).toHaveLength(roundNumber);

      await reachDeadline(roomCode, 0);
    }

    expect(await callAs(leo, stateRoute)).toMatchObject({
      status: "FINISHED",
      game: {
        roundCount: 3,
        story: [
          { roundNumber: 1, text: "Round 1 by 0", author: "Captain" },
          { roundNumber: 2, text: "Round 2 by 1", author: "Nova" },
          { roundNumber: 3, text: "Round 3 by 2", author: "Leo" },
        ],
        round: null,
      },
    });
  });
});
