import { describe, expect, it, vi } from "vitest";
import { LOCAL_MODE_SESSION_COOKIE } from "@/lib/local-mode/cookie";
import { expectError, testAuthGuards } from "@/test/local-mode/auth-matrix";
import { createReadyLobby } from "@/test/local-mode/lobby";
import { signIn } from "@/test/local-mode/next-headers";
import { POST as closeRoute } from "./rooms/[code]/close/route";
import { POST as leaveRoute } from "./rooms/[code]/leave/route";
import { POST as readyRoute } from "./rooms/[code]/ready/route";
import { GET as stateRoute } from "./rooms/[code]/route";
import { POST as startRoute } from "./rooms/[code]/start/route";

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
      game: null,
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

describe("POST /rooms/:code/start", () => {
  testAuthGuards((code) => call(startRoute, code), { hostOnly: true, status: 200 });

  it("returns the started state, then refuses to start again", async () => {
    const { roomCode, host } = await createReadyLobby();
    signIn(host.token);

    const response = await call(startRoute, roomCode);

    expect(await response.json()).toMatchObject({ status: "IN_PROGRESS", canStart: false });
    await expectError(await call(startRoute, roomCode), 409, "GAME_ALREADY_STARTED");
  });

  it("gives the story theme to every player", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    signIn(host.token);

    const response = await call(startRoute, roomCode, '{"storyTheme":"christmas"}');

    expect(await response.json()).toMatchObject({ game: { storyTheme: "christmas" } });
    signIn(guest.token);
    const state = await (await call(stateRoute, roomCode)).json();
    expect(state.game.storyTheme).toBe("christmas");
  });

  it.each(["", "{}", '{"storyTheme":null}'])("has no theme with the body %j", async (body) => {
    const { roomCode, host } = await createReadyLobby();
    signIn(host.token);

    const response = await call(startRoute, roomCode, body);

    expect((await response.json()).game).toMatchObject({ storyTheme: null, storyHook: null });
  });

  it("gives the hook of the theme to every player", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    signIn(host.token);

    const response = await call(
      startRoute,
      roomCode,
      '{"storyTheme":"christmas","storyHook":"stolen-sack"}',
    );

    expect(await response.json()).toMatchObject({
      game: { storyTheme: "christmas", storyHook: "stolen-sack" },
    });
    signIn(guest.token);
    const state = await (await call(stateRoute, roomCode)).json();
    expect(state.game.storyHook).toBe("stolen-sack");
  });

  it("has no hook with a theme alone", async () => {
    const { roomCode, host } = await createReadyLobby();
    signIn(host.token);

    const response = await call(startRoute, roomCode, '{"storyTheme":"comedy","storyHook":null}');

    expect((await response.json()).game).toMatchObject({ storyTheme: "comedy", storyHook: null });
  });

  it.each([
    '{"storyTheme":"christmas","storyHook":"unknown"}',
    '{"storyTheme":"christmas","storyHook":"pigeon-mayor"}',
    '{"storyTheme":"christmas","storyHook":"toString"}',
    '{"storyTheme":"christmas","storyHook":""}',
    '{"storyTheme":"christmas","storyHook":1}',
    '{"storyTheme":"christmas","storyHook":["stolen-sack"]}',
    '{"storyHook":"stolen-sack"}',
    '{"storyTheme":null,"storyHook":"stolen-sack"}',
  ])("refuses %s and stays in the lobby", async (body) => {
    const { roomCode, host } = await createReadyLobby();
    signIn(host.token);

    await expectError(await call(startRoute, roomCode, body), 400, "INVALID_BODY");

    expect(await (await call(stateRoute, roomCode)).json()).toMatchObject({ status: "OPEN" });
  });

  it.each(['"unknown"', '"toString"', '""', "1", '["christmas"]'])(
    "refuses the theme %s and stays in the lobby",
    async (theme) => {
      const { roomCode, host } = await createReadyLobby();
      signIn(host.token);

      await expectError(
        await call(startRoute, roomCode, `{"storyTheme":${theme}}`),
        400,
        "INVALID_BODY",
      );

      expect(await (await call(stateRoute, roomCode)).json()).toMatchObject({ status: "OPEN" });
    },
  );
});

describe("POST /rooms/:code/close", () => {
  testAuthGuards((code) => call(closeRoute, code), { hostOnly: true, status: 204 });

  it("clears the cookie and ends every session", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    signIn(host.token);

    const response = await call(closeRoute, roomCode);

    expect(response.headers.get("set-cookie")).toContain(`${LOCAL_MODE_SESSION_COOKIE}=;`);
    signIn(guest.token);
    await expectError(await call(stateRoute, roomCode), 401, "LOCAL_SESSION_INVALID");
  });
});

describe("POST /rooms/:code/leave", () => {
  testAuthGuards((code) => call(leaveRoute, code), { hostOnly: false, status: 204 });

  it("clears the cookie", async () => {
    const { roomCode, guest } = await createReadyLobby();
    signIn(guest.token);

    const response = await call(leaveRoute, roomCode);

    expect(response.headers.get("set-cookie")).toContain(`${LOCAL_MODE_SESSION_COOKIE}=;`);
    await expectError(await call(stateRoute, roomCode), 401, "LOCAL_SESSION_INVALID");
  });

  it("keeps the host in the room", async () => {
    const { roomCode, host } = await createReadyLobby();
    signIn(host.token);

    const response = await call(leaveRoute, roomCode);

    expect(response.headers.get("set-cookie")).toBeNull();
    await expectError(response, 409, "HOST_CANNOT_LEAVE");
  });
});
