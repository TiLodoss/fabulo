import { describe, expect, it } from "vitest";
import { offlineIllustration, offlineProvider, offlineTitle } from "./offline";
import type { StoryPiece } from "./types";

const piece = (text: string, roundNumber = 1): StoryPiece => ({
  roundNumber,
  submissionId: `s${roundNumber}`,
  author: "Nova",
  text,
});

describe("offlineTitle", () => {
  it.each([
    ["Once upon a time, a baker never slept.", "Once upon a time"],
    ["il était une fois un dragon qui dormait toujours", "Il était une fois un dragon"],
    ["Rain!", "Rain"],
    ["   ", "Notre histoire"],
    ["— Hello —", "Hello"],
  ])("from %j is %j", (text, title) => {
    expect(offlineTitle([piece(text)])).toBe(title);
  });
});

describe("offlineProvider", () => {
  it("keeps the winning pieces verbatim, in order", async () => {
    const pieces = [piece("First part.", 1), piece("Second part.", 3)];

    const { value } = await offlineProvider.composeStory(pieces);

    expect(value.title).toBe("First part");
    expect(value.sections.map((section) => section.text)).toEqual(["First part.", "Second part."]);
  });

  it("draws the same illustration for the same text only", () => {
    expect(offlineIllustration("A dragon")).toBe(offlineIllustration("A dragon"));
    expect(offlineIllustration("A dragon")).not.toBe(offlineIllustration("A baker"));
    expect(offlineIllustration("A dragon")).toMatch(/viewBox="0 0 400 300"/);
  });
});
