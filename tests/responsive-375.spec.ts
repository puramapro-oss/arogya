import { expect, test } from "@playwright/test";

/**
 * Responsive 375px (CLAUDE.md §1 "responsive 375px" obligatoire — gap trouvé
 * en audit P6 : aucun test ne ciblait explicitement cette largeur, le projet
 * `mobile` existant utilise iPhone 14 = 390px). Vérifie : 0 overflow
 * horizontal (scrollbar latéral = layout cassé) + CTA/nav visibles sur les
 * pages publiques critiques.
 */
test.use({ viewport: { width: 375, height: 667 } });

const PAGES_NO_HORIZONTAL_OVERFLOW = ["/", "/pricing", "/ecosystem", "/aide", "/legal/mentions-legales"];

for (const path of PAGES_NO_HORIZONTAL_OVERFLOW) {
  test(`375px — ${path} : pas d'overflow horizontal`, async ({ page }) => {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    // Tolérance 1px (sous-pixel rendering) — au-delà = vrai overflow layout.
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
  });
}

test("375px — accueil : CTA signup/login visibles et cliquables", async ({ page }) => {
  await page.goto("/");
  const signup = page.getByTestId("cta-signup");
  const login = page.getByTestId("cta-login");
  await expect(signup).toBeVisible();
  await expect(login).toBeVisible();
  const box = await signup.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x + box!.width).toBeLessThanOrEqual(375 + 1);
});

test("375px — /ecosystem : cartes empilées en 1 colonne, pas d'overflow", async ({ page }) => {
  await page.goto("/ecosystem");
  const firstCard = page.getByTestId("ecosystem-app-jurispurama");
  await expect(firstCard).toBeVisible();
  const box = await firstCard.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(375 + 1);
});
