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

const startButton = (page: Page) => page.getByRole("button", { name: "Commencer la partie" });
const readyButton = (page: Page) => page.getByRole("button", { name: "Je suis prêt" });

async function expectStarted(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Manche 1 sur 3 : Écriture" })).toBeVisible();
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
  await expect(host.getByText("Il faut au moins 2 joueurs pour commencer.")).toBeVisible();

  const grace = await newPlayer();
  await joinRoom(grace, roomCode, "Grace");
  const linus = await newPlayer();
  await joinRoom(linus, roomCode, "Linus");
  await expect(host.getByText("En attente de : Grace, Linus.")).toBeVisible();

  await readyButton(grace).click();
  await expect(playerRow(linus, "Grace")).toContainText("Prêt");
  await expect(host.getByText("En attente de : Linus.")).toBeVisible();
  await expect(startButton(host)).toBeDisabled();

  await readyButton(linus).click();
  await expect(startButton(host)).toBeEnabled();

  // Changing their mind blocks the start again.
  await linus.getByRole("button", { name: "Je ne suis plus prêt" }).click();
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
  await expect(late.getByTestId("error-message")).toHaveText("La partie a déjà commencé.");
  await expectForms(late);

  grace.on("dialog", (dialog) => dialog.accept());
  await grace.getByRole("button", { name: "Quitter" }).click();
  await expectForms(grace);
  await expect(grace.getByTestId("error-message")).toBeHidden();

  host.on("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Fermer la salle" }).click();
  await expectForms(host);
  await expectForms(linus);
});

test("a player who leaves disappears and frees their username", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const grace = await newPlayer();
  await joinRoom(grace, roomCode, "Grace");
  await expectLobby(host, ["Ada", "Grace"], "Ada");

  await grace.getByRole("button", { name: "Quitter" }).click();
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
  await host.getByRole("button", { name: "Fermer la salle" }).click();
  await expect(lobbyHeading(host)).toBeVisible();

  host.once("dialog", (dialog) => dialog.accept());
  await host.getByRole("button", { name: "Fermer la salle" }).click();
  await expectForms(host);
  await expect(host.getByTestId("error-message")).toBeHidden();

  await expectForms(grace);
  await expect(grace.getByTestId("error-message")).toContainText("Tu n’es plus dans la salle.");
});

test("a share link fills in the room code, and reloading it keeps the player in", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const link = await host.getByText(/\/\?room=/).innerText();

  const grace = await newPlayer(link);
  await expect(grace.getByLabel("Code de la salle")).toHaveValue(roomCode);
  await grace.getByLabel("Nom de joueur", { exact: true }).fill("Grace");
  await grace.getByRole("button", { name: "Rejoindre la salle" }).click();
  await readyButton(grace).click();
  await expect(playerRow(host, "Grace")).toContainText("Prêt");

  await grace.reload();
  await expectLobby(grace, ["Ada", "Grace"], "Grace");
  await expect(playerRow(grace, "Grace")).toContainText("Prêt");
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
  await expect(playerRow(host, "Linus")).toContainText("Hors ligne");
  await expect(playerRow(host, "Grace")).not.toContainText("Hors ligne");
  await expect(startButton(host)).toBeDisabled();

  await setLastSeen(roomCode, "Linus", 180);
  await startButton(host).click();
  await expectStarted(grace);

  // Removed by the start: coming back leads to the forms, with an explanation.
  await linus.goto("/");
  await expectForms(linus);
  await expect(linus.getByTestId("error-message")).toContainText("Tu n’es plus dans la salle.");
});
