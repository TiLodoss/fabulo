import { THEME } from "../src/app/theme";
import { createRoom, expect, test } from "./fixtures";

test.skip(THEME !== "christmas", "The Christmas theme is off.");

test("the Christmas decorations stay behind the content", async ({ newPlayer }) => {
  const host = await newPlayer();
  await host.emulateMedia({ reducedMotion: "no-preference" });
  const decor = host.getByTestId("christmas-decor");
  /** What is drawn on top in the middle of a button, were the decorations able to receive clicks. */
  const isOnTop = (name: string) =>
    host.getByRole("button", { name }).evaluate((button) => {
      const layer = document.querySelector<HTMLElement>(".christmas-decor")!;
      // Nothing is found outside the window.
      button.scrollIntoView({ block: "center" });
      const { x, y, width, height } = button.getBoundingClientRect();
      layer.style.pointerEvents = "auto";
      const top = document.elementFromPoint(x + width / 2, y + height / 2);
      layer.style.pointerEvents = "";
      return top === button;
    });

  await expect(decor).toHaveCSS("pointer-events", "none");
  expect(await isOnTop("Créer la salle")).toBe(true);

  await createRoom(host, "Ada");
  await expect(decor).toBeAttached();
  expect(await isOnTop("Fermer la salle")).toBe(true);
});

test("the decorations stand still when the device asks for reduced motion", async ({
  newPlayer,
}) => {
  const page = await newPlayer();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const lights = page.getByTestId("christmas-decor").locator(".tree-lights");
  await expect(lights).toHaveCSS("animation-name", "glimmer");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(lights).toHaveCSS("animation-name", "none");
});
