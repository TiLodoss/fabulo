import { describe, expect, it } from "vitest";
import {
  claimLocalUsername,
  createLocalRoom,
  listLocalRoomPlayers,
  resolveLocalSession,
} from "./service";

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
});
