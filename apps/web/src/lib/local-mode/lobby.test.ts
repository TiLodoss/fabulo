import { prisma } from "@fabulo/db";
import { describe, expect, it } from "vitest";
import { createReadyLobby, joinLobby, setLastSeen } from "@/test/local-mode/lobby";
import { getRoomState } from "./lobby";
import { resolveLocalSession } from "./service";

async function usernames(roomCode: string): Promise<string[]> {
  const players = await prisma.player.findMany({
    where: { room: { code: roomCode } },
    orderBy: { createdAt: "asc" },
  });
  return players.map((player) => player.username);
}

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
