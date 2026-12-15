import { describe, expect, it } from "vitest";
import {
  getNextStep,
  getVoterIds,
  isPhaseOver,
  rankSubmissions,
  type RuleRound,
  type RuleSubmission,
} from "./round-rules";

const NOW = new Date("2026-01-01T12:00:00Z");

function at(seconds: number): Date {
  return new Date(NOW.getTime() + seconds * 1_000);
}

function submission(id: string, options: Partial<RuleSubmission> & { voters?: string[] } = {}) {
  const { voters = [], ...rest } = options;
  return {
    id: `text-${id}`,
    playerId: id,
    text: `Text of ${id}`,
    submittedAt: at(-30),
    votes: voters.map((voterId) => ({ voterId })),
    ...rest,
  };
}

function round(options: Partial<RuleRound>): RuleRound {
  return { number: 1, phase: "WRITING", phaseEndsAt: at(60), submissions: [], ...options };
}

describe("isPhaseOver", () => {
  it.each(["WRITING", "VOTING"] as const)("gives %s a grace period", (phase) => {
    const submissions = [submission("a"), submission("b")];
    const players = ["a", "b", "c"];

    expect(isPhaseOver(round({ phase, submissions, phaseEndsAt: at(-1) }), players, NOW)).toBe(
      false,
    );
    expect(isPhaseOver(round({ phase, submissions, phaseEndsAt: at(-2) }), players, NOW)).toBe(
      true,
    );
  });

  it("ends RESULTS exactly at the deadline", () => {
    expect(isPhaseOver(round({ phase: "RESULTS", phaseEndsAt: at(1) }), ["a"], NOW)).toBe(false);
    expect(isPhaseOver(round({ phase: "RESULTS", phaseEndsAt: NOW }), ["a"], NOW)).toBe(true);
  });

  it("ends WRITING once every active player has submitted", () => {
    const submissions = [submission("a"), submission("b", { submittedAt: null })];

    expect(isPhaseOver(round({ submissions }), ["a", "b"], NOW)).toBe(false);
    expect(isPhaseOver(round({ submissions }), ["a"], NOW)).toBe(true);
  });

  it("ends VOTING once everybody who can vote has voted", () => {
    const submissions = [submission("a", { voters: ["b"] }), submission("b", { voters: ["a"] })];
    const voting = round({ phase: "VOTING", submissions });

    expect(isPhaseOver(voting, ["a", "b", "c"], NOW)).toBe(false);
    expect(isPhaseOver(voting, ["a", "b"], NOW)).toBe(true);
  });

  it("never ends while paused", () => {
    const submissions = [submission("a")];

    expect(isPhaseOver(round({ submissions, phaseEndsAt: null }), ["a"], NOW)).toBe(false);
  });
});

describe("getVoterIds", () => {
  it("excludes players who could only vote for themselves", () => {
    expect(getVoterIds([submission("a")], ["a", "b"])).toEqual(["b"]);
    expect(getVoterIds([submission("a"), submission("b")], ["a", "b"])).toEqual(["a", "b"]);
  });
});

describe("rankSubmissions", () => {
  const winner = (...submissions: RuleSubmission[]) => rankSubmissions(submissions)[0]?.playerId;

  it("prefers the most votes", () => {
    const early = submission("a", { voters: ["c"], submittedAt: at(-60) });
    const popular = submission("b", { voters: ["a", "d"] });

    expect(winner(early, popular)).toBe("b");
  });

  it("then the earliest submission", () => {
    const late = submission("a", { voters: ["b"], submittedAt: at(-10) });
    const early = submission("b", { voters: ["a"], submittedAt: at(-20) });

    expect(winner(late, early)).toBe("b");
  });

  it("then the lowest id, whatever the input order", () => {
    expect(winner(submission("b"), submission("a"))).toBe("a");
    expect(winner(submission("a"), submission("b"))).toBe("a");
  });
});

describe("getNextStep", () => {
  it("skips the vote when there is nothing to choose", () => {
    const blank = submission("a", { text: "", submittedAt: null });

    expect(getNextStep(round({ submissions: [blank] }), 3)).toEqual({
      type: "RESULTS",
      winnerId: null,
    });
    expect(getNextStep(round({ submissions: [blank, submission("b")] }), 3)).toEqual({
      type: "RESULTS",
      winnerId: "text-b",
    });
  });

  it("counts drafts", () => {
    const submissions = [submission("a"), submission("b", { submittedAt: null })];

    expect(getNextStep(round({ submissions }), 3)).toEqual({ type: "VOTING" });
  });

  it("picks the winner after the vote", () => {
    const submissions = [submission("a"), submission("b", { voters: ["a"] })];

    expect(getNextStep(round({ phase: "VOTING", submissions }), 3)).toEqual({
      type: "RESULTS",
      winnerId: "text-b",
    });
  });

  it("finishes after the last round", () => {
    expect(getNextStep(round({ phase: "RESULTS", number: 2 }), 3)).toEqual({ type: "NEXT_ROUND" });
    expect(getNextStep(round({ phase: "RESULTS", number: 3 }), 3)).toEqual({ type: "FINISHED" });
  });
});
