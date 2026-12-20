import { expect, test } from "@playwright/test";

test("the admin draws a series without playing a game", async ({ page }) => {
  await page.goto("/admin/illustrations");
  await page.getByLabel("Mot de passe").fill("wrong");
  await page.getByRole("button", { name: "Entrer" }).click();
  await expect(page.getByTestId("error-message")).toHaveText("Le mot de passe n’est pas valide.");

  await page.getByLabel("Mot de passe").fill("e2e-only-password");
  await page.getByRole("button", { name: "Entrer" }).click();
  await page.getByLabel(/^Textes/).fill("Un phare sous l’orage\n\nUne barque vide");
  await page.getByRole("button", { name: "Comme en fin de partie" }).click();

  // Drawn offline, as the E2E server has no API key.
  const drawings = page.getByRole("list", { name: "Scènes" }).getByRole("img");
  await expect(drawings).toHaveCount(2);
  for (const drawing of await drawings.all()) {
    await expect
      .poll(() => drawing.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  }
});
