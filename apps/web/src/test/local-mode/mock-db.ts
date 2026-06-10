type RoomStatus = "OPEN" | "CLOSED" | "EXPIRED";
type SessionRole = "HOST" | "PLAYER";

type RoomRecord = {
  id: string;
  code: string;
  status: RoomStatus;
  expiresAt: Date;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type PlayerRecord = {
  id: string;
  roomId: string;
  username: string;
  usernameNormalized: string;
  createdAt: Date;
};

type SessionRecord = {
  id: string;
  roomId: string;
  playerId: string;
  role: SessionRole;
  tokenId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
};

function prismaUniqueError(): Error & { code: string } {
  const error = new Error("Unique constraint failed") as Error & { code: string };
  error.code = "P2002";
  return error;
}

function matchesExpiry(value: Date, condition: { lte: Date } | undefined): boolean {
  if (!condition) {
    return true;
  }

  return value <= condition.lte;
}

export function createMockDb() {
  let idCounter = 0;
  const rooms: RoomRecord[] = [];
  const players: PlayerRecord[] = [];
  const sessions: SessionRecord[] = [];

  function nextId(prefix: string): string {
    idCounter += 1;
    return `${prefix}-${idCounter}`;
  }

  const db = {
    room: {
      create: async ({ data }: any) => {
        const duplicate = rooms.some((room) => room.code === data.code);
        if (duplicate) {
          throw prismaUniqueError();
        }

        const now = new Date();
        const room: RoomRecord = {
          id: nextId("room"),
          code: data.code,
          status: data.status,
          expiresAt: data.expiresAt,
          closedAt: null,
          createdAt: now,
          updatedAt: now,
        };

        rooms.push(room);
        return room;
      },
      findUnique: async ({ where, select }: any) => {
        const room = rooms.find((entry) => entry.code === where.code);
        if (!room) {
          return null;
        }

        if (!select) {
          return room;
        }

        const result: Record<string, unknown> = {};

        if (select.id) {
          result.id = room.id;
        }
        if (select.code) {
          result.code = room.code;
        }
        if (select.status) {
          result.status = room.status;
        }
        if (select.expiresAt) {
          result.expiresAt = room.expiresAt;
        }
        if (select.players) {
          const roomPlayers = players
            .filter((player) => player.roomId === room.id)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
            .map((player) => ({ id: player.id, username: player.username }));

          result.players = roomPlayers;
        }

        return result;
      },
      findMany: async ({ where, select }: any) => {
        const filtered = rooms.filter((room) => {
          if (!where?.OR) {
            return true;
          }

          const hasInactiveStatus = where.OR.some(
            (condition: any) => condition.status?.not && room.status !== condition.status.not,
          );
          const hasExpired = where.OR.some(
            (condition: any) => condition.expiresAt?.lte && room.expiresAt <= condition.expiresAt.lte,
          );

          return hasInactiveStatus || hasExpired;
        });

        if (select?.id) {
          return filtered.map((room) => ({ id: room.id }));
        }

        return filtered;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;

        for (const room of rooms) {
          const statusMatches = !where?.status || room.status === where.status;
          const expiryMatches = matchesExpiry(room.expiresAt, where?.expiresAt);

          if (statusMatches && expiryMatches) {
            room.status = data.status;
            room.closedAt = data.closedAt;
            room.updatedAt = new Date();
            count += 1;
          }
        }

        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;

        for (let index = rooms.length - 1; index >= 0; index -= 1) {
          const room = rooms[index];
          if (!room) {
            continue;
          }

          const isInactive = where?.status?.not ? room.status !== where.status.not : true;
          const closedAtMatches = where?.closedAt?.lte
            ? room.closedAt !== null && room.closedAt <= where.closedAt.lte
            : true;

          if (isInactive && closedAtMatches) {
            rooms.splice(index, 1);
            count += 1;
          }
        }

        return { count };
      },
    },
    player: {
      create: async ({ data }: any) => {
        const duplicate = players.some(
          (player) =>
            player.roomId === data.roomId && player.usernameNormalized === data.usernameNormalized,
        );

        if (duplicate) {
          throw prismaUniqueError();
        }

        const player: PlayerRecord = {
          id: nextId("player"),
          roomId: data.roomId,
          username: data.username,
          usernameNormalized: data.usernameNormalized,
          createdAt: new Date(),
        };

        players.push(player);
        return player;
      },
    },
    localSession: {
      create: async ({ data }: any) => {
        const duplicate = sessions.some((session) => session.tokenId === data.tokenId);

        if (duplicate) {
          throw prismaUniqueError();
        }

        const session: SessionRecord = {
          id: nextId("session"),
          roomId: data.roomId,
          playerId: data.playerId,
          role: data.role,
          tokenId: data.tokenId,
          expiresAt: data.expiresAt,
          revokedAt: null,
          createdAt: new Date(),
        };

        sessions.push(session);
        return session;
      },
      updateMany: async ({ where, data }: any) => {
        const roomIds = new Set(where?.OR?.[1]?.roomId?.in ?? []);
        let count = 0;

        for (const session of sessions) {
          const isRevokedFilter = where?.revokedAt === null ? session.revokedAt === null : true;
          const isExpired = where?.OR?.[0]?.expiresAt?.lte
            ? session.expiresAt <= where.OR[0].expiresAt.lte
            : false;
          const isInactiveRoom = roomIds.has(session.roomId);

          if (isRevokedFilter && (isExpired || isInactiveRoom)) {
            session.revokedAt = data.revokedAt;
            count += 1;
          }
        }

        return { count };
      },
      findUnique: async ({ where, select }: any) => {
        const session = sessions.find((entry) => entry.tokenId === where.tokenId);

        if (!session) {
          return null;
        }

        const player = players.find((entry) => entry.id === session.playerId);
        const room = rooms.find((entry) => entry.id === session.roomId);

        if (!player || !room) {
          return null;
        }

        if (!select) {
          return session;
        }

        return {
          tokenId: session.tokenId,
          roomId: session.roomId,
          playerId: session.playerId,
          role: session.role,
          expiresAt: session.expiresAt,
          revokedAt: session.revokedAt,
          player: {
            id: player.id,
            username: player.username,
          },
          room: {
            code: room.code,
            status: room.status,
            expiresAt: room.expiresAt,
          },
        };
      },
    },
    $transaction: async (fn: any) => fn(db),
  };

  return db;
}
