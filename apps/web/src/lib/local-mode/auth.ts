import { cookies } from "next/headers";
import { LOCAL_MODE_SESSION_COOKIE } from "./cookie";
import { normalizeRoomCode } from "./room-code";
import { LocalModeError, resolveLocalSession } from "./service";

export type AuthenticatedLocalSession = NonNullable<
  Awaited<ReturnType<typeof resolveLocalSession>>
>;

export async function readLocalModeCookieToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(LOCAL_MODE_SESSION_COOKIE)?.value;
}

export async function requireAuthenticatedLocalSession(): Promise<AuthenticatedLocalSession> {
  const token = await readLocalModeCookieToken();

  if (!token) {
    throw new LocalModeError("No local session cookie.", 401, "LOCAL_SESSION_MISSING");
  }

  const session = await resolveLocalSession(token);

  if (!session) {
    throw new LocalModeError("Local session is invalid or expired.", 401, "LOCAL_SESSION_INVALID");
  }

  return session;
}

export async function requireRoomScopedSession(
  expectedRoomCode: string,
): Promise<AuthenticatedLocalSession> {
  const session = await requireAuthenticatedLocalSession();

  if (session.roomCode !== normalizeRoomCode(expectedRoomCode)) {
    throw new LocalModeError("Session belongs to another room.", 403, "ROOM_SCOPE_MISMATCH");
  }

  return session;
}

export function requireHostRole(session: AuthenticatedLocalSession): void {
  if (session.player.role !== "HOST") {
    throw new LocalModeError("Only the host can do this.", 403, "FORBIDDEN_ROLE");
  }
}
