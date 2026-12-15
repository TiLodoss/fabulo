import { createRoom, expect, expectLobby, joinRoom, lobbyHeading, test } from "./fixtures";

test("app boots and reports healthy", { tag: "@smoke" }, async ({ newPlayer, request }) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toMatchObject({ status: "ok", database: "ok" });

  await newPlayer();
});

test("host creates a room and sees its code", { tag: "@smoke" }, async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");

  expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);
  await expectLobby(host, ["Ada"], "Ada");
});

test("players join from their own browsers and every lobby lists everyone", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");

  const grace = await newPlayer();
  await joinRoom(grace, roomCode, "Grace");
  await expectLobby(grace, ["Ada", "Grace"], "Grace");

  const linus = await newPlayer();
  await joinRoom(linus, roomCode, "Linus");

  const everyone = ["Ada", "Grace", "Linus"];
  await expectLobby(host, everyone, "Ada");
  await expectLobby(grace, everyone, "Grace");
  await expectLobby(linus, everyone, "Linus");
});

test("a username already used in the room is rejected with a visible error", async ({
  newPlayer,
}) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");

  const player = await newPlayer();
  await joinRoom(player, roomCode, "  ada ");
  await expect(player.getByTestId("error-message")).toHaveText(
    "Username is already taken in this room.",
  );
  await expect(lobbyHeading(player)).toBeHidden();

  // The player can pick another name right away.
  await joinRoom(player, roomCode, "Grace");
  await expectLobby(player, ["Ada", "Grace"], "Grace");
  await expect(player.getByTestId("error-message")).toBeHidden();
});
