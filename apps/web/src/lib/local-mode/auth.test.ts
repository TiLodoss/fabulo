import { beforeEach, describe, expect, it, vi } from "vitest";
import { signIn, signOut } from "@/test/local-mode/next-headers";
import {
  requireAuthenticatedLocalSession,
  requireHostRole,
  requireRoomScopedSession,
} from "./auth";
import { claimLocalUsername, createLocalRoom } from "./service";

vi.mock("next/headers", () => import("@/test/local-mode/next-headers"));

describe("local mode auth guards", () => {
  beforeEach(signOut);

  it("rejects a request without a session cookie", async () => {
    await expect(requireAuthenticatedLocalSession()).rejects.toMatchObject({
      status: 401,
      code: "LOCAL_SESSION_MISSING",
    });
  });

  it("rejects an invalid token", async () => {
    signIn("not.a.token");

    await expect(requireAuthenticatedLocalSession()).rejects.toMatchObject({
      status: 401,
      code: "LOCAL_SESSION_INVALID",
    });
  });

  it("returns the session of a valid token", async () => {
    const room = await createLocalRoom({ username: "Captain" });
    signIn(room.token);

    await expect(requireAuthenticatedLocalSession()).resolves.toMatchObject({
      roomCode: room.roomCode,
      player: room.player,
    });
  });

  it("only accepts a session of the expected room", async () => {
    const room = await createLocalRoom({ username: "Captain" });
    const otherRoom = await createLocalRoom({ username: "Captain" });
    signIn(room.token);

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

    signIn(room.token);
    const hostSession = await requireAuthenticatedLocalSession();
    expect(() => requireHostRole(hostSession)).not.toThrow();

    signIn(guest.token);
    const guestSession = await requireAuthenticatedLocalSession();
    expect(() => requireHostRole(guestSession)).toThrow(
      expect.objectContaining({ status: 403, code: "FORBIDDEN_ROLE" }),
    );
  });
});
