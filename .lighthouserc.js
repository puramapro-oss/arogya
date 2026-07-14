/**
 * Lighthouse CI — pages publiques uniquement (landing, pricing, ecosystem,
 * aide). Les pages authentifiées (dashboard, wallet, cercles...) nécessitent
 * une session pré-établie (script Puppeteer de login) — hors scope d'un
 * `lhci autorun` simple, à ajouter séparément si besoin un jour.
 */
module.exports = {
  ci: {
    collect: {
      staticDistDir: null,
      startServerCommand: "npm run start",
      startServerReadyPattern: "Ready in",
      startServerReadyTimeout: 30000,
      url: [
        "http://localhost:3000/",
        "http://localhost:3000/pricing",
        "http://localhost:3000/ecosystem",
        "http://localhost:3000/aide",
      ],
      numberOfRuns: 1,
      settings: {
        preset: "desktop",
      },
    },
    assert: {
      preset: "lighthouse:recommended",
    },
    upload: {
      target: "filesystem",
      outputDir: "./.lighthouseci",
    },
  },
};
