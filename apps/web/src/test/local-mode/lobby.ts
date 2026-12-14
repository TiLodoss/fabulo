import { prisma } from "@fabulo/db";
import { setPlayerReady, type LocalActor } from "@/lib/local-mode/lobby";
import { claimLocalUsername, createLocalRoom } from "@/lib/local-mode/service";

export type Member = LocalActor & { token: string };

type Session = Awaited<ReturnType<typeof createLocalRoom | typeof claimLocalUsername>>;

function toMember({ roomCode, player, token }: Session): Member {
  return { roomCode, actorPlayerId: player.id, actorRole: player.role, token };
}

export async function joinLobby(roomCode: string, username: string): Promise<Member> {
  return toMember(await claimLocalUsername({ roomCode, username }));
}

/** A room with its host and one ready guest: it can start. */
export async function createReadyLobby(): Promise<{
  roomCode: string;
  host: Member;
  guest: Member;
}> {
  const host = toMember(await createLocalRoom({ username: "Captain" }));
  const guest = await joinLobby(host.roomCode, "Nova");
  await setPlayerReady(guest, true);

  return { roomCode: host.roomCode, host, guest };
}

export async function setLastSeen(member: Member, secondsAgo: number): Promise<Date> {
  const lastSeenAt = new Date(Date.now() - secondsAgo * 1_000);
  await prisma.player.update({ where: { id: member.actorPlayerId }, data: { lastSeenAt } });
  return lastSeenAt;
}
