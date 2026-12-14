import { prisma } from "@fabulo/db";
import { describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/logger";
import { createReadyLobby, joinLobby, setLastSeen } from "@/test/local-mode/lobby";
import { closeRoom, getRoomState, leaveRoom, setPlayerReady, startGame } from "./lobby";
import { cleanupExpiredLocalModeData, resolveLocalSession } from "./service";

const ROOM_STARTED = { code: "GAME_ALREADY_STARTED", status: 409 };

async function usernames(roomCode: string): Promise<string[]> {
  const players = await prisma.player.findMany({
    where: { room: { code: roomCode } },
    orderBy: { createdAt: "asc" },
  });
  return players.map((player) => player.username);
}

describe("actor validation", () => {
  it("rejects an actor from another room or with a forged role", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    const other = await createReadyLobby();

    for (const action of [getRoomState, startGame, closeRoom]) {
      await expect(action({ ...other.host, roomCode })).rejects.toMatchObject({
        code: "ROOM_SCOPE_MISMATCH",
      });
      await expect(action({ ...guest, actorRole: "HOST" })).rejects.toMatchObject({
        code: "FORBIDDEN_ROLE",
      });
    }

    for (const action of [startGame, closeRoom]) {
      await expect(action(guest)).rejects.toMatchObject({ code: "FORBIDDEN_ROLE" });
    }

    await expect(leaveRoom({ ...host, actorRole: "PLAYER" })).rejects.toMatchObject({
      code: "FORBIDDEN_ROLE",
    });
    await expect(setPlayerReady({ ...other.guest, roomCode }, false)).rejects.toMatchObject({
      code: "ROOM_SCOPE_MISMATCH",
    });

    expect(await getRoomState(host)).toMatchObject({ status: "OPEN", canStart: true });
  });

  it("rejects an expired room", async () => {
    const { roomCode, host } = await createReadyLobby();
    await prisma.room.update({ where: { code: roomCode }, data: { expiresAt: new Date(0) } });

    await expect(getRoomState(host)).rejects.toMatchObject({ code: "ROOM_NOT_FOUND", status: 404 });
  });
});

describe("presence", () => {
  it("writes the heartbeat only when the last one is old enough", async () => {
    const { host, guest } = await createReadyLobby();
    const lastSeen = async () =>
      (await prisma.player.findUniqueOrThrow({ where: { id: guest.actorPlayerId } })).lastSeenAt;

    const recent = await setLastSeen(guest, 3);
    await getRoomState(guest);
    expect(await lastSeen()).toEqual(recent);

    const old = await setLastSeen(guest, 10);
    await getRoomState(host);
    expect(await lastSeen()).toEqual(old);

    await getRoomState(guest);
    expect(Date.now() - (await lastSeen()).getTime()).toBeLessThan(2_000);
  });

  it("shows who is online", async () => {
    const { host, guest } = await createReadyLobby();

    await setLastSeen(guest, 20);
    expect((await getRoomState(host)).players.map((player) => player.isOnline)).toEqual([
      true,
      false,
    ]);

    expect((await getRoomState(guest)).players[1]?.isOnline).toBe(true);
  });

  it("frees the username of a stale player on the next claim", async () => {
    const { roomCode, host, guest } = await createReadyLobby();

    await setLastSeen(guest, 60);
    await expect(joinLobby(roomCode, "Nova")).rejects.toMatchObject({ code: "USERNAME_TAKEN" });

    await setLastSeen(host, 130);
    await setLastSeen(guest, 130);
    await joinLobby(roomCode, "Nova");

    expect(await usernames(roomCode)).toEqual(["Captain", "Nova"]);
    expect(await resolveLocalSession(guest.token)).toBeNull();
    expect(await resolveLocalSession(host.token)).not.toBeNull();
  });
});

describe("start", () => {
  it("needs enough players, all of them ready", async () => {
    const { roomCode, host, guest } = await createReadyLobby();

    await setPlayerReady(guest, false);
    expect((await getRoomState(host)).canStart).toBe(false);
    await expect(startGame(host)).rejects.toMatchObject({ code: "PLAYERS_NOT_READY", status: 409 });

    await leaveRoom(guest);
    expect((await getRoomState(host)).canStart).toBe(false);
    await expect(startGame(host)).rejects.toMatchObject({
      code: "NOT_ENOUGH_PLAYERS",
      status: 409,
    });

    const room = await prisma.room.findUniqueOrThrow({ where: { code: roomCode } });
    expect(room).toMatchObject({ status: "OPEN", startedAt: null });
  });

  it("ignores and removes stale players", async () => {
    const { roomCode, host } = await createReadyLobby();
    const ghost = await joinLobby(roomCode, "Ghost");
    expect((await getRoomState(host)).canStart).toBe(false);

    await setLastSeen(ghost, 130);
    expect((await getRoomState(host)).canStart).toBe(true);
    await startGame(host);
    expect(await usernames(roomCode)).toEqual(["Captain", "Nova"]);

    const other = await createReadyLobby();
    await setLastSeen(other.guest, 130);
    expect((await getRoomState(other.host)).canStart).toBe(false);
    await expect(startGame(other.host)).rejects.toMatchObject({ code: "NOT_ENOUGH_PLAYERS" });
  });

  it("starts once when requested several times at once", async () => {
    const log = vi.spyOn(logger, "info");
    const { roomCode, host } = await createReadyLobby();

    const attempts = await Promise.allSettled(Array.from({ length: 5 }, () => startGame(host)));

    const failures = attempts.filter((attempt) => attempt.status === "rejected");
    expect(failures).toHaveLength(4);
    for (const failure of failures) {
      expect(failure.reason).toMatchObject(ROOM_STARTED);
    }

    const room = await prisma.room.findUniqueOrThrow({ where: { code: roomCode } });
    expect(room.status).toBe("IN_PROGRESS");
    expect(room.startedAt).not.toBeNull();
    expect(log.mock.calls).toEqual([
      ["Room started", { roomCode, actorPlayerId: host.actorPlayerId }],
    ]);
    log.mockRestore();
  });

  it("never lets a player slip into a game being started", async () => {
    for (let round = 0; round < 12; round += 1) {
      const { roomCode, host } = await createReadyLobby();
      const start = new Promise((resolve) => setTimeout(resolve, round)).then(() =>
        startGame(host),
      );

      const [started, ...joins] = await Promise.allSettled([
        start,
        ...Array.from({ length: 4 }, (_, index) => joinLobby(roomCode, `Late ${index}`)),
      ]);

      const joined = joins.filter((join) => join.status === "fulfilled");

      if (started.status === "fulfilled") {
        expect(joined).toHaveLength(0);
        expect(await usernames(roomCode)).toEqual(["Captain", "Nova"]);
        for (const join of joins) {
          expect(join).toMatchObject({ reason: ROOM_STARTED });
        }
      } else {
        expect(started.reason).toMatchObject({ code: "PLAYERS_NOT_READY" });
        expect(joined).toHaveLength(4);
      }
    }
  });

  it("keeps sessions alive but freezes the lobby", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    await startGame(host);
    await cleanupExpiredLocalModeData();

    expect(await resolveLocalSession(guest.token)).toMatchObject({ roomCode });
    expect(await getRoomState(guest)).toMatchObject({ status: "IN_PROGRESS", canStart: false });
    await expect(setPlayerReady(guest, false)).rejects.toMatchObject(ROOM_STARTED);
    await expect(joinLobby(roomCode, "Late")).rejects.toMatchObject(ROOM_STARTED);
  });

  it("expires a started room too", async () => {
    const { roomCode, host } = await createReadyLobby();
    await startGame(host);
    await prisma.room.update({ where: { code: roomCode }, data: { expiresAt: new Date(0) } });

    await cleanupExpiredLocalModeData();

    const room = await prisma.room.findUniqueOrThrow({ where: { code: roomCode } });
    expect(room.status).toBe("EXPIRED");
    expect(await resolveLocalSession(host.token)).toBeNull();
  });
});

describe("close", () => {
  it.each(["OPEN", "IN_PROGRESS"])("ends every session of a room that is %s", async (status) => {
    const { roomCode, host, guest } = await createReadyLobby();
    if (status === "IN_PROGRESS") {
      await startGame(host);
    }

    await closeRoom(host);

    const room = await prisma.room.findUniqueOrThrow({ where: { code: roomCode } });
    expect(room.status).toBe("CLOSED");
    expect(room.closedAt).not.toBeNull();
    expect(await resolveLocalSession(host.token)).toBeNull();
    expect(await resolveLocalSession(guest.token)).toBeNull();
    await expect(joinLobby(roomCode, "Late")).rejects.toMatchObject({ code: "ROOM_NOT_FOUND" });
    await expect(closeRoom(host)).rejects.toMatchObject({ code: "ROOM_NOT_FOUND" });
  });
});

describe("leave", () => {
  it("frees the username in the lobby", async () => {
    const { roomCode, guest } = await createReadyLobby();

    await leaveRoom(guest);

    expect(await usernames(roomCode)).toEqual(["Captain"]);
    expect(await resolveLocalSession(guest.token)).toBeNull();
    await joinLobby(roomCode, "Nova");
  });

  it("keeps the player once the game has started", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    await startGame(host);

    await leaveRoom(guest);

    expect(await usernames(roomCode)).toEqual(["Captain", "Nova"]);
    expect(await resolveLocalSession(guest.token)).toBeNull();
    expect(await resolveLocalSession(host.token)).not.toBeNull();
  });

  it("is refused to the host", async () => {
    const { host } = await createReadyLobby();

    await expect(leaveRoom(host)).rejects.toMatchObject({ code: "HOST_CANNOT_LEAVE", status: 409 });
  });
});
