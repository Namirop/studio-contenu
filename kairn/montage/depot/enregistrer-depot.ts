/**
 * Enregistrement HD du dépôt Kairn pour la vidéo face caméra (insert « tu colles l'idée dans Kairn. Une phrase suffit. »).
 *
 * Pourquoi pas la banque d'assets telle quelle : Playwright enregistre une vidéo à la taille CSS du viewport (390 px de
 * large), que la banque agrandit ensuite. Ici on lit directement le flux d'écran de Chromium (CDP Page.startScreencast)
 * avec deviceScaleFactor 3 : les images arrivent à la résolution physique (1170 × 2532), puis ffmpeg les remet à 30 i/s.
 *
 * Compte : le compte de démonstration de la banque (SEED_USER_ID, « seed-compte-demonstration »), jamais le compte
 * principal. Le dépôt garde la VRAIE génération : serveur dev lancé avec MOCK_AI=false et AI_ENABLED=true.
 *
 * À lancer depuis le dépôt Kairn (pour les alias « @/ » et le .env) :
 *   cd Desktop/kairn && npx tsx ../studio-contenu/kairn/montage/depot/enregistrer-depot.ts <sortie.mp4> ["texte"]
 */
import "dotenv/config";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";
import { URL_DE_L_APPLICATION as BASE_URL } from "@/scripts/assets/config";
import { cookiesDeSession } from "@/scripts/assets/session";

const TEXTE = process.argv[3] ?? "« I'm rooting for you » veut dire « je te soutiens ».";
const SORTIE = path.resolve(process.argv[2] ?? "depot-hd.mp4");
const DSF = 3;
const VIEWPORT = { width: 390, height: 844 };

// Indicateur de toucher discret (anneau sombre, pas de couleur d'accent : l'accent appartient au montage)
const OVERLAY_TOUCH = `
(function () {
  var CSS = ".kt{position:fixed;z-index:2147483647;width:46px;height:46px;border-radius:50%;background:rgba(20,24,32,0.14);border:2px solid rgba(20,24,32,0.45);pointer-events:none;transition:opacity .3s ease-out,transform .3s ease-out;}";
  function style() { if (document.getElementById("kt-style")) return; var s = document.createElement("style"); s.id = "kt-style"; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }
  function halo(x, y) { style(); var p = document.createElement("div"); p.className = "kt"; p.style.left = (x - 23) + "px"; p.style.top = (y - 23) + "px"; (document.body || document.documentElement).appendChild(p); requestAnimationFrame(function () { p.style.opacity = "0"; p.style.transform = "scale(1.5)"; }); setTimeout(function () { p.remove(); }, 320); }
  window.addEventListener("pointerdown", function (e) { halo(e.clientX, e.clientY); }, true);
  window.addEventListener("touchstart", function (e) { var t = e.touches[0]; if (t) halo(t.clientX, t.clientY); }, true);
})();
`;

type Image = { fichier: string; t: number };

async function main(): Promise<void> {
  const travail = mkdtempSync(path.join(tmpdir(), "depot-hd-"));
  const images: Image[] = [];
  const reperes: Record<string, number> = {};
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({
      viewport: VIEWPORT, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, colorScheme: "light", baseURL: BASE_URL, locale: "fr-FR",
    });
    await ctx.addCookies(await cookiesDeSession());
    await ctx.addInitScript({ content: OVERLAY_TOUCH });
    const page = await ctx.newPage();
    await page.goto("/depots/nouveau");
    await page.evaluate(async () => { await document.fonts.ready; });

    // Captures en boucle à la résolution physique : le flux Page.startScreencast et Page.captureScreenshot bruts restent en
    // pixels CSS (390 px) même avec deviceScaleFactor 3 ; page.screenshot de Playwright, lui, sort en 1170 × 2532.
    // Chaque capture est horodatée à sa demande.
    const maintenant = () => Date.now() / 1000;
    let actif = true;
    let n = 0;
    const boucle = (async () => {
      while (actif) {
        const t = maintenant();
        const fichier = path.join(travail, `${String(n).padStart(5, "0")}.jpg`);
        const ok = await page.screenshot({ path: fichier, type: "jpeg", quality: 95, animations: "allow", caret: "initial" }).then(() => true, () => false);
        if (!ok) continue;
        n += 1;
        images.push({ fichier, t });
      }
    })();

    await deroule(page, (nom) => { reperes[nom] = maintenant(); });

    actif = false;
    await boucle;
    const duree = images.length > 1 ? images.at(-1)!.t - images[0].t : 0;
    console.info(`${images.length} captures, ${(images.length / Math.max(duree, 0.001)).toFixed(1)} i/s en moyenne`);
    await ctx.close();
  } finally {
    await browser.close();
  }
  if (images.length < 2) throw new Error("Aucune image reçue du flux d'écran.");
  monter(images, reperes, travail);
  rmSync(travail, { recursive: true, force: true });
  console.info(`Dépôt HD : ${SORTIE}`);
}

/** Le dépôt : on colle la phrase d'un coup (geste « coller »), on dépose, on attend la vraie génération, on montre les questions. */
async function deroule(page: Page, repere: (nom: string) => void): Promise<void> {
  await page.waitForTimeout(800);
  const champ = page.locator('textarea[name="texte"]');
  await champ.evaluate((el) => { el.setAttribute("spellcheck", "false"); }); // pas de soulignés rouges sur l'anglais
  await champ.tap();
  await page.waitForTimeout(500);
  await champ.fill(TEXTE);
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Déposer", exact: false }).first().tap();
  repere("attente-debut");
  await page.waitForURL(/\/depots\/[a-z0-9]+$/i, { timeout: 20000 }).catch(() => undefined);
  // La page du dépôt n'affiche pas les questions (choix produit : ne pas se gâcher la session), seulement leur nombre :
  // on attend « N questions écrites » sur le concept, que la page rafraîchit seule.
  await page.getByText(/questions? écrites?/).first().waitFor({ timeout: 180000 });
  repere("attente-fin");
  await page.waitForTimeout(2500);
}

/**
 * Vidéo à 30 i/s depuis les images horodatées (flux à cadence variable) : chaque image dure jusqu'à la suivante ; l'attente
 * de la génération est réduite à 0,8 s. Sortie H.264, 1170 px de large.
 */
function monter(images: Image[], reperes: Record<string, number>, travail: string): void {
  const debutAttente = (reperes["attente-debut"] ?? 0) + 0.6;
  const finAttente = (reperes["attente-fin"] ?? 0) - 0.2;
  const gardees = images.filter((im) => !(im.t > debutAttente && im.t < finAttente));
  const liste: string[] = [];
  gardees.forEach((im, k) => {
    const suivante = gardees[k + 1];
    let duree = suivante ? suivante.t - im.t : 0.5;
    if (suivante && im.t <= debutAttente && suivante.t >= finAttente) duree = 0.8; // l'attente, raccourcie
    liste.push(`file '${im.fichier.replace(/\\/g, "/")}'`, `duration ${Math.max(0.001, duree).toFixed(4)}`);
  });
  liste.push(`file '${gardees.at(-1)!.fichier.replace(/\\/g, "/")}'`);
  const concat = path.join(travail, "liste.txt");
  writeFileSync(concat, liste.join("\n"));
  mkdirSync(path.dirname(SORTIE), { recursive: true });
  const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", concat, "-vf", "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-crf", "14", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", SORTIE], { stdio: "inherit" });
  if (r.status !== 0) throw new Error("ffmpeg a échoué");
}

main().catch((e: unknown) => {
  console.error("Échec de l'enregistrement du dépôt.", e);
  process.exitCode = 1;
});
