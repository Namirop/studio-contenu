/**
 * Capture HD d'une vraie question de révision Kairn (écran coupé de la ligne 6 : « il te les repose juste avant que tu
 * l'oublies »). Compte de démonstration de la banque (SEED_USER_ID), jamais le compte principal. Lecture seule : on
 * ouvre /reviser et on photographie la première question due, sans répondre.
 *
 * À lancer depuis le dépôt Kairn (alias « @/ » et .env) :
 *   cd Desktop/kairn && npx tsx ../studio-contenu/kairn/montage/depot/capturer-question.ts <sortie.png>
 */
import "dotenv/config";
import path from "node:path";
import { chromium } from "@playwright/test";
import { URL_DE_L_APPLICATION as BASE_URL } from "@/scripts/assets/config";
import { cookiesDeSession } from "@/scripts/assets/session";

const SORTIE = path.resolve(process.argv[2] ?? "question.png");

async function main(): Promise<void> {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: "light", baseURL: BASE_URL, locale: "fr-FR",
    });
    await ctx.addCookies(await cookiesDeSession());
    const page = await ctx.newPage();
    await page.goto("/reviser");
    await page.evaluate(async () => { await document.fonts.ready; });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: SORTIE, type: "png" });
    console.info(`Question : ${SORTIE}`);
  } finally {
    await browser.close();
  }
}

main().catch((e: unknown) => {
  console.error("Échec de la capture.", e);
  process.exitCode = 1;
});
