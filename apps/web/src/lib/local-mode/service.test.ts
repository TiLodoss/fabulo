import { prisma } from "@fabulo/db";
import { describe, expect, it } from "vitest";
import {
  claimLocalUsername,
  cleanupExpiredLocalModeData,
  createLocalRoom,
  listLocalRoomPlayers,
  resolveLocalSession,
} from "./service";

async function expireRoom(code: string): Promise<void> {
  await prisma.room.update({ where: { code }, data: { expiresAt: new Date(Date.now() - 1_000) } });
}

describe("local mode service", () => {
  it("creates a room and returns host session data", async () => {
    const created = await createLocalRoom({ username: "Host One" });

    expect(created.roomCode).toHaveLength(6);
    expect(created.player.role).toBe("HOST");

    const listed = await listLocalRoomPlayers(created.roomCode);
    expect(listed.players).toHaveLength(1);
    expect(listed.players[0]?.username).toBe("Host One");

    const restored = await resolveLocalSession(created.token);
    expect(restored?.player.username).toBe("Host One");
    expect(restored?.roomCode).toBe(created.roomCode);
  });

  it("rejects duplicate usernames in the same room", async () => {
    const created = await createLocalRoom({ username: "Captain" });

    await claimLocalUsername({ roomCode: created.roomCode, username: "Nova" });

    await expect(
      claimLocalUsername({ roomCode: created.roomCode, username: "  nova " }),
    ).rejects.toMatchObject({
      code: "USERNAME_TAKEN",
      status: 409,
    });
  });

  it("allows only one success for concurrent duplicate claims", async () => {
    const created = await createLocalRoom({ username: "Captain" });

    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        claimLocalUsername({ roomCode: created.roomCode, username: "Echo" }),
      ),
    );

    const successes = attempts.filter((attempt) => attempt.status === "fulfilled");
    const failures = attempts.filter((attempt) => attempt.status === "rejected");

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(4);
    for (const failure of failures) {
      expect(failure.reason).toMatchObject({ code: "USERNAME_TAKEN", status: 409 });
    }

    const listed = await listLocalRoomPlayers(created.roomCode);
    const echoes = listed.players.filter((player) => player.username === "Echo");
    expect(echoes).toHaveLength(1);
  });

  it("accepts many players joining at the same time", async () => {
    const created = await createLocalRoom({ username: "Captain" });

    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        claimLocalUsername({ roomCode: created.roomCode, username: `Player ${index}` }),
      ),
    );

    const listed = await listLocalRoomPlayers(created.roomCode);
    expect(listed.players).toHaveLength(21);
  });

  it("does not list the players of an expired room", async () => {
    const created = await createLocalRoom({ username: "Captain" });
    await expireRoom(created.roomCode);

    await expect(listLocalRoomPlayers(created.roomCode)).rejects.toMatchObject({
      code: "ROOM_NOT_FOUND",
      status: 404,
    });
  });

  it("revokes expired rooms and sessions on cleanup", async () => {
    const expired = await createLocalRoom({ username: "Captain" });
    const active = await createLocalRoom({ username: "Captain" });
    await expireRoom(expired.roomCode);

    await cleanupExpiredLocalModeData();

    const room = await prisma.room.findUniqueOrThrow({
      where: { code: expired.roomCode },
      include: { sessions: true },
    });
    expect(room.status).toBe("EXPIRED");
    expect(room.closedAt).not.toBeNull();
    expect(room.sessions).toHaveLength(1);
    expect(room.sessions[0]?.revokedAt).not.toBeNull();

    expect(await resolveLocalSession(expired.token)).toBeNull();
    expect(await resolveLocalSession(active.token)).not.toBeNull();
  });
});
