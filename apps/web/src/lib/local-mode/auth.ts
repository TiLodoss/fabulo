import { cookies } from "next/headers";
import type { LocalActor } from "./actor";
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

/** The trusted actor to pass to the service functions. */
export function toActor(session: AuthenticatedLocalSession): LocalActor {
  return {
    actorPlayerId: session.player.id,
    actorRole: session.player.role,
    roomCode: session.roomCode,
  };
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
