import { expect, it } from "vitest";
import { createReadyLobby } from "./lobby";
import { signIn, signOut } from "./next-headers";

export async function expectError(response: Response, status: number, code: string): Promise<void> {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: expect.any(String), code });
}

/**
 * Checks the Auth Guard Rule on a room route. Call it inside a `describe` for every guarded route.
 * The room given to `call` has a host and one ready guest.
 */
export function testAuthGuards(
  call: (roomCode: string) => Promise<Response>,
  { hostOnly, status }: { hostOnly: boolean; status: number },
): void {
  it("rejects a missing session", async () => {
    const { roomCode } = await createReadyLobby();
    signOut();

    await expectError(await call(roomCode), 401, "LOCAL_SESSION_MISSING");
  });

  it("rejects an invalid session", async () => {
    const { roomCode } = await createReadyLobby();
    signIn("not.a.token");

    await expectError(await call(roomCode), 401, "LOCAL_SESSION_INVALID");
  });

  it("rejects a session of another room", async () => {
    const { roomCode } = await createReadyLobby();
    const other = await createReadyLobby();
    signIn(hostOnly ? other.host.token : other.guest.token);

    await expectError(await call(roomCode), 403, "ROOM_SCOPE_MISMATCH");
  });

  if (hostOnly) {
    it("rejects a player who is not the host", async () => {
      const { roomCode, guest } = await createReadyLobby();
      signIn(guest.token);

      await expectError(await call(roomCode), 403, "FORBIDDEN_ROLE");
    });
  }

  it("accepts the right session", async () => {
    const { roomCode, host, guest } = await createReadyLobby();
    signIn(hostOnly ? host.token : guest.token);

    expect((await call(roomCode)).status).toBe(status);
  });
}
