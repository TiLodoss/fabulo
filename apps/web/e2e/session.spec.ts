import { prisma } from "@fabulo/db";
import type { Page } from "@playwright/test";
import { createRoom, expect, expectLobby, expectForms, joinRoom, test } from "./fixtures";

const past = new Date(0);

async function expectSessionEnded(page: Page): Promise<void> {
  await expect(page.getByTestId("error-message")).toHaveText(
    "Tu n’es plus dans la salle. Elle a peut-être été fermée, ou ton absence a été trop longue.",
  );
  await expectForms(page);
}

test("session survives a page refresh", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const player = await newPlayer();
  await joinRoom(player, roomCode, "Grace");
  await expectLobby(player, ["Ada", "Grace"], "Grace");

  await player.reload();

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
  await expectForms(host);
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

  // Both fields are still filled in, so that rejoining is easy.
  await expect(player.getByLabel("Code de la salle")).toHaveValue(roomCode);
  await player.getByLabel("Nom de joueur", { exact: true }).fill("Grace 2");
  await player.getByRole("button", { name: "Rejoindre la salle" }).click();
  await expectLobby(player, ["Ada", "Grace", "Grace 2"], "Grace 2");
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
