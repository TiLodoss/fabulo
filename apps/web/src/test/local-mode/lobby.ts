import { prisma } from "@fabulo/db";
import type { LocalActor } from "@/lib/local-mode/actor";
import { setPlayerReady, startGame } from "@/lib/local-mode/lobby";
import { controlRound, saveSubmission } from "@/lib/local-mode/rounds";
import { claimLocalUsername, createLocalRoom } from "@/lib/local-mode/service";

export type Member = LocalActor & { token: string };

export type Lobby = { roomCode: string; host: Member; guest: Member };

type Session = Awaited<ReturnType<typeof createLocalRoom | typeof claimLocalUsername>>;

function toMember({ roomCode, player, token }: Session): Member {
  return { roomCode, actorPlayerId: player.id, actorRole: player.role, token };
}

export async function joinLobby(roomCode: string, username: string): Promise<Member> {
  return toMember(await claimLocalUsername({ roomCode, username }));
}

/** A room with its host and one ready guest: it can start. */
export async function createReadyLobby(): Promise<Lobby> {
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

/** A started game with its host and the given number of guests, in the writing phase of round 1. */
export async function createGame(
  guestCount: number,
  settings?: Parameters<typeof startGame>[1],
): Promise<{ roomCode: string; host: Member; guests: Member[] }> {
  const { roomCode, host, guest } = await createReadyLobby();
  const guests = [guest];

  while (guests.length < guestCount) {
    const member = await joinLobby(roomCode, `Guest ${guests.length + 1}`);
    await setPlayerReady(member, true);
    guests.push(member);
  }

  await startGame(host, settings);
  return { roomCode, host, guests };
}

/** Makes the current phase reach its deadline, `secondsAgo` seconds in the past. */
export async function reachDeadline(roomCode: string, secondsAgo = 3): Promise<void> {
  await prisma.round.updateMany({
    where: { room: { code: roomCode }, phaseEndsAt: { not: null } },
    data: { phaseEndsAt: new Date(Date.now() - secondsAgo * 1_000) },
  });
}

/**
 * Plays the game of a ready lobby to the end. Each round, the host alone writes the given text,
 * which wins without a vote; `null` leaves the round without a winner.
 */
export async function playRounds(host: Member, texts: Array<string | null>): Promise<void> {
  await startGame(host, { roundCount: texts.length });

  for (const [index, text] of texts.entries()) {
    const roundNumber = index + 1;
    if (text) {
      await saveSubmission(host, { roundNumber, text, final: true });
    }
    await controlRound(host, { action: "skip", roundNumber, phase: "WRITING" });
    await controlRound(host, { action: "skip", roundNumber, phase: "RESULTS" });
  }
}

/** A game of the host and one guest, played to the end (see playRounds). */
export async function playGame(
  texts: Array<string | null>,
): Promise<{ roomCode: string; host: Member; guests: Member[] }> {
  const { roomCode, host, guest } = await createReadyLobby();
  await playRounds(host, texts);
  return { roomCode, host, guests: [guest] };
}
