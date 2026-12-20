import { prisma, type RoomStatus } from "@fabulo/db";
import { removeStalePlayers } from "./presence";
import { generateRoomCode, normalizeRoomCode } from "./room-code";
import { localModeConfig } from "./config";
import { issueLocalModeToken, verifyLocalModeToken } from "./token";
import { isValidUsername, normalizeUsername, sanitizeUsername } from "./usernames";

type DbClient = typeof prisma;

export type AliveRoomStatus = Exclude<RoomStatus, "CLOSED" | "EXPIRED">;

// A finished room stays alive so that its players can read the story.
const ALIVE_STATUSES: RoomStatus[] = ["OPEN", "IN_PROGRESS", "FINISHED"];

export function isRoomAlive<T extends { status: RoomStatus; expiresAt: Date }>(
  room: T,
): room is T & { status: AliveRoomStatus } {
  return ALIVE_STATUSES.includes(room.status) && room.expiresAt > new Date();
}

function addMinutes(value: Date, minutes: number): Date {
  return new Date(value.getTime() + minutes * 60 * 1000);
}

function isUniqueError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  return "code" in error && error.code === "P2002";
}

export class LocalModeError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
  }
}

export async function cleanupExpiredLocalModeData(db: DbClient = prisma): Promise<void> {
  const now = new Date();
  const staleCutoff = addMinutes(now, -24 * 60);

  await db.$transaction(async (tx) => {
    await tx.room.updateMany({
      where: {
        status: { in: ALIVE_STATUSES },
        expiresAt: { lte: now },
      },
      data: {
        status: "EXPIRED",
        closedAt: now,
      },
    });

    const inactiveRooms = await tx.room.findMany({
      where: {
        OR: [{ status: { notIn: ALIVE_STATUSES } }, { expiresAt: { lte: now } }],
      },
      select: { id: true },
    });

    const inactiveRoomIds = inactiveRooms.map((room) => room.id);

    await tx.localSession.updateMany({
      where: {
        revokedAt: null,
        OR: [{ expiresAt: { lte: now } }, { roomId: { in: inactiveRoomIds } }],
      },
      data: {
        revokedAt: now,
      },
    });

    await tx.room.deleteMany({
      where: {
        status: { notIn: ALIVE_STATUSES },
        closedAt: { lte: staleCutoff },
      },
    });
  });
}

export async function createLocalRoom(
  input: { username: string },
  db: DbClient = prisma,
): Promise<{
  roomCode: string;
  roomExpiresAt: Date;
  sessionExpiresAt: Date;
  token: string;
  player: {
    id: string;
    username: string;
    role: "HOST";
  };
}> {
  const username = sanitizeUsername(input.username);

  if (!isValidUsername(username)) {
    throw new LocalModeError(
      "Le nom de joueur doit compter entre 2 et 24 caractères.",
      400,
      "INVALID_USERNAME",
    );
  }

  await cleanupExpiredLocalModeData(db);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const now = new Date();
    const roomCode = generateRoomCode();
    const roomExpiresAt = addMinutes(now, localModeConfig.roomTtlMinutes);
    const maxSessionExpiration = addMinutes(now, localModeConfig.sessionTtlMinutes);
    const sessionExpiresAt =
      roomExpiresAt < maxSessionExpiration ? roomExpiresAt : maxSessionExpiration;

    try {
      const result = await db.$transaction(async (tx) => {
        const room = await tx.room.create({
          data: {
            code: roomCode,
            status: "OPEN",
            expiresAt: roomExpiresAt,
          },
        });

        const player = await tx.player.create({
          data: {
            roomId: room.id,
            username,
            usernameNormalized: normalizeUsername(username),
          },
        });

        const issued = issueLocalModeToken({
          roomId: room.id,
          playerId: player.id,
          role: "HOST",
          expiresAt: sessionExpiresAt,
        });

        await tx.localSession.create({
          data: {
            roomId: room.id,
            playerId: player.id,
            role: "HOST",
            tokenId: issued.tokenId,
            expiresAt: sessionExpiresAt,
          },
        });

        return {
          room,
          player,
          token: issued.token,
        };
      });

      return {
        roomCode: result.room.code,
        roomExpiresAt,
        sessionExpiresAt,
        token: result.token,
        player: {
          id: result.player.id,
          username: result.player.username,
          role: "HOST",
        },
      };
    } catch (error) {
      if (isUniqueError(error)) {
        continue;
      }

      throw error;
    }
  }

  throw new LocalModeError(
    "Impossible d’attribuer un code de salle unique. Réessaie.",
    503,
    "ROOM_CODE_RETRY_LIMIT",
  );
}

export async function claimLocalUsername(
  input: { roomCode: string; username: string },
  db: DbClient = prisma,
): Promise<{
  roomCode: string;
  roomExpiresAt: Date;
  sessionExpiresAt: Date;
  token: string;
  player: {
    id: string;
    username: string;
    role: "PLAYER";
  };
}> {
  const roomCode = normalizeRoomCode(input.roomCode);
  const username = sanitizeUsername(input.username);

  if (!isValidUsername(username)) {
    throw new LocalModeError(
      "Le nom de joueur doit compter entre 2 et 24 caractères.",
      400,
      "INVALID_USERNAME",
    );
  }

  await cleanupExpiredLocalModeData(db);

  try {
    // The room is checked in the same transaction as the insert, so nobody can slip into a game
    // that is being started.
    const result = await db.$transaction(async (tx) => {
      const now = new Date();

      const room = await tx.room.findUnique({
        where: { code: roomCode },
        select: { id: true, code: true, status: true, expiresAt: true },
      });

      if (!room || !isRoomAlive(room)) {
        throw new LocalModeError("Cette salle n’est pas disponible.", 404, "ROOM_NOT_FOUND");
      }

      if (room.status !== "OPEN") {
        throw new LocalModeError("La partie a déjà commencé.", 409, "GAME_ALREADY_STARTED");
      }

      await removeStalePlayers(tx, room.id, now);

      const maxSessionExpiration = addMinutes(now, localModeConfig.sessionTtlMinutes);
      const sessionExpiresAt =
        room.expiresAt < maxSessionExpiration ? room.expiresAt : maxSessionExpiration;

      const player = await tx.player.create({
        data: {
          roomId: room.id,
          username,
          usernameNormalized: normalizeUsername(username),
        },
      });

      const issued = issueLocalModeToken({
        roomId: room.id,
        playerId: player.id,
        role: "PLAYER",
        expiresAt: sessionExpiresAt,
      });

      await tx.localSession.create({
        data: {
          roomId: room.id,
          playerId: player.id,
          role: "PLAYER",
          tokenId: issued.tokenId,
          expiresAt: sessionExpiresAt,
        },
      });

      return {
        room,
        player,
        sessionExpiresAt,
        token: issued.token,
      };
    });

    return {
      roomCode: result.room.code,
      roomExpiresAt: result.room.expiresAt,
      sessionExpiresAt: result.sessionExpiresAt,
      token: result.token,
      player: {
        id: result.player.id,
        username: result.player.username,
        role: "PLAYER",
      },
    };
  } catch (error) {
    if (isUniqueError(error)) {
      throw new LocalModeError("Ce nom est déjà pris dans cette salle.", 409, "USERNAME_TAKEN");
    }

    throw error;
  }
}

export async function resolveLocalSession(
  token: string,
  db: DbClient = prisma,
): Promise<{
  roomCode: string;
  player: { id: string; username: string; role: "HOST" | "PLAYER" };
  expiresAt: Date;
} | null> {
  const claims = verifyLocalModeToken(token);

  if (!claims) {
    return null;
  }

  const session = await db.localSession.findUnique({
    where: { tokenId: claims.sid },
    select: {
      tokenId: true,
      roomId: true,
      playerId: true,
      role: true,
      expiresAt: true,
      revokedAt: true,
      player: {
        select: {
          id: true,
          username: true,
        },
      },
      room: {
        select: {
          code: true,
          status: true,
          expiresAt: true,
        },
      },
    },
  });

  const now = new Date();

  if (!session) {
    return null;
  }

  if (
    session.roomId !== claims.rid ||
    session.playerId !== claims.pid ||
    session.role !== claims.role ||
    session.expiresAt <= now ||
    session.revokedAt !== null ||
    !isRoomAlive(session.room)
  ) {
    return null;
  }

  return {
    roomCode: session.room.code,
    player: {
      id: session.player.id,
      username: session.player.username,
      role: session.role,
    },
    expiresAt: session.expiresAt,
  };
}
