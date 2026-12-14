import { prisma } from "@fabulo/db";
import type { Page } from "@playwright/test";
import { createRoom, expect, expectLobby, joinRoom, lobbyHeading, test } from "./fixtures";

const past = new Date(0);

async function expectSessionEnded(page: Page): Promise<void> {
  await expect(page.getByTestId("error-message")).toHaveText(
    "Your session has ended. Create a new room or join again.",
  );
  await expect(page.getByText("No active local session")).toBeVisible();
  await expect(lobbyHeading(page)).toBeHidden();
}

test("session survives a page refresh", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const player = await newPlayer();
  await joinRoom(player, roomCode, "Grace");
  await expectLobby(player, ["Ada", "Grace"], "Grace");

  await player.reload();

  await expect(player.getByText(`Grace in ${roomCode}`)).toBeVisible();
  await expectLobby(player, ["Ada", "Grace"], "Grace");
});

test("a tampered session cookie leads back to the forms", async ({ newPlayer }) => {
  const host = await newPlayer();
  await createRoom(host, "Ada");

  const [cookie] = await host.context().cookies();
  expect(cookie?.name).toBe("fabulo_local_session");
  await host.goto("about:blank"); // Stop the lobby refresh, so that only the load is under test.
  await host.context().addCookies([{ ...cookie!, value: "not.a.token" }]);
  await host.goto("/");

  await expectSessionEnded(host);

  // The bad cookie is gone: the message does not come back on the next load.
  await host.reload();
  await expect(host.getByText("No active local session")).toBeVisible();
  await expect(host.getByTestId("error-message")).toBeHidden();
});

test("an expired session leads back to the forms on load", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");

  await host.goto("about:blank");
  await prisma.localSession.updateMany({
    where: { room: { code: roomCode } },
    data: { expiresAt: past },
  });
  await host.goto("/");

  await expectSessionEnded(host);
});

test("a session expiring in the lobby leads back to the forms", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const player = await newPlayer();
  await joinRoom(player, roomCode, "Grace");
  await expectLobby(player, ["Ada", "Grace"], "Grace");

  await prisma.localSession.updateMany({
    where: { player: { username: "Grace" }, room: { code: roomCode } },
    data: { expiresAt: past },
  });

  await expectSessionEnded(player);
  await expectLobby(host, ["Ada", "Grace"], "Ada"); // Others are not affected.

  await createRoom(player, "Grace");
  await expect(player.getByTestId("error-message")).toBeHidden();
});

test("a room expiring sends everyone in its lobby back to the forms", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const player = await newPlayer();
  await joinRoom(player, roomCode, "Grace");
  await expectLobby(player, ["Ada", "Grace"], "Grace");

  await prisma.room.update({ where: { code: roomCode }, data: { expiresAt: past } });

  await expectSessionEnded(host);
  await expectSessionEnded(player);
});
