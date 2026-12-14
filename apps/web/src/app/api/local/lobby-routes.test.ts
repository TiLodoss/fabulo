import { describe, expect, it, vi } from "vitest";
import { expectError, testAuthGuards } from "@/test/local-mode/auth-matrix";
import { createReadyLobby } from "@/test/local-mode/lobby";
import { signIn } from "@/test/local-mode/next-headers";
import { POST as readyRoute } from "./rooms/[code]/ready/route";
import { GET as stateRoute } from "./rooms/[code]/route";

vi.mock("next/headers", () => import("@/test/local-mode/next-headers"));

type Route = (
  request: Request,
  context: { params: Promise<{ code: string }> },
) => Promise<Response>;

function call(route: Route, code: string, body?: string): Promise<Response> {
  const request = new Request("http://localhost/api/local", { method: "POST", body });
  return route(request, { params: Promise.resolve({ code }) });
}

describe("GET /rooms/:code", () => {
  testAuthGuards((code) => call(stateRoute, code), { hostOnly: false, status: 200 });

  it("returns the room state", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    signIn(guest.token);

    const response = await call(stateRoute, roomCode.toLowerCase());

    expect(await response.json()).toEqual({
      roomCode,
      status: "OPEN",
      minPlayers: 2,
      canStart: true,
      players: [
        {
          id: host.actorPlayerId,
          username: "Captain",
          role: "HOST",
          isReady: false,
          isOnline: true,
        },
        {
          id: guest.actorPlayerId,
          username: "Nova",
          role: "PLAYER",
          isReady: true,
          isOnline: true,
        },
      ],
    });
  });
});

describe("POST /rooms/:code/ready", () => {
  testAuthGuards((code) => call(readyRoute, code, '{"ready":true}'), {
    hostOnly: false,
    status: 200,
  });

  it("returns the updated state", async () => {
    const { roomCode, guest } = await createReadyLobby();
    signIn(guest.token);

    const response = await call(readyRoute, roomCode, '{"ready":false}');

    expect(await response.json()).toMatchObject({
      canStart: false,
      players: [{}, { username: "Nova", isReady: false }],
    });
  });

  it.each(["", "null", "{}", '{"ready":"yes"}'])("rejects the body %j", async (body) => {
    const { roomCode, guest } = await createReadyLobby();
    signIn(guest.token);

    await expectError(await call(readyRoute, roomCode, body), 400, "INVALID_BODY");
  });
});
