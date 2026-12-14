import { prisma } from "@fabulo/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LOCAL_MODE_SESSION_COOKIE } from "@/lib/local-mode/cookie";
import { logger } from "@/lib/logger";
import { POST as claimUsername } from "./rooms/[code]/claim-username/route";
import { GET as listPlayers } from "./rooms/[code]/players/route";
import { POST as createRoom } from "./rooms/route";
import { GET as getSession } from "./session/route";

const cookieJar = new Map<string, { value: string }>();

vi.mock("next/headers", () => ({ cookies: async () => cookieJar }));

function post(body: string): Request {
  return new Request("http://localhost/api/local", { method: "POST", body });
}

function roomContext(code: string) {
  return { params: Promise.resolve({ code }) };
}

function create(body: unknown = { username: "Captain" }) {
  return createRoom(post(JSON.stringify(body)));
}

function claim(code: string, body: unknown) {
  return claimUsername(post(JSON.stringify(body)), roomContext(code));
}

async function expectError(response: Response, status: number, code: string): Promise<void> {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: expect.any(String), code });
}

describe("local routes", () => {
  beforeEach(() => {
    cookieJar.clear();
    vi.restoreAllMocks();
  });

  it("creates, joins and lists a room without a prior cookie", async () => {
    const created = await create();
    expect(created.status).toBe(201);
    expect(created.cookies.get(LOCAL_MODE_SESSION_COOKIE)).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
    });
    const { roomCode, player: host } = await created.json();
    expect(host).toMatchObject({ username: "Captain", role: "HOST" });

    const claimed = await claim(roomCode, { username: "Nova" });
    expect(claimed.status).toBe(201);
    expect(claimed.cookies.get(LOCAL_MODE_SESSION_COOKIE)?.value).toBeTruthy();
    const { player: guest } = await claimed.json();
    expect(guest).toMatchObject({ username: "Nova", role: "PLAYER" });

    const listed = await listPlayers(post(""), roomContext(roomCode));
    expect(await listed.json()).toEqual({
      roomCode,
      players: [
        { id: host.id, username: "Captain" },
        { id: guest.id, username: "Nova" },
      ],
    });
  });

  it("names the host by default", async () => {
    const response = await create({});

    expect(response.status).toBe(201);
    expect((await response.json()).player.username).toBe("Host");
  });

  it("rejects a duplicate username", async () => {
    const { roomCode } = await (await create()).json();

    await expectError(await claim(roomCode, { username: " captain " }), 409, "USERNAME_TAKEN");
  });

  it("rejects an unknown room", async () => {
    await expectError(await claim("NOROOM", { username: "Nova" }), 404, "ROOM_NOT_FOUND");
    await expectError(await listPlayers(post(""), roomContext("NOROOM")), 404, "ROOM_NOT_FOUND");
  });

  it.each(["{oops", "", "null", "[]", '"Nova"', "123"])("rejects the body %j", async (body) => {
    await expectError(await createRoom(post(body)), 400, "INVALID_BODY");
    await expectError(await claimUsername(post(body), roomContext("NOROOM")), 400, "INVALID_BODY");
  });

  it.each([123, null, {}, "", "x"])("rejects the username %j", async (username) => {
    await expectError(await create({ username }), 400, "INVALID_USERNAME");
    await expectError(await claim("NOROOM", { username }), 400, "INVALID_USERNAME");
  });

  it("requires a username to join", async () => {
    await expectError(await claim("NOROOM", {}), 400, "INVALID_USERNAME");
  });

  it("restores the session from the cookie", async () => {
    const created = await create();
    const { roomCode, sessionExpiresAt, player } = await created.json();
    cookieJar.set(LOCAL_MODE_SESSION_COOKIE, created.cookies.get(LOCAL_MODE_SESSION_COOKIE)!);

    const response = await getSession();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ roomCode, sessionExpiresAt, player });
  });

  it("reports a missing session", async () => {
    const response = await getSession();

    expect(response.cookies.get(LOCAL_MODE_SESSION_COOKIE)).toBeUndefined();
    await expectError(response, 401, "LOCAL_SESSION_MISSING");
  });

  it("reports an invalid session and clears its cookie", async () => {
    cookieJar.set(LOCAL_MODE_SESSION_COOKIE, { value: "not.a.token" });

    const response = await getSession();

    expect(response.cookies.get(LOCAL_MODE_SESSION_COOKIE)).toMatchObject({
      value: "",
      expires: new Date(0),
    });
    await expectError(response, 401, "LOCAL_SESSION_INVALID");
  });

  it("logs unexpected errors without exposing them", async () => {
    const log = vi.spyOn(logger, "error").mockImplementation(() => {});
    vi.spyOn(prisma.room, "findUnique").mockRejectedValue(new Error("disk failure"));

    const response = await listPlayers(post(""), roomContext("NOROOM"));

    expect((await response.clone().json()).error).not.toContain("disk failure");
    await expectError(response, 500, "INTERNAL_ERROR");
    expect(log).toHaveBeenCalledWith(expect.any(String), {
      error: expect.stringContaining("disk failure"),
    });
  });
});
