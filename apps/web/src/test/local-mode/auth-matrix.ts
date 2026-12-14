import { expect, it } from "vitest";
import { createReadyLobby, type Lobby } from "./lobby";
import { signIn, signOut } from "./next-headers";

export async function expectError(response: Response, status: number, code: string): Promise<void> {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: expect.any(String), code });
}

/**
 * Checks the Auth Guard Rule on a room route. Call it inside a `describe` for every guarded route.
 * The room given to `call` has a host and one ready guest; `prepare` can move it further.
 */
export function testAuthGuards(
  call: (roomCode: string) => Promise<Response>,
  {
    hostOnly,
    status,
    prepare,
  }: { hostOnly: boolean; status: number; prepare?: (lobby: Lobby) => Promise<void> },
): void {
  async function createRoom(): Promise<Lobby> {
    const lobby = await createReadyLobby();
    await prepare?.(lobby);
    return lobby;
  }

  it("rejects a missing session", async () => {
    const { roomCode } = await createRoom();
    signOut();

    await expectError(await call(roomCode), 401, "LOCAL_SESSION_MISSING");
  });

  it("rejects an invalid session", async () => {
    const { roomCode } = await createRoom();
    signIn("not.a.token");

    await expectError(await call(roomCode), 401, "LOCAL_SESSION_INVALID");
  });

  it("rejects a session of another room", async () => {
    const { roomCode } = await createRoom();
    const other = await createRoom();
    signIn(hostOnly ? other.host.token : other.guest.token);

    await expectError(await call(roomCode), 403, "ROOM_SCOPE_MISMATCH");
  });

  if (hostOnly) {
    it("rejects a player who is not the host", async () => {
      const { roomCode, guest } = await createRoom();
      signIn(guest.token);

      await expectError(await call(roomCode), 403, "FORBIDDEN_ROLE");
    });
  }

  it("accepts the right session", async () => {
    const { roomCode, host, guest } = await createRoom();
    signIn(hostOnly ? host.token : guest.token);

    expect((await call(roomCode)).status).toBe(status);
  });
}
