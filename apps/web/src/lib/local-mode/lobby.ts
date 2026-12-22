import { prisma } from "@fabulo/db";
import { logger } from "@/lib/logger";
import type { StoryTheme } from "@/lib/story/themes";
import { assertHost, loadActorRoom, type LocalActor, type RoomPlayer } from "./actor";
import { isOnline, isStale, needsHeartbeat, removeStalePlayers } from "./presence";
import { createRound, syncGame, toGameState, type GameState } from "./rounds";
import { LocalModeError, type AliveRoomStatus } from "./service";
import type { LocalModeRole } from "./token";

export const MIN_PLAYERS = 2;

export type LocalRoomState = {
  roomCode: string;
  status: AliveRoomStatus;
  minPlayers: number;
  canStart: boolean;
  players: Array<{
    id: string;
    username: string;
    role: LocalModeRole;
    isReady: boolean;
    isOnline: boolean;
  }>;
  /** Null in the lobby. */
  game: GameState | null;
};

/** Absent values fall back to the defaults of the database schema. */
export type GameSettings = {
  roundCount?: number;
  writingSeconds?: number;
  votingSeconds?: number;
  /** Null for a story without a theme. */
  storyTheme?: StoryTheme | null;
  /** A key of STORY_HOOKS[storyTheme], or null for a story without a hook. */
  storyHook?: string | null;
};

/** The only definition of "can this lobby start", used by both the room state and the start. */
export function getStartBlocker(
  players: RoomPlayer[],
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

function gameAlreadyStarted(): LocalModeError {
  return new LocalModeError("La partie a déjà commencé.", 409, "GAME_ALREADY_STARTED");
}

/**
 * Reading the state also marks the actor as seen and moves the game forward when a phase is over:
 * there is no background job.
 */
export async function getRoomState(actor: LocalActor): Promise<LocalRoomState> {
  const game = await syncGame(actor);
  const { room } = game;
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
    status: room.status,
    minPlayers: MIN_PLAYERS,
    canStart: room.status === "OPEN" && getStartBlocker(room.players, now) === null,
    players: room.players.map((player) => ({
      id: player.id,
      username: player.username,
      role: player.role,
      isReady: player.isReady,
      isOnline: player.isActive && isOnline(player, now),
    })),
    game: await toGameState(game, now),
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

export async function startGame(actor: LocalActor, settings: GameSettings = {}): Promise<void> {
  assertHost(actor);

  await prisma.$transaction(async (tx) => {
    const room = await loadActorRoom(tx, actor);
    const now = new Date();

    // Conditional write: of several simultaneous starts, only one finds the room still open.
    const { count } = await tx.room.updateMany({
      where: { id: room.id, status: "OPEN" },
      data: { status: "IN_PROGRESS", startedAt: now, ...settings },
    });

    if (count === 0) {
      throw gameAlreadyStarted();
    }

    // Throwing rolls the status back.
    const blocker = getStartBlocker(room.players, now);

    if (blocker === "NOT_ENOUGH_PLAYERS") {
      throw new LocalModeError(`Il faut au moins ${MIN_PLAYERS} joueurs.`, 409, blocker);
    }

    if (blocker === "PLAYERS_NOT_READY") {
      throw new LocalModeError("Certains joueurs ne sont pas prêts.", 409, blocker);
    }

    await removeStalePlayers(tx, room.id, now);
    const writingSeconds = settings.writingSeconds ?? room.writingSeconds;
    await createRound(tx, { id: room.id, writingSeconds }, 1, now);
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
      "L’hôte ne peut pas quitter la salle. Ferme-la plutôt.",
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
