import { expect, test } from "@playwright/test";

/**
 * P4 — FAQ /aide : recherche client-side + gate login sur le chat SAV.
 * L'envoi réel d'un message au chatbot (réponse Claude) n'est PAS testé ici —
 * B3 (crédit Anthropic) différé sur consigne 2026-07-10, cf task_plan.md.
 * Le pattern requête/réponse est identique à l'Oracle du sommeil, déjà
 * validé une fois en réel (2026-07-05).
 */

test.describe("Aide — FAQ + support", () => {
  test("FAQ affiche toutes les catégories par défaut", async ({ page }) => {
    await page.goto("/aide");
    await expect(page.getByTestId("faq-category-compte")).toBeVisible();
    await expect(page.getByTestId("faq-category-abonnement")).toBeVisible();
    await expect(page.getByTestId("faq-category-wallet")).toBeVisible();
  });

  test("recherche filtre les entrées par mot-clé", async ({ page }) => {
    await page.goto("/aide");
    await page.getByTestId("faq-search").fill("parrain");
    await expect(page.getByTestId("faq-entry-parrainage-montant")).toBeVisible();
    await expect(page.getByTestId("faq-entry-mot-de-passe-oublie")).not.toBeVisible();
  });

  test("recherche sans résultat affiche l'état vide", async ({ page }) => {
    await page.goto("/aide");
    await page.getByTestId("faq-search").fill("xyznonexistent");
    await expect(page.getByText("Aucun résultat")).toBeVisible();
  });

  test("chat SAV affiche une invite de connexion pour un visiteur anonyme", async ({ page }) => {
    await page.goto("/aide");
    await expect(page.getByTestId("sav-chat-login-cta")).toBeVisible();
    await expect(page.getByTestId("sav-chat-widget")).not.toBeVisible();
  });
});
