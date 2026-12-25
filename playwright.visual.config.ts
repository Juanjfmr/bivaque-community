import { defineConfig } from "@playwright/test"

// Regressão visual das quatro abas do app (apps/app), com a API simulada: não usa
// Supabase nem o Next. As referências só valem na imagem oficial do Playwright,
// por isso rode por `test:visual` (scripts/visual.mjs), nunca direto na máquina.
// Ver docs/operacao/fotos-das-abas.md.
export default defineConfig({
  testDir: "./tests/visual",
  outputDir: "test-results/visual",
  snapshotPathTemplate: "{testDir}/referencias/{arg}{ext}",
  reporter: [["list"]],
  // Sem retry: foto que só passa na segunda vez não é determinística.
  retries: 0,
  forbidOnly: Boolean(process.env["CI"]),
  expect: {
    // Mesma imagem dos dois lados, então não há folga de pixels. O `threshold`
    // padrão (0,2) deixaria passar troca de tom entre tokens vizinhos; 0,02 só
    // absorve arredondamento de renderização.
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      maxDiffPixels: 0,
      threshold: 0.02,
    },
  },
  use: {
    baseURL: "http://127.0.0.1:3200",
    browserName: "chromium",
    viewport: { width: 412, height: 860 },
    deviceScaleFactor: 1,
    locale: "pt-BR",
    timezoneId: "America/Manaus",
    colorScheme: "light",
    serviceWorkers: "block",
    contextOptions: { reducedMotion: "reduce" },
    trace: "retain-on-failure",
  },
  webServer: {
    cwd: "./apps/app",
    command:
      "../../node_modules/.bin/vite build && ../../node_modules/.bin/vite preview --host 127.0.0.1 --port 3200 --strictPort",
    url: "http://127.0.0.1:3200/app/",
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
