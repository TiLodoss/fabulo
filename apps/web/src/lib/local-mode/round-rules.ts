import type { RoundPhase } from "@fabulo/db";

// Pure rules of a round: no database, no clock.

/** Time left for requests sent right before the deadline to arrive. */
const GRACE_MS = 2_000;

export type RuleSubmission = {
  id: string;
  playerId: string;
  text: string;
  submittedAt: Date | null;
  votes: Array<{ voterId: string }>;
};

export type RuleRound = {
  number: number;
  phase: RoundPhase;
  phaseEndsAt: Date | null;
  submissions: RuleSubmission[];
};

export type NextStep =
  | { type: "VOTING" }
  | { type: "RESULTS"; winnerId: string | null }
  | { type: "NEXT_ROUND" }
  | { type: "FINISHED" };

/** Active players who have at least one submission to choose that is not their own. */
export function getVoterIds(submissions: RuleSubmission[], activePlayerIds: string[]): string[] {
  return activePlayerIds.filter((id) => submissions.some((entry) => entry.playerId !== id));
}

export function getVotedIds(submissions: RuleSubmission[]): string[] {
  return submissions.flatMap((submission) => submission.votes.map((vote) => vote.voterId));
}

export function getSubmittedIds(submissions: RuleSubmission[]): string[] {
  return submissions.filter((entry) => entry.submittedAt !== null).map((entry) => entry.playerId);
}

/** True at the deadline, or as soon as nobody is left to wait for. Never while paused. */
export function isPhaseOver(round: RuleRound, activePlayerIds: string[], now: Date): boolean {
  if (round.phaseEndsAt === null) {
    return false;
  }

  if (round.phase === "RESULTS") {
    return now >= round.phaseEndsAt;
  }

  if (now.getTime() >= round.phaseEndsAt.getTime() + GRACE_MS) {
    return true;
  }

  const [expected, done] =
    round.phase === "WRITING"
      ? [activePlayerIds, getSubmittedIds(round.submissions)]
      : [getVoterIds(round.submissions, activePlayerIds), getVotedIds(round.submissions)];

  return expected.every((id) => done.includes(id));
}

/** Winner first: most votes, then earliest submission, then lowest id. */
export function rankSubmissions<T extends RuleSubmission>(submissions: T[]): T[] {
  return [...submissions].sort(
    (a, b) =>
      b.votes.length - a.votes.length ||
      (a.submittedAt?.getTime() ?? 0) - (b.submittedAt?.getTime() ?? 0) ||
      (a.id < b.id ? -1 : 1),
  );
}

/** What follows the current phase once it is over. Drafts count unless they are blank. */
export function getNextStep(round: RuleRound, roundCount: number): NextStep {
  switch (round.phase) {
    case "WRITING": {
      const entries = round.submissions.filter((submission) => submission.text !== "");
      return entries.length > 1
        ? { type: "VOTING" }
        : { type: "RESULTS", winnerId: entries[0]?.id ?? null };
    }
    case "VOTING":
      return { type: "RESULTS", winnerId: rankSubmissions(round.submissions)[0]?.id ?? null };
    case "RESULTS":
      return round.number < roundCount ? { type: "NEXT_ROUND" } : { type: "FINISHED" };
  }
}
