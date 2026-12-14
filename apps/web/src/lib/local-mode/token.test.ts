import { afterEach, describe, expect, it, vi } from "vitest";
import { getTokenSecret } from "./config";
import { issueLocalModeToken, verifyLocalModeToken } from "./token";

describe("local mode token", () => {
  it("issues and verifies a signed token", () => {
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const issued = issueLocalModeToken({
      roomId: "room-1",
      playerId: "player-1",
      role: "PLAYER",
      expiresAt,
    });

    const verified = verifyLocalModeToken(issued.token);

    expect(verified).not.toBeNull();
    expect(verified?.rid).toBe("room-1");
    expect(verified?.pid).toBe("player-1");
    expect(verified?.role).toBe("PLAYER");
    expect(verified?.sid).toBe(issued.tokenId);
  });

  it("rejects an expired token", () => {
    const issued = issueLocalModeToken({
      roomId: "room-1",
      playerId: "player-1",
      role: "HOST",
      expiresAt: new Date(Date.now() - 1_000),
    });

    const verified = verifyLocalModeToken(issued.token);

    expect(verified).toBeNull();
  });

  it("rejects a tampered token", () => {
    const issued = issueLocalModeToken({
      roomId: "room-2",
      playerId: "player-9",
      role: "PLAYER",
      expiresAt: new Date(Date.now() + 10_000),
    });

    const tampered = `${issued.token.slice(0, -1)}x`;

    expect(verifyLocalModeToken(tampered)).toBeNull();
  });
});

describe("token secret", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is required in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LOCAL_MODE_TOKEN_SECRET", "");

    expect(() => getTokenSecret()).toThrow("LOCAL_MODE_TOKEN_SECRET");
  });
});
