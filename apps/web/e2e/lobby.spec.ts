import jsQR from "jsqr";
import { createRoom, expect, expectLobby, joinRoom, lobbyHeading, test } from "./fixtures";

test("app boots and reports healthy", { tag: "@smoke" }, async ({ newPlayer, request }) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toMatchObject({ status: "ok", database: "ok" });

  const page = await newPlayer();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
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
    "Ce nom est déjà pris dans cette salle.",
  );
  await expect(lobbyHeading(player)).toBeHidden();

  // The player can pick another name right away.
  await joinRoom(player, roomCode, "Grace");
  await expectLobby(player, ["Ada", "Grace"], "Grace");
  await expect(player.getByTestId("error-message")).toBeHidden();
});

test("scanning the QR code leads to the room, with only a name to type", async ({ newPlayer }) => {
  const host = await newPlayer();
  const roomCode = await createRoom(host, "Ada");
  const qrCode = host.getByRole("img", { name: "Code QR pour rejoindre la salle" });
  await expect(qrCode).toBeVisible();

  // Read like a camera would, from what is on the screen.
  const screenshot = (await qrCode.screenshot()).toString("base64");
  const image = await host.evaluate(async (data) => {
    const bitmap = new Image();
    bitmap.src = `data:image/png;base64,${data}`;
    await bitmap.decode();
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    return { pixels: Array.from(pixels), width: bitmap.width, height: bitmap.height };
  }, screenshot);
  const link = jsQR(Uint8ClampedArray.from(image.pixels), image.width, image.height)?.data;
  expect(link).toBe(`${new URL(host.url()).origin}/?room=${roomCode}`);

  const grace = await newPlayer(link);
  await expect(grace.getByLabel("Code de la salle")).toHaveValue(roomCode);
  await grace.getByLabel("Nom de joueur").fill("Grace");
  await grace.getByRole("button", { name: "Rejoindre la salle" }).click();
  await expectLobby(host, ["Ada", "Grace"], "Ada");
});
