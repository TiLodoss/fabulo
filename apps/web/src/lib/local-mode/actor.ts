import type { prisma } from "@fabulo/db";
import { LocalModeError, isRoomAlive } from "./service";
import type { LocalModeRole } from "./token";

/** Who performs the action, taken from the session and never from the request. */
export type LocalActor = {
  actorPlayerId: string;
  actorRole: LocalModeRole;
  roomCode: string;
};

export type RoomPlayer = {
  id: string;
  username: string;
  role: LocalModeRole;
  isReady: boolean;
  lastSeenAt: Date;
  /** False once the player has left a started game. */
  isActive: boolean;
};

export type ActorRoom = Awaited<ReturnType<typeof loadActorRoom>>;

/** Loads the room after checking that the actor really belongs to it with the claimed role. */
export async function loadActorRoom(db: Pick<typeof prisma, "room">, actor: LocalActor) {
  const room = await db.room.findUnique({
    where: { code: actor.roomCode },
    include: {
      players: {
        include: { sessions: { select: { role: true, revokedAt: true, expiresAt: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!room || !isRoomAlive(room)) {
    throw new LocalModeError("Cette salle n’est pas disponible.", 404, "ROOM_NOT_FOUND");
  }

  const now = new Date();
  const players: RoomPlayer[] = room.players.map(({ sessions, ...player }) => ({
    ...player,
    role: sessions[0]?.role ?? "PLAYER",
    isActive: sessions.some((session) => session.revokedAt === null && session.expiresAt > now),
  }));
  const actorPlayer = players.find((player) => player.id === actor.actorPlayerId);

  if (!actorPlayer) {
    throw new LocalModeError("Tu n’es pas dans cette salle.", 403, "ROOM_SCOPE_MISMATCH");
  }

  if (actorPlayer.role !== actor.actorRole) {
    throw new LocalModeError("Ton rôle ne correspond pas.", 403, "FORBIDDEN_ROLE");
  }

  return { ...room, players, actorPlayer };
}

export function assertHost(actor: LocalActor): void {
  if (actor.actorRole !== "HOST") {
    throw new LocalModeError("Seul l’hôte peut faire cela.", 403, "FORBIDDEN_ROLE");
  }
}
