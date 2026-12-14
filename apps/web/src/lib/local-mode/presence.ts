import type { prisma } from "@fabulo/db";

const ONLINE_MS = 15_000;
const STALE_MS = 2 * 60_000;
const HEARTBEAT_INTERVAL_MS = 5_000;

type Seen = { lastSeenAt: Date };

export function isOnline(player: Seen, now: Date): boolean {
  return now.getTime() - player.lastSeenAt.getTime() <= ONLINE_MS;
}

/** Avoids a database write on every poll. */
export function needsHeartbeat(player: Seen, now: Date): boolean {
  return now.getTime() - player.lastSeenAt.getTime() > HEARTBEAT_INTERVAL_MS;
}

/** A lobby player gone for too long: no longer counted, and removed on the next claim or start. */
export function isStale(player: Seen & { role: "HOST" | "PLAYER" }, now: Date): boolean {
  return player.role !== "HOST" && player.lastSeenAt < staleCutoff(now);
}

export async function removeStalePlayers(
  db: Pick<typeof prisma, "player">,
  roomId: string,
  now: Date,
): Promise<void> {
  await db.player.deleteMany({
    where: { roomId, lastSeenAt: { lt: staleCutoff(now) }, sessions: { none: { role: "HOST" } } },
  });
}

function staleCutoff(now: Date): Date {
  return new Date(now.getTime() - STALE_MS);
}
