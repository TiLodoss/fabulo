import { prisma } from "@fabulo/db";
import { logger } from "@/lib/logger";
import { isOnline, isStale, needsHeartbeat, removeStalePlayers } from "./presence";
import { LocalModeError, isRoomAlive } from "./service";
import type { LocalModeRole } from "./token";

export const MIN_PLAYERS = 2;

/** Who performs the action, taken from the session and never from the request. */
export type LocalActor = {
  actorPlayerId: string;
  actorRole: LocalModeRole;
  roomCode: string;
};

type LobbyPlayer = {
  id: string;
  username: string;
  role: LocalModeRole;
  isReady: boolean;
  lastSeenAt: Date;
};

export type LocalRoomState = {
  roomCode: string;
  status: "OPEN" | "IN_PROGRESS";
  minPlayers: number;
  canStart: boolean;
  players: Array<{
    id: string;
    username: string;
    role: LocalModeRole;
    isReady: boolean;
    isOnline: boolean;
  }>;
};

/** The only definition of "can this lobby start", used by both the room state and the start. */
export function getStartBlocker(
  players: LobbyPlayer[],
  now: Date,
): "NOT_ENOUGH_PLAYERS" | "PLAYERS_NOT_READY" | null {
  const present = players.filter((player) => !isStale(player, now));

  if (present.length < MIN_PLAYERS) {
    return "NOT_ENOUGH_PLAYERS";
  }

  return present.every((player) => player.role === "HOST" || player.isReady)
    ? null
    : "PLAYERS_NOT_READY";
}

/** Loads the room after checking that the actor really belongs to it with the claimed role. */
async function loadActorRoom(db: Pick<typeof prisma, "room">, actor: LocalActor) {
  const room = await db.room.findUnique({
    where: { code: actor.roomCode },
    include: {
      players: {
        include: { sessions: { select: { role: true }, take: 1 } },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!room || !isRoomAlive(room)) {
    throw new LocalModeError("Room is unavailable.", 404, "ROOM_NOT_FOUND");
  }

  const players: LobbyPlayer[] = room.players.map(({ sessions, ...player }) => ({
    ...player,
    role: sessions[0]?.role ?? "PLAYER",
  }));
  const actorPlayer = players.find((player) => player.id === actor.actorPlayerId);

  if (!actorPlayer) {
    throw new LocalModeError("You are not in this room.", 403, "ROOM_SCOPE_MISMATCH");
  }

  if (actorPlayer.role !== actor.actorRole) {
    throw new LocalModeError("Your role does not match.", 403, "FORBIDDEN_ROLE");
  }

  return { id: room.id, code: room.code, status: room.status, players, actorPlayer };
}

function assertHost(actor: LocalActor): void {
  if (actor.actorRole !== "HOST") {
    throw new LocalModeError("Only the host can do this.", 403, "FORBIDDEN_ROLE");
  }
}

function gameAlreadyStarted(): LocalModeError {
  return new LocalModeError("The game has already started.", 409, "GAME_ALREADY_STARTED");
}

/** Also the heartbeat: reading the state marks the actor as seen. */
export async function getRoomState(actor: LocalActor): Promise<LocalRoomState> {
  const room = await loadActorRoom(prisma, actor);
  const now = new Date();

  if (needsHeartbeat(room.actorPlayer, now)) {
    // updateMany rather than update: the player may have been removed in the meantime.
    await prisma.player.updateMany({
      where: { id: room.actorPlayer.id },
      data: { lastSeenAt: now },
    });
    room.actorPlayer.lastSeenAt = now;
  }

  return {
    roomCode: room.code,
    status: room.status === "OPEN" ? "OPEN" : "IN_PROGRESS",
    minPlayers: MIN_PLAYERS,
    canStart: room.status === "OPEN" && getStartBlocker(room.players, now) === null,
    players: room.players.map((player) => ({
      id: player.id,
      username: player.username,
      role: player.role,
      isReady: player.isReady,
      isOnline: isOnline(player, now),
    })),
  };
}

export async function setPlayerReady(actor: LocalActor, ready: boolean): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const room = await loadActorRoom(tx, actor);

    if (room.status !== "OPEN") {
      throw gameAlreadyStarted();
    }

    await tx.player.update({ where: { id: actor.actorPlayerId }, data: { isReady: ready } });
  });
}

export async function startGame(actor: LocalActor): Promise<void> {
  assertHost(actor);

  await prisma.$transaction(async (tx) => {
    const room = await loadActorRoom(tx, actor);
    const now = new Date();

    // Conditional write: of several simultaneous starts, only one finds the room still open.
    const { count } = await tx.room.updateMany({
      where: { id: room.id, status: "OPEN" },
      data: { status: "IN_PROGRESS", startedAt: now },
    });

    if (count === 0) {
      throw gameAlreadyStarted();
    }

    // Throwing rolls the status back.
    const blocker = getStartBlocker(room.players, now);

    if (blocker === "NOT_ENOUGH_PLAYERS") {
      throw new LocalModeError(`At least ${MIN_PLAYERS} players are needed.`, 409, blocker);
    }

    if (blocker === "PLAYERS_NOT_READY") {
      throw new LocalModeError("Some players are not ready.", 409, blocker);
    }

    await removeStalePlayers(tx, room.id, now);
  });

  logger.info("Room started", { roomCode: actor.roomCode, actorPlayerId: actor.actorPlayerId });
}

export async function closeRoom(actor: LocalActor): Promise<void> {
  assertHost(actor);

  await prisma.$transaction(async (tx) => {
    const room = await loadActorRoom(tx, actor);
    const now = new Date();

    await tx.room.update({ where: { id: room.id }, data: { status: "CLOSED", closedAt: now } });
    await tx.localSession.updateMany({
      where: { roomId: room.id, revokedAt: null },
      data: { revokedAt: now },
    });
  });

  logger.info("Room closed", { roomCode: actor.roomCode, actorPlayerId: actor.actorPlayerId });
}

export async function leaveRoom(actor: LocalActor): Promise<void> {
  if (actor.actorRole === "HOST") {
    throw new LocalModeError(
      "The host cannot leave. Close the room instead.",
      409,
      "HOST_CANNOT_LEAVE",
    );
  }

  await prisma.$transaction(async (tx) => {
    const room = await loadActorRoom(tx, actor);

    if (room.status === "OPEN") {
      await tx.player.delete({ where: { id: actor.actorPlayerId } });
      return;
    }

    // Once the game has started the player is kept: their contributions belong to the story.
    await tx.localSession.updateMany({
      where: { playerId: actor.actorPlayerId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
