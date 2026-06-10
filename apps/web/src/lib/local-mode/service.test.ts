import { describe, expect, it } from "vitest";
import { createMockDb } from "@/test/local-mode/mock-db";
import {
  LocalModeError,
  claimLocalUsername,
  createLocalRoom,
  listLocalRoomPlayers,
  resolveLocalSession,
} from "./service";

describe("local mode service", () => {
  it("creates a room and returns host session data", async () => {
    const db = createMockDb();

    const created = await createLocalRoom({ username: "Host One" }, db as any);

    expect(created.roomCode).toHaveLength(6);
    expect(created.player.role).toBe("HOST");

    const listed = await listLocalRoomPlayers(created.roomCode, db as any);
    expect(listed.players).toHaveLength(1);
    expect(listed.players[0]?.username).toBe("Host One");

    const restored = await resolveLocalSession(created.token, db as any);
    expect(restored?.player.username).toBe("Host One");
    expect(restored?.roomCode).toBe(created.roomCode);
  });

  it("rejects duplicate usernames in the same room", async () => {
    const db = createMockDb();
    const created = await createLocalRoom({ username: "Captain" }, db as any);

    await claimLocalUsername({ roomCode: created.roomCode, username: "Nova" }, db as any);

    await expect(
      claimLocalUsername({ roomCode: created.roomCode, username: "  nova " }, db as any),
    ).rejects.toMatchObject({
      code: "USERNAME_TAKEN",
      status: 409,
    });
  });

  it("allows only one success for concurrent duplicate claims", async () => {
    const db = createMockDb();
    const created = await createLocalRoom({ username: "Captain" }, db as any);

    const attempts = await Promise.allSettled([
      claimLocalUsername({ roomCode: created.roomCode, username: "Echo" }, db as any),
      claimLocalUsername({ roomCode: created.roomCode, username: "Echo" }, db as any),
    ]);

    const successes = attempts.filter((attempt) => attempt.status === "fulfilled");
    const failures = attempts.filter((attempt) => attempt.status === "rejected");

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);

    const listed = await listLocalRoomPlayers(created.roomCode, db as any);
    const echoes = listed.players.filter((player) => player.username === "Echo");
    expect(echoes).toHaveLength(1);
  });
});
