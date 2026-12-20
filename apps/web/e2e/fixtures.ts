import { test as base, expect, type Page } from "@playwright/test";

/** The forms only appear once the app runs in the browser and knows there is no session. */
export async function expectForms(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: "Créer la salle" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Rejoindre la salle" })).toBeEnabled();
  await expect(lobbyHeading(page)).toBeHidden();
}

export async function createRoom(page: Page, username: string): Promise<string> {
  await page.getByLabel("Nom de l’hôte").fill(username);
  await page.getByRole("button", { name: "Créer la salle" }).click();

  await expect(lobbyHeading(page)).toBeVisible();
  return (await lobbyHeading(page).innerText()).slice(-6);
}

export async function fillJoinForm(page: Page, roomCode: string, username: string): Promise<void> {
  await page.getByLabel("Code de la salle").fill(roomCode);
  await page.getByLabel("Nom de joueur", { exact: true }).fill(username);
}

export async function joinRoom(page: Page, roomCode: string, username: string): Promise<void> {
  await fillJoinForm(page, roomCode, username);
  await page.getByRole("button", { name: "Rejoindre la salle" }).click();
}

/** Asserts the exact lobby content, in join order. `me` is the player using this page. */
export async function expectLobby(page: Page, players: string[], me: string): Promise<void> {
  await expect(page.getByTestId("player-list").getByRole("listitem")).toHaveText(
    players.map((name) =>
      name === me ? new RegExp(`^${name}\\(toi\\)`) : new RegExp(`^${name}(?!\\(toi\\))`),
    ),
  );
}

export function playerRow(page: Page, username: string) {
  return page.getByTestId("player-list").getByRole("listitem").filter({ hasText: username });
}

export function lobbyHeading(page: Page) {
  return page.getByRole("heading", { name: /^Salle d’attente / });
}

type Fixtures = {
  /** Opens the app as a new player, in an isolated browser context (own cookies). */
  newPlayer: (path?: string) => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  newPlayer: async ({ browser }, provide) => {
    const pages: Page[] = [];

    await provide(async (path = "/") => {
      const context = await browser.newContext();
      const page = await context.newPage();
      pages.push(page);
      await page.goto(path);
      await expectForms(page);
      return page;
    });

    await Promise.all(pages.map((page) => page.context().close()));
  },
});

export { expect };
