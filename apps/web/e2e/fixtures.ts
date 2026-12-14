import { test as base, expect, type Page } from "@playwright/test";

/** Loads the landing page and waits for hydration: forms submitted before it would be lost. */
export async function gotoHome(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByText("No active local session")).toBeVisible();
}

export async function createRoom(page: Page, username: string): Promise<string> {
  await page.getByLabel("Host username").fill(username);
  await page.getByRole("button", { name: "Create room" }).click();

  const heading = page.getByRole("heading", { name: /^Lobby [A-Z0-9]{6}$/ });
  await expect(heading).toBeVisible();
  return (await heading.innerText()).replace("Lobby ", "");
}

export async function fillJoinForm(page: Page, roomCode: string, username: string): Promise<void> {
  await page.getByLabel("Room code").fill(roomCode);
  await page.getByLabel("Username", { exact: true }).fill(username);
}

export async function joinRoom(page: Page, roomCode: string, username: string): Promise<void> {
  await fillJoinForm(page, roomCode, username);
  await page.getByRole("button", { name: "Join room" }).click();
}

/** Asserts the exact lobby content, in join order. `me` is the player using this page. */
export async function expectLobby(page: Page, players: string[], me: string): Promise<void> {
  await expect(page.getByTestId("player-list").getByRole("listitem")).toHaveText(
    players.map((name) => (name === me ? `${name}you` : name)),
  );
}

export function lobbyHeading(page: Page) {
  return page.getByRole("heading", { name: /^Lobby / });
}

type Fixtures = {
  /** Opens the app as a new player, in an isolated browser context (own cookies). */
  newPlayer: () => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  newPlayer: async ({ browser }, provide) => {
    const pages: Page[] = [];

    await provide(async () => {
      const context = await browser.newContext();
      const page = await context.newPage();
      pages.push(page);
      await gotoHome(page);
      return page;
    });

    await Promise.all(pages.map((page) => page.context().close()));
  },
});

export { expect };
