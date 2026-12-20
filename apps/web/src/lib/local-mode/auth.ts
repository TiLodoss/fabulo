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
    throw new LocalModeError("Aucune session locale.", 401, "LOCAL_SESSION_MISSING");
  }

  const session = await resolveLocalSession(token);

  if (!session) {
    throw new LocalModeError(
      "La session locale n’est pas valide ou a expiré.",
      401,
      "LOCAL_SESSION_INVALID",
    );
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
    throw new LocalModeError(
      "La session appartient à une autre salle.",
      403,
      "ROOM_SCOPE_MISMATCH",
    );
  }

  return session;
}

export function requireHostRole(session: AuthenticatedLocalSession): void {
  if (session.player.role !== "HOST") {
    throw new LocalModeError("Seul l’hôte peut faire cela.", 403, "FORBIDDEN_ROLE");
  }
}
