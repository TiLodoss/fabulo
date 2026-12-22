import { prisma, type RoundPhase } from "@fabulo/db";
import { logger } from "@/lib/logger";
import { assertHost, loadActorRoom, type ActorRoom, type LocalActor } from "./actor";
import {
  getNextStep,
  getSubmittedIds,
  getVotedIds,
  getVoterIds,
  isPhaseOver,
  rankSubmissions,
  type NextStep,
} from "./round-rules";
import { loadFinalStory, type FinalStory } from "@/lib/story/final-story";
import { isStoryHook } from "@/lib/story/hooks";
import { isStoryTheme, type StoryTheme } from "@/lib/story/themes";
import type { StoryPiece } from "@/lib/story/types";
import { LocalModeError } from "./service";

const RESULTS_SECONDS = 15;
export const MAX_TEXT_LENGTH = 500;

type Db = Pick<typeof prisma, "room" | "round" | "submission" | "vote" | "story">;

type Round = NonNullable<Awaited<ReturnType<typeof loadRound>>>;

type Game = { room: ActorRoom; round: Round | null };

export type GameState = {
  roundCount: number;
  /** Chosen by the host, if any. */
  storyTheme: StoryTheme | null;
  /** A key of STORY_HOOKS[storyTheme], if the host chose one. */
  storyHook: string | null;
  /** Winning pieces so far, including the current round once its results are known. */
  story: Array<{ roundNumber: number; text: string; author: string }>;
  /** Null once the game is finished. */
  round: RoundState | null;
  /** Once the game is finished: the generated story, completed progressively. */
  finalStory: FinalStory | null;
};

export type RoundState = {
  number: number;
  phase: RoundPhase;
  remainingMs: number;
  isPaused: boolean;
  /** Progress among the players still in the game. */
  submittedCount: number;
  expectedSubmissions: number;
  votedCount: number;
  expectedVotes: number;
  mySubmission: { text: string; isFinal: boolean } | null;
  /** Id of the submission I voted for. */
  myVote: string | null;
  canVote: boolean;
  /** Empty while WRITING. Anonymous while VOTING. Ranked, winner first, in RESULTS. */
  submissions: Array<{
    id: string;
    text: string;
    isMine: boolean;
    author: string | null;
    voteCount: number | null;
    isWinner: boolean;
  }>;
};

function loadRound(db: Db, roomId: string) {
  return db.round.findFirst({
    where: { roomId },
    orderBy: { number: "desc" },
    include: { submissions: { include: { votes: { select: { voterId: true } } } } },
  });
}

async function loadGame(db: Db, actor: LocalActor): Promise<Game> {
  const room = await loadActorRoom(db, actor);
  return { room, round: room.status === "OPEN" ? null : await loadRound(db, room.id) };
}

function getActivePlayerIds(room: ActorRoom): string[] {
  return room.players.filter((player) => player.isActive).map((player) => player.id);
}

function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1_000);
}

export async function createRound(
  db: Db,
  room: { id: string; writingSeconds: number },
  number: number,
  now: Date,
): Promise<void> {
  await db.round.create({
    data: { roomId: room.id, number, phaseEndsAt: addSeconds(now, room.writingSeconds) },
  });
}

/** Loads the game after ending its current phase if it is over. */
export async function syncGame(actor: LocalActor): Promise<Game> {
  const game = await loadGame(prisma, actor);

  if (!isOver(game, new Date())) {
    return game;
  }

  await prisma.$transaction(async (tx) => {
    // Loaded again: another request may have ended the phase in the meantime.
    const { room, round } = await loadGame(tx, actor);
    const now = new Date();

    if (round && isOver({ room, round }, now)) {
      await endPhase(tx, room, round, now);
    }
  });

  return loadGame(prisma, actor);
}

function isOver({ room, round }: Game, now: Date): boolean {
  return round !== null && isPhaseOver(round, getActivePlayerIds(room), now);
}

function getPhaseData(step: NextStep, room: ActorRoom, now: Date) {
  switch (step.type) {
    case "VOTING":
      return { phase: step.type, phaseEndsAt: addSeconds(now, room.votingSeconds) };
    case "RESULTS":
      return {
        phase: step.type,
        phaseEndsAt: addSeconds(now, RESULTS_SECONDS),
        winningSubmissionId: step.winnerId,
      };
    default:
      return { phaseEndsAt: null };
  }
}

async function endPhase(db: Db, room: ActorRoom, round: Round, now: Date): Promise<void> {
  const step = getNextStep(round, room.roundCount);

  // Conditional write: only one request can end a given phase.
  const { count } = await db.round.updateMany({
    where: {
      id: round.id,
      phase: round.phase,
      phaseEndsAt: round.phaseEndsAt,
      pausedRemainingMs: round.pausedRemainingMs,
    },
    data: { pausedRemainingMs: null, ...getPhaseData(step, room, now) },
  });

  if (count === 0) {
    return;
  }

  if (round.phase === "WRITING") {
    await db.submission.deleteMany({ where: { roundId: round.id, text: "" } });
    await db.submission.updateMany({
      where: { roundId: round.id, submittedAt: null },
      data: { submittedAt: now },
    });
  }

  if (step.type === "NEXT_ROUND") {
    await createRound(db, room, round.number + 1, now);
  }

  if (step.type === "FINISHED") {
    await db.room.update({ where: { id: room.id }, data: { status: "FINISHED" } });
    // The story is generated from what is stored here, by the next state reads. Without any
    // winning piece there is nothing to generate.
    const pieces = await loadWinningPieces(db, room.id);
    await db.story.create({
      data: {
        roomId: room.id,
        input: JSON.stringify(pieces),
        ...(pieces.length === 0 && { status: "DONE", finishedAt: now }),
      },
    });
  }
}

/** The winning pieces so far, in round order. */
async function loadWinningPieces(db: Pick<Db, "round">, roomId: string): Promise<StoryPiece[]> {
  const rounds = await db.round.findMany({
    where: { roomId, winningSubmissionId: { not: null } },
    orderBy: { number: "asc" },
    select: {
      number: true,
      winningSubmission: {
        select: { id: true, text: true, player: { select: { username: true } } },
      },
    },
  });

  return rounds.flatMap(({ number, winningSubmission: winner }) =>
    winner
      ? [
          {
            roundNumber: number,
            submissionId: winner.id,
            author: winner.player.username,
            text: winner.text,
          },
        ]
      : [],
  );
}

/**
 * Loads the round a request was made for. Refuses a request that arrives after its phase, even if
 * no state read has ended that phase yet, so nothing can land in a later phase or round.
 */
async function loadExpectedRound(
  db: Db,
  actor: LocalActor,
  expected: { roundNumber: number; phase: RoundPhase },
): Promise<{ room: ActorRoom; round: Round }> {
  const { room, round } = await loadGame(db, actor);

  if (
    !round ||
    room.status !== "IN_PROGRESS" ||
    round.number !== expected.roundNumber ||
    round.phase !== expected.phase ||
    isOver({ room, round }, new Date())
  ) {
    throw new LocalModeError("Cette phase de la partie est terminée.", 409, "WRONG_PHASE");
  }

  return { room, round };
}

function assertRunning(round: Round): void {
  if (round.phaseEndsAt === null) {
    throw new LocalModeError("La partie est en pause.", 409, "GAME_PAUSED");
  }
}

export async function saveSubmission(
  actor: LocalActor,
  input: { roundNumber: number; text: string; final: boolean },
): Promise<void> {
  const text = input.text.trim();

  if (text.length > MAX_TEXT_LENGTH) {
    throw new LocalModeError(
      `Le texte ne peut pas dépasser ${MAX_TEXT_LENGTH} caractères.`,
      400,
      "INVALID_TEXT",
    );
  }

  if (input.final && !text) {
    throw new LocalModeError("Écris quelque chose avant d’envoyer.", 400, "INVALID_TEXT");
  }

  await prisma.$transaction(async (tx) => {
    const { round } = await loadExpectedRound(tx, actor, {
      roundNumber: input.roundNumber,
      phase: "WRITING",
    });
    const current = round.submissions.find((entry) => entry.playerId === actor.actorPlayerId);

    if (current?.submittedAt) {
      if (current.text === text) {
        return;
      }
      throw new LocalModeError("Ton texte est déjà envoyé.", 409, "ALREADY_SUBMITTED");
    }

    assertRunning(round);

    const data = { text, submittedAt: input.final ? new Date() : null };
    await tx.submission.upsert({
      where: { roundId_playerId: { roundId: round.id, playerId: actor.actorPlayerId } },
      create: { ...data, roundId: round.id, playerId: actor.actorPlayerId },
      update: data,
    });
  });
}

export async function castVote(
  actor: LocalActor,
  input: { roundNumber: number; submissionId: string },
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { round } = await loadExpectedRound(tx, actor, {
      roundNumber: input.roundNumber,
      phase: "VOTING",
    });
    const submission = round.submissions.find((entry) => entry.id === input.submissionId);

    if (!submission) {
      throw new LocalModeError("Ce texte n’existe pas.", 404, "SUBMISSION_NOT_FOUND");
    }

    if (submission.playerId === actor.actorPlayerId) {
      throw new LocalModeError("Tu ne peux pas voter pour ton propre texte.", 409, "SELF_VOTE");
    }

    const myVote = getVote(round, actor.actorPlayerId);

    if (myVote) {
      if (myVote === submission.id) {
        return;
      }
      throw new LocalModeError("Tu as déjà voté.", 409, "ALREADY_VOTED");
    }

    assertRunning(round);

    await tx.vote.create({
      data: { roundId: round.id, voterId: actor.actorPlayerId, submissionId: submission.id },
    });
  });
}

export async function controlRound(
  actor: LocalActor,
  input: { action: "pause" | "resume" | "skip"; roundNumber: number; phase: RoundPhase },
): Promise<void> {
  assertHost(actor);

  const changed = await prisma.$transaction(async (tx) => {
    const { room, round } = await loadExpectedRound(tx, actor, input);
    const now = new Date();

    if (input.action === "skip") {
      await endPhase(tx, room, round, now);
      return true;
    }

    if (input.action === "pause" && round.phaseEndsAt) {
      const remainingMs = Math.max(0, round.phaseEndsAt.getTime() - now.getTime());
      await tx.round.update({
        where: { id: round.id },
        data: { phaseEndsAt: null, pausedRemainingMs: remainingMs },
      });
      return true;
    }

    if (input.action === "resume" && round.pausedRemainingMs !== null) {
      await tx.round.update({
        where: { id: round.id },
        data: {
          phaseEndsAt: new Date(now.getTime() + round.pausedRemainingMs),
          pausedRemainingMs: null,
        },
      });
      return true;
    }

    // Already paused or running: nothing to do.
    return false;
  });

  if (changed) {
    logger.info("Round controlled", {
      roomCode: actor.roomCode,
      actorPlayerId: actor.actorPlayerId,
      ...input,
    });
  }
}

function getVote(round: Round, playerId: string): string | null {
  return (
    round.submissions.find((entry) => entry.votes.some((vote) => vote.voterId === playerId))?.id ??
    null
  );
}

export async function toGameState({ room, round }: Game, now: Date): Promise<GameState | null> {
  if (!round) {
    return null;
  }

  const isFinished = room.status === "FINISHED";
  const pieces = await loadWinningPieces(prisma, room.id);
  const storyTheme = isStoryTheme(room.storyTheme) ? room.storyTheme : null;

  return {
    roundCount: room.roundCount,
    storyTheme,
    // A key removed in a later version drops the hook, and the game goes on.
    storyHook: isStoryHook(storyTheme, room.storyHook) ? room.storyHook : null,
    story: pieces.map(({ roundNumber, text, author }) => ({ roundNumber, text, author })),
    round: isFinished ? null : toRoundState(room, round, now),
    finalStory: isFinished ? await loadFinalStory(room, room.actorPlayer.role === "HOST") : null,
  };
}

function toRoundState(room: ActorRoom, round: Round, now: Date): RoundState {
  const usernames = new Map(room.players.map((player) => [player.id, player.username]));
  const getAuthor = (playerId: string) => usernames.get(playerId) ?? "";
  const me = room.actorPlayer.id;
  const { phase, submissions } = round;
  const activeIds = getActivePlayerIds(room);
  const submittedIds = getSubmittedIds(submissions);
  const voterIds = phase === "WRITING" ? [] : getVoterIds(submissions, activeIds);
  const votedIds = getVotedIds(submissions);
  const mySubmission = submissions.find((entry) => entry.playerId === me);
  const myVote = getVote(round, me);
  const isPaused = round.phaseEndsAt === null;
  const isRevealed = phase === "RESULTS";

  // Sorted by text during the vote: any other order could hint at who wrote what, or when.
  const visible =
    phase === "WRITING"
      ? []
      : isRevealed
        ? rankSubmissions(submissions)
        : [...submissions].sort((a, b) => (a.text + a.id < b.text + b.id ? -1 : 1));

  return {
    number: round.number,
    phase,
    remainingMs: round.phaseEndsAt
      ? Math.max(0, round.phaseEndsAt.getTime() - now.getTime())
      : (round.pausedRemainingMs ?? 0),
    isPaused,
    submittedCount: activeIds.filter((id) => submittedIds.includes(id)).length,
    expectedSubmissions: activeIds.length,
    votedCount: voterIds.filter((id) => votedIds.includes(id)).length,
    expectedVotes: voterIds.length,
    mySubmission: mySubmission
      ? { text: mySubmission.text, isFinal: mySubmission.submittedAt !== null }
      : null,
    myVote,
    canVote: phase === "VOTING" && !isPaused && !myVote && voterIds.includes(me),
    submissions: visible.map((entry) => ({
      id: entry.id,
      text: entry.text,
      isMine: entry.playerId === me,
      author: isRevealed ? getAuthor(entry.playerId) : null,
      voteCount: isRevealed ? entry.votes.length : null,
      isWinner: isRevealed && entry.id === round.winningSubmissionId,
    })),
  };
}
