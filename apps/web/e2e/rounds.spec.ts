import { readFileSync } from "node:fs";
import { prisma } from "@fabulo/db";
import type { Page } from "@playwright/test";
import { createRoom, expect, joinRoom, test } from "./fixtures";

type Players = { roomCode: string; host: Page; grace: Page; linus: Page };

function phase(page: Page, name: string) {
  return page.getByRole("heading", { name: new RegExp(`^Round \\d+ of \\d+: ${name}`) });
}

function editor(page: Page) {
  return page.getByLabel("Your part of the story");
}

/** Ada hosts, Grace and Linus play: the game starts with these settings, in round 1. */
async function startGame(newPlayer: () => Promise<Page>, rounds = "3"): Promise<Players> {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const players = { roomCode, host, grace: await newPlayer(), linus: await newPlayer() };

  for (const [page, name] of [
    [players.grace, "Grace"],
    [players.linus, "Linus"],
  ] as const) {
    await joinRoom(page, roomCode, name);
    await page.getByRole("button", { name: "I'm ready" }).click();
  }

  await host.getByLabel("Rounds").selectOption(rounds);
  await expect(host.getByRole("button", { name: "Start game" })).toBeEnabled();
  await host.getByRole("button", { name: "Start game" }).click();
  await expect(phase(players.linus, "Writing")).toBeVisible();
  return players;
}

async function write(page: Page, text: string): Promise<void> {
  await editor(page).fill(text);
  await page.getByRole("button", { name: "Submit" }).click();
  // The last player to submit goes straight to the vote.
  await expect(editor(page)).toBeHidden();
}

/** Types a draft and waits until the server has it. */
async function saveDraft(page: Page, text: string): Promise<void> {
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/submission") &&
      response.request().postDataJSON().text === text &&
      response.ok(),
  );
  await editor(page).fill(text);
  await saved;
}

/** The finished story, once written and illustrated: every illustration is loaded. */
async function expectFinalStory(page: Page, title: string, sections: string[]): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByRole("status")).toHaveText("The game is over.");
  const items = page.getByRole("list", { name: "Story" }).getByRole("listitem");
  await expect(items).toHaveText(sections);

  const images = items.getByRole("img");
  await expect(images).toHaveCount(sections.length);
  for (const image of await images.all()) {
    await expect(image).toHaveJSProperty("complete", true);
    expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(400);
  }
}

function textCard(page: Page, text: string) {
  return page.getByRole("listitem").filter({ hasText: text });
}

async function voteFor(page: Page, text: string): Promise<void> {
  await textCard(page, text).getByRole("button", { name: "Vote" }).click();
  // The last vote shows the results at once.
  await expect(page.getByRole("button", { name: "Vote" })).toHaveCount(0);
}

test("a complete game, from the first round to the final story", async ({ newPlayer }) => {
  const { host, grace, linus } = await startGame(newPlayer, "2");
  await expect(phase(host, "Writing")).toHaveText("Round 1 of 2: Writing");

  await write(grace, "Once upon a time, a baker never slept.");
  await expect(
    grace.getByText("Submitted. Waiting for the others: 1 of 3 texts are in."),
  ).toBeVisible();
  await write(linus, "A dragon knocked on the door.");
  await write(host, "It rained bread.");

  // Everybody wrote: the vote starts without waiting for the deadline.
  await Promise.all(
    [host, grace, linus].map((page) => expect(phase(page, "Voting")).toBeVisible()),
  );
  await expect(textCard(grace, "baker")).toContainText("Your text");
  await expect(textCard(grace, "baker").getByRole("button")).toHaveCount(0);
  await voteFor(grace, "dragon");
  await voteFor(linus, "baker");
  await voteFor(host, "baker");

  for (const page of [host, grace, linus]) {
    await expect(phase(page, "Results")).toBeVisible();
    const results = page.getByRole("list", { name: "Results" }).getByRole("listitem");
    await expect(results).toHaveCount(3);
    await expect(results.first()).toContainText("Once upon a time, a baker never slept.");
    await expect(results.first()).toContainText("Grace");
    await expect(results.first()).toContainText("2 votes");
    await expect(results.first()).toContainText("Winner");
  }

  await host.getByRole("button", { name: "Next round" }).click();
  await expect(phase(linus, "Writing")).toHaveText("Round 2 of 2: Writing");
  await expect(linus.getByRole("region", { name: "The story so far" })).toContainText(
    "Once upon a time, a baker never slept.",
  );
  // Nothing typed in round 1 is left in the field.
  await expect(editor(grace)).toHaveValue("");

  await write(linus, "The dragon became his apprentice.");
  await write(grace, "They opened a night bakery.");
  await write(host, "The end.");
  await voteFor(grace, "apprentice");
  await voteFor(host, "apprentice");
  await voteFor(linus, "night bakery");
  await expect(phase(host, "Results")).toBeVisible();
  await host.getByRole("button", { name: "Show the story" }).click();

  // Without an API key the story is generated offline: the winning pieces, illustrated.
  for (const page of [host, grace, linus]) {
    await expectFinalStory(page, "Once upon a time", [
      "Once upon a time, a baker never slept.Grace",
      "The dragon became his apprentice.Linus",
    ]);
  }
  await expect(grace.getByRole("button", { name: "Leave" })).toBeVisible();
  await expect(host.getByRole("button", { name: "Close room" })).toBeVisible();

  const download = grace.waitForEvent("download");
  await grace.getByRole("link", { name: "Download the story" }).click();
  const file = await (await download).path();
  const html = readFileSync(file, "utf8");
  expect(html).toContain("<h1>Once upon a time</h1>");
  expect(html).toContain("The dragon became his apprentice.");
  expect(html.match(/<img src="data:image\/svg\+xml;base64,/g)).toHaveLength(2);
});

test("a refresh keeps the draft while writing, and the vote while voting", async ({
  newPlayer,
}) => {
  const { host, grace, linus } = await startGame(newPlayer);

  await saveDraft(grace, "A draft that survives");
  await grace.reload();
  await expect(editor(grace)).toHaveValue("A draft that survives");

  await grace.getByRole("button", { name: "Submit" }).click();
  await write(linus, "Another text");
  await write(host, "A third text");
  await voteFor(grace, "Another text");

  await grace.reload();
  await expect(textCard(grace, "Another text")).toContainText("Your vote");
  await expect(grace.getByRole("button", { name: "Vote" })).toHaveCount(0);
});

test("at the deadline the drafts become the texts of the round", async ({ newPlayer }) => {
  const { roomCode, host, grace, linus } = await startGame(newPlayer);
  await saveDraft(grace, "Grace's unfinished draft");
  await saveDraft(linus, "Linus's unfinished draft");

  await prisma.round.updateMany({
    where: { room: { code: roomCode } },
    data: { phaseEndsAt: new Date(Date.now() - 3_000) },
  });

  for (const page of [host, grace, linus]) {
    await expect(phase(page, "Voting")).toBeVisible();
    await expect(page.getByRole("list", { name: "Texts" }).getByRole("listitem")).toHaveCount(2);
  }
  await expect(editor(grace)).toBeHidden();
  await expect(textCard(grace, "Grace's unfinished draft")).toContainText("Your text");
});

test("the host pauses, resumes and skips phases", async ({ newPlayer }) => {
  const { host, grace, linus } = await startGame(newPlayer);
  await editor(grace).fill("Typed before the pause");

  await host.getByRole("button", { name: "Pause" }).click();
  await expect(grace.getByText("The host paused the game.")).toBeVisible();
  await expect(phase(grace, "Writing")).toContainText("(paused)");
  await expect(editor(grace)).toBeDisabled();
  await expect(editor(grace)).toHaveValue("Typed before the pause");
  const pausedAt = await grace.getByTestId("countdown").innerText();

  await host.getByRole("button", { name: "Resume" }).click();
  await expect(editor(grace)).toBeEnabled();
  await expect(editor(grace)).toHaveValue("Typed before the pause");
  await expect(grace.getByTestId("countdown")).not.toHaveText(pausedAt);

  await saveDraft(grace, "Typed before the pause, and after");
  await saveDraft(linus, "Linus wrote too");
  await host.getByRole("button", { name: "End writing" }).click();
  await expect(phase(grace, "Voting")).toBeVisible();

  await host.getByRole("button", { name: "End voting" }).click();
  await expect(phase(linus, "Results")).toBeVisible();
  await expect(linus.getByRole("list", { name: "Results" }).getByRole("listitem")).toHaveCount(2);

  await host.getByRole("button", { name: "Next round" }).click();
  await expect(phase(grace, "Writing")).toHaveText("Round 2 of 3: Writing");
});

test("a player who leaves during a round is not waited for", async ({ newPlayer }) => {
  const { host, grace, linus } = await startGame(newPlayer);

  linus.once("dialog", (dialog) => dialog.accept());
  await linus.getByRole("button", { name: "Leave" }).click();
  await expect(linus.getByRole("button", { name: "Create room" })).toBeVisible();

  await write(grace, "Grace's text");
  await write(host, "Ada's text");
  await expect(phase(grace, "Voting")).toBeVisible();

  await voteFor(grace, "Ada's text");
  await voteFor(host, "Grace's text");
  await expect(phase(grace, "Results")).toBeVisible();
});

test("the vote is anonymous, in the page and in the API", async ({ newPlayer }) => {
  const { roomCode, host, grace, linus } = await startGame(newPlayer);
  await write(grace, "A red door");
  await write(linus, "A blue sky");
  await write(host, "A green hill");
  await expect(phase(grace, "Voting")).toBeVisible();

  const texts = grace.getByRole("list", { name: "Texts" });
  await expect(texts.getByRole("listitem")).toHaveCount(3);
  for (const name of ["Ada", "Grace", "Linus", "(you)"]) {
    await expect(texts).not.toContainText(name);
  }

  const state = await (await grace.request.get(`/api/local/rooms/${roomCode}`)).json();
  expect(state.game.round.phase).toBe("VOTING");
  expect(state.game.round.submissions.map((entry: { author: unknown }) => entry.author)).toEqual([
    null,
    null,
    null,
  ]);
});
