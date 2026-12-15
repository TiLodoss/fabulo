import { prisma } from "@fabulo/db";
import type { Page } from "@playwright/test";
import {
  createRoom,
  expect,
  expectForms,
  expectLobby,
  joinRoom,
  lobbyHeading,
  playerRow,
  test,
} from "./fixtures";

const startButton = (page: Page) => page.getByRole("button", { name: "Start game" });
const readyButton = (page: Page) => page.getByRole("button", { name: "I'm ready" });

async function expectStarted(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Round 1 of 3: Writing" })).toBeVisible();
  await expect(lobbyHeading(page)).toBeHidden();
}

/** Makes a player look gone since `seconds`. Their page must be elsewhere, or it would come back. */
async function setLastSeen(roomCode: string, username: string, seconds: number): Promise<void> {
  await prisma.player.updateMany({
    where: { username, room: { code: roomCode } },
    data: { lastSeenAt: new Date(Date.now() - seconds * 1000) },
  });
}

test("the game starts for everyone once all players are ready", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  await expect(startButton(host)).toBeDisabled();
  await expect(host.getByText("At least 2 players are needed to start.")).toBeVisible();

  const grace = await newPlayer();
  await joinRoom(grace, roomCode, "Grace");
  const linus = await newPlayer();
  await joinRoom(linus, roomCode, "Linus");
  await expect(host.getByText("Waiting for Grace, Linus to be ready.")).toBeVisible();

  await readyButton(grace).click();
  await expect(playerRow(linus, "Grace")).toContainText("Ready");
  await expect(host.getByText("Waiting for Linus to be ready.")).toBeVisible();
  await expect(startButton(host)).toBeDisabled();

  await readyButton(linus).click();
  await expect(startButton(host)).toBeEnabled();

  // Changing their mind blocks the start again.
  await linus.getByRole("button", { name: "I'm not ready" }).click();
  await expect(startButton(host)).toBeDisabled();
  await readyButton(linus).click();

  await startButton(host).click();
  await Promise.all([host, grace, linus].map(expectStarted));

  await grace.reload();
  await expectStarted(grace);
});

test("a started game refuses new players and can still be left or closed", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const grace = await newPlayer();
  await joinRoom(grace, roomCode, "Grace");
  const linus = await newPlayer();
  await joinRoom(linus, roomCode, "Linus");
  await readyButton(grace).click();
  await readyButton(linus).click();
  await startButton(host).click();
  await Promise.all([host, grace, linus].map(expectStarted));

  const late = await newPlayer();
  await joinRoom(late, roomCode, "Margaret");
  await expect(late.getByTestId("error-message")).toHaveText("The game has already started.");
  await expectForms(late);

  grace.on("dialog", (dialog) => dialog.accept());
  await grace.getByRole("button", { name: "Leave" }).click();
  await expectForms(grace);
  await expect(grace.getByTestId("error-message")).toBeHidden();

  host.on("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Close room" }).click();
  await expectForms(host);
  await expectForms(linus);
});

test("a player who leaves disappears and frees their username", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const grace = await newPlayer();
  await joinRoom(grace, roomCode, "Grace");
  await expectLobby(host, ["Ada", "Grace"], "Ada");

  await grace.getByRole("button", { name: "Leave" }).click();
  await expectForms(grace);
  await expect(grace.getByTestId("error-message")).toBeHidden();
  await expectLobby(host, ["Ada"], "Ada");

  const other = await newPlayer();
  await joinRoom(other, roomCode, "Grace");
  await expectLobby(host, ["Ada", "Grace"], "Ada");
});

test("the host closes the room for everybody, after confirming", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const grace = await newPlayer();
  await joinRoom(grace, roomCode, "Grace");
  await expectLobby(grace, ["Ada", "Grace"], "Grace");

  host.once("dialog", (dialog) => dialog.dismiss());
  await host.getByRole("button", { name: "Close room" }).click();
  await expect(lobbyHeading(host)).toBeVisible();

  host.once("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Close room" }).click();
  await expectForms(host);
  await expect(host.getByTestId("error-message")).toBeHidden();

  await expectForms(grace);
  await expect(grace.getByTestId("error-message")).toContainText("You are no longer in the room.");
});

test("a share link fills in the room code, and reloading it keeps the player in", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const link = await host.getByText(/\/\?room=/).innerText();

  const grace = await newPlayer(link);
  await expect(grace.getByLabel("Room code")).toHaveValue(roomCode);
  await grace.getByLabel("Username", { exact: true }).fill("Grace");
  await grace.getByRole("button", { name: "Join room" }).click();
  await readyButton(grace).click();
  await expect(playerRow(host, "Grace")).toContainText("Ready");

  await grace.reload();
  await expectLobby(grace, ["Ada", "Grace"], "Grace");
  await expect(playerRow(grace, "Grace")).toContainText("Ready");
});

test("a player who vanished shows offline, then no longer blocks the start", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const grace = await newPlayer();
  await joinRoom(grace, roomCode, "Grace");
  await readyButton(grace).click();
  const linus = await newPlayer();
  await joinRoom(linus, roomCode, "Linus");
  await expectLobby(linus, ["Ada", "Grace", "Linus"], "Linus");
  await linus.goto("about:blank"); // Stop the polling, which keeps the player online.

  await setLastSeen(roomCode, "Linus", 30);
  await expect(playerRow(host, "Linus")).toContainText("Offline");
  await expect(playerRow(host, "Grace")).not.toContainText("Offline");
  await expect(startButton(host)).toBeDisabled();

  await setLastSeen(roomCode, "Linus", 180);
  await startButton(host).click();
  await expectStarted(grace);

  // Removed by the start: coming back leads to the forms, with an explanation.
  await linus.goto("/");
  await expectForms(linus);
  await expect(linus.getByTestId("error-message")).toContainText("You are no longer in the room.");
});
