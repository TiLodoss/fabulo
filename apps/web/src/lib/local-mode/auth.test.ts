import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  requireAuthenticatedLocalSession,
  requireHostRole,
  requireRoomScopedSession,
} from "./auth";
import { LOCAL_MODE_SESSION_COOKIE } from "./cookie";
import { claimLocalUsername, createLocalRoom } from "./service";

const cookieJar = new Map<string, { value: string }>();

vi.mock("next/headers", () => ({ cookies: async () => cookieJar }));

function setToken(token: string): void {
  cookieJar.set(LOCAL_MODE_SESSION_COOKIE, { value: token });
}

describe("local mode auth guards", () => {
  beforeEach(() => cookieJar.clear());

  it("rejects a request without a session cookie", async () => {
    await expect(requireAuthenticatedLocalSession()).rejects.toMatchObject({
      status: 401,
      code: "LOCAL_SESSION_MISSING",
    });
  });

  it("rejects an invalid token", async () => {
    setToken("not.a.token");

    await expect(requireAuthenticatedLocalSession()).rejects.toMatchObject({
      status: 401,
      code: "LOCAL_SESSION_INVALID",
    });
  });

  it("returns the session of a valid token", async () => {
    const room = await createLocalRoom({ username: "Captain" });
    setToken(room.token);

    await expect(requireAuthenticatedLocalSession()).resolves.toMatchObject({
      roomCode: room.roomCode,
      player: room.player,
    });
  });

  it("only accepts a session of the expected room", async () => {
    const room = await createLocalRoom({ username: "Captain" });
    const otherRoom = await createLocalRoom({ username: "Captain" });
    setToken(room.token);

    await expect(
      requireRoomScopedSession(` ${room.roomCode.toLowerCase()} `),
    ).resolves.toMatchObject({ roomCode: room.roomCode });

    await expect(requireRoomScopedSession(otherRoom.roomCode)).rejects.toMatchObject({
      status: 403,
      code: "ROOM_SCOPE_MISMATCH",
    });
  });

  it("only accepts the host role", async () => {
    const room = await createLocalRoom({ username: "Captain" });
    const guest = await claimLocalUsername({ roomCode: room.roomCode, username: "Nova" });

    setToken(room.token);
    const hostSession = await requireAuthenticatedLocalSession();
    expect(() => requireHostRole(hostSession)).not.toThrow();

    setToken(guest.token);
    const guestSession = await requireAuthenticatedLocalSession();
    expect(() => requireHostRole(guestSession)).toThrow(
      expect.objectContaining({ status: 403, code: "FORBIDDEN_ROLE" }),
    );
  });
});
