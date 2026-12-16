/**
 * Enregistre l'exemple d'une vidéo dans l'app Kairn : une phrase, déposée pour de vrai, et tout ce qu'elle donne.
 * Lancé par kairn/montage/exemple.mjs depuis le dépôt de l'app, dont il réutilise les modules (« @/ ») sans les changer.
 *
 *   --etape verifier   rien n'est écrit : appels déjà faits aujourd'hui, dépôt déjà présent
 *   --etape generer    la seule étape payante : dépôt par l'interface, vraie génération, questions relues en base
 *   --etape filmer     gratuit : le geste (le dépôt filmé ne part pas), le concept, une question posée puis répondue
 *
 * Seul le compte de démonstration est touché, et seulement par l'ajout de ce dépôt.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
// D'abord : elle charge le .env de l'app, que la base lit dès son import
import { URL_DE_L_APPLICATION, VIEWPORTS } from "@/scripts/assets/config";
import { prisma } from "@/lib/db/client";
import { ID_DE_DEMONSTRATION } from "@/prisma/seed/compte-de-demonstration";
import { rejouer } from "@/prisma/seed/rejeu";
import { aller, attendreLeRepos, contexte, ouvrirLeNavigateur } from "@/scripts/assets/navigateur";
import { IMAGES_PAR_SECONDE, preparerLaPage, TempsPilote } from "@/scripts/assets/temps-pilote";
import type { Page } from "@playwright/test";

const arg = (nom: string) => process.argv[process.argv.indexOf(`--${nom}`) + 1] ?? "";
const PHRASE = arg("phrase");
const LANGUE = arg("langue") === "en" ? "EN" : "FR";
const SORTIE = path.resolve(arg("sortie"));
const ETAPE = arg("etape");
const FICHE = path.join(SORTIE, "exemple.json");
const DSF = VIEWPORTS.mobile.deviceScaleFactor;
/** Le geste filmé tient longtemps : le montage y coupe au rythme de la voix. */
const TENUE_MS = 4000;
const AIR = 14;

type Bande = { haut: number; bas: number };
type Vue = { fichier: string } & Bande;
type Fiche = {
  phrase: string; langue: string; genereLe: string; filmeLe?: string; modele: string; coutUsd: number; appels: number; inputId: string;
  concept: string;
  questions: { id: string; format: string; texte: string; reponse: string; payload: unknown }[];
  /** Jours avant le retour, par l'ordonnanceur de l'app (sans son brouillage) : deuxième bonne réponse, puis erreur. */
  delais: { juste: number; rate: number };
  depot?: { fichier: string; largeur: number; hauteur: number; colle: number; appui: number; fin: number } & Bande;
  resultat?: { fichier: string; largeur: number; hauteur: number } & Bande;
  /** Deux états de la même question ; l'app la recentre une fois répondue, d'où une bande par état. `reponse` : le bouton juste, sur l'état posé. */
  quiz?: { question: string; largeur: number; hauteur: number; pose: Vue; repondu: Vue; reponse: { x: number } & Bande };
};

const lireFiche = (): Fiche => JSON.parse(readFileSync(FICHE, "utf8"));
const ecrireFiche = (f: Fiche) => writeFileSync(FICHE, `${JSON.stringify(f, null, 2)}\n`);

/** Jamais la production : l'app visée est locale, et seule une base de développement porte le compte semé. */
async function verifierLaBase(): Promise<void> {
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(URL_DE_L_APPLICATION)) throw new Error("l'application visée n'est pas locale");
  const demo = await prisma.user.findUnique({ where: { id: ID_DE_DEMONSTRATION }, select: { id: true } });
  if (!demo) throw new Error("compte de démonstration absent : npm run assets:seed, dans le dépôt de l'app");
}

const depotDeLaPhrase = () =>
  prisma.input.findFirst({
    where: { userId: ID_DE_DEMONSTRATION, rawContent: PHRASE, status: "READY", atoms: { some: { variants: { some: { retiredAt: null } } } } },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true },
  });

async function verifier(): Promise<void> {
  const jour = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const quota = await prisma.aiUserQuota.findFirst({ where: { userId: ID_DE_DEMONSTRATION, day: jour } });
  console.log(JSON.stringify({ appelsDuJour: quota?.reserved ?? 0, dejaDepose: Boolean(await depotDeLaPhrase()) }));
}

/** La langue du compte décide de celle de l'interface et des questions ; remise en français à la fin. */
async function dansLaLangue(faire: () => Promise<void>): Promise<void> {
  await prisma.userSettings.update({ where: { userId: ID_DE_DEMONSTRATION }, data: { langue: LANGUE } });
  try { await faire(); }
  finally { await prisma.userSettings.update({ where: { userId: ID_DE_DEMONSTRATION }, data: { langue: "FR" } }); }
}

async function generer(): Promise<void> {
  let depot = await depotDeLaPhrase();
  if (!depot) {
    const navigateur = await ouvrirLeNavigateur();
    try {
      const ctx = await contexte(navigateur, "mobile", true);
      const page = await ctx.newPage();
      await aller(page, "/depots/nouveau");
      await page.locator("textarea#texte").fill(PHRASE);
      await page.locator('form:has(textarea#texte) button[type="submit"]').click();
      await page.waitForURL(/\/depots\/(?!nouveau)[a-z0-9]+$/i, { timeout: 60_000 });
    } finally { await navigateur.close(); }
    const limite = Date.now() + 240_000;
    while (!(depot = await depotDeLaPhrase())) {
      const rate = await prisma.input.findFirst({ where: { userId: ID_DE_DEMONSTRATION, rawContent: PHRASE, status: "FAILED" }, select: { failureReason: true } });
      if (rate) throw new Error(`l'app n'a rien tiré de cette phrase : ${rate.failureReason ?? "sans motif"}`);
      if (Date.now() > limite) throw new Error("la génération n'aboutit pas (4 minutes)");
      await new Promise((ok) => setTimeout(ok, 2000));
    }
  }
  const atomes = await prisma.atom.findMany({ where: { inputId: depot.id }, include: { variants: { where: { retiredAt: null }, orderBy: { createdAt: "asc" } } } });
  const atome = atomes.filter((a) => a.variants.length).sort((a, b) => b.variants.length - a.variants.length)[0];
  if (!atome) throw new Error("aucune question écrite");
  const jobs = await prisma.generationJob.findMany({ where: { inputId: depot.id }, select: { id: true } });
  const appels = await prisma.aiCall.findMany({ where: { jobId: { in: jobs.map((j) => j.id) } }, select: { costUsd: true, model: true, purpose: true } });
  const apres = (historique: [number, "GOOD" | "AGAIN"][]) => Math.max(1, rejouer({ variants: [], historique } as never, new Date()).card.scheduledDays);
  ecrireFiche({
    phrase: PHRASE, langue: LANGUE.toLowerCase(), genereLe: new Date().toISOString(), inputId: depot.id,
    modele: [...new Set(appels.map((a) => a.model))].join(", "), appels: appels.length,
    coutUsd: Math.round(appels.reduce((s, a) => s + Number(a.costUsd), 0) * 1e5) / 1e5,
    concept: atome.concept,
    questions: atome.variants.map((v) => ({ id: v.id, format: v.format, texte: v.question, reponse: v.answerKey, payload: v.payload })),
    // Une erreur est replanifiée à dix minutes, mais l'app ne repose pas le jour même : elle revient demain
    delais: { juste: apres([[1, "GOOD"], [0, "GOOD"]]), rate: apres([[8, "GOOD"], [7, "GOOD"], [0, "AGAIN"]]) },
  });
}

/** Haut et bas d'une zone entière, en px de la capture : du premier élément au dernier, jamais au milieu d'un texte. */
async function bande(page: Page, premier: string, dernier: string): Promise<Bande> {
  const a = await page.locator(premier).first().boundingBox();
  const b = await page.locator(dernier).first().boundingBox();
  if (!a || !b) throw new Error(`introuvable à l'écran : ${a ? dernier : premier}`);
  return { haut: Math.max(0, Math.round((a.y - AIR) * DSF)), bas: Math.round((b.y + b.height + AIR) * DSF) };
}

const ECRAN = { largeur: VIEWPORTS.mobile.width * DSF, hauteur: VIEWPORTS.mobile.height * DSF };

async function filmer(): Promise<void> {
  const fiche = lireFiche();
  const navigateur = await ouvrirLeNavigateur();
  try {
    fiche.depot = await filmerLeGeste(navigateur);

    const ctx = await contexte(navigateur, "mobile", true);
    const page = await ctx.newPage();
    await aller(page, `/depots/${fiche.inputId}`);
    await attendreLeRepos(page);
    // Le concept et son nombre de questions : la rangée « Modifier / Supprimer » ne dit rien à un spectateur
    await page.locator("#titre-concepts").evaluate((titre) => {
      const enTete = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
      window.scrollBy({ top: titre.getBoundingClientRect().top - enTete - 28, behavior: "instant" });
    });
    const resultat = await bande(page, "#titre-concepts", "#titre-concepts ~ ol > li");
    await page.screenshot({ path: path.join(SORTIE, "resultat.png") });
    fiche.resultat = { fichier: "resultat.png", ...ECRAN, ...resultat };

    // Un vrai ou faux d'abord, un QCM sinon : les deux se lisent et se répondent d'un geste
    const rang = (f: string) => ["TRUE_FALSE", "MCQ"].indexOf(f);
    const choisie = [...fiche.questions].filter((q) => rang(q.format) >= 0).sort((a, b) => rang(a.format) - rang(b.format) || a.texte.length - b.texte.length)[0];
    if (choisie) {
      const vues: Vue[] = [];
      let reponse = { x: 0, haut: 0, bas: 0 };
      for (const [etat, fichier] of [["juste", "quiz-repondu.png"], ["question", "quiz-pose.png"]] as const) {
        await aller(page, `/apercu/question/${choisie.id}?etat=${etat}`);
        await page.addStyleTag({ content: ".carte-du-dessus > div:has(button){display:none !important}" });
        await attendreLeRepos(page);
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        vues.push({ fichier, ...(await bande(page, ".carte-du-dessus", "[data-passage] ul:has(kbd)")) });
        if (etat === "juste") {
          const bonne = await page.locator("[data-passage] ul:has(kbd) button.border-lichen-deep").first().boundingBox();
          if (!bonne) throw new Error("bonne réponse introuvable à l'écran");
          reponse = { x: Math.round((bonne.x + bonne.width * 0.3) * DSF), haut: Math.round(bonne.y * DSF), bas: Math.round((bonne.y + bonne.height) * DSF) };
        }
        await page.screenshot({ path: path.join(SORTIE, fichier) });
      }
      const [repondu, pose] = vues;
      const decalage = pose.haut - repondu.haut;
      fiche.quiz = { question: choisie.id, ...ECRAN, pose, repondu, reponse: { x: reponse.x, haut: reponse.haut + decalage, bas: reponse.bas + decalage } };
    }
    await ctx.close();
  } finally { await navigateur.close(); }
  fiche.filmeLe = new Date().toISOString();
  ecrireFiche(fiche);
}

/** On colle la phrase, on appuie sur Déposer. L'envoi reste en l'air : rien n'est écrit ni payé une deuxième fois. */
async function filmerLeGeste(navigateur: Awaited<ReturnType<typeof ouvrirLeNavigateur>>): Promise<Fiche["depot"]> {
  const travail = mkdtempSync(path.join(tmpdir(), "kairn-exemple-"));
  const ctx = await contexte(navigateur, "mobile", true);
  try {
    const page = await ctx.newPage();
    let images = 0;
    const temps = new TempsPilote(page, async () => {
      await page.screenshot({
        path: path.join(travail, `${String(images++).padStart(5, "0")}.jpg`), type: "jpeg", quality: 96, animations: "allow", caret: "initial",
        style: "*{caret-color:transparent !important} ::-webkit-scrollbar{display:none} nextjs-portal{display:none !important}",
      });
    });
    const instant = () => images / IMAGES_PAR_SECONDE;
    await preparerLaPage(page);
    await page.route("**/depots/nouveau", async (route) => { if (route.request().method() !== "POST") await route.continue(); });
    await page.goto("/depots/nouveau", { waitUntil: "networkidle" });
    await page.evaluate(async () => { await document.fonts.ready; });
    await temps.figer();
    await temps.passer(900);
    const champ = page.locator("textarea#texte");
    await champ.evaluate((e: HTMLTextAreaElement) => { e.setAttribute("spellcheck", "false"); e.focus({ preventScroll: true }); });
    await temps.filmer(500);
    const colle = instant();
    await champ.fill(PHRASE);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await temps.filmer(TENUE_MS);
    const bouton = page.locator('form:has(textarea#texte) button[type="submit"]');
    const zone = await bande(page, "textarea#texte", 'form:has(textarea#texte) button[type="submit"]');
    const b = await bouton.boundingBox();
    if (!b) throw new Error("bouton Déposer introuvable");
    const appui = instant();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await temps.filmer(130);
    await page.mouse.up();
    await temps.filmer(TENUE_MS);
    const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-framerate", String(IMAGES_PAR_SECONDE), "-i", path.join(travail, "%05d.jpg"),
      "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
      "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-g", "10", "-movflags", "+faststart", path.join(SORTIE, "depot.mp4")], { stdio: "inherit" });
    if (r.status !== 0) throw new Error("ffmpeg a échoué");
    return { fichier: "depot.mp4", ...ECRAN, ...zone, colle, appui, fin: instant() };
  } finally {
    await ctx.close();
    rmSync(travail, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  await verifierLaBase();
  if (ETAPE === "verifier") return verifier();
  if (!existsSync(SORTIE)) mkdirSync(SORTIE, { recursive: true });
  if (ETAPE === "generer") return dansLaLangue(generer);
  if (ETAPE === "filmer") return dansLaLangue(filmer);
  throw new Error(`étape inconnue : ${ETAPE}`);
}

main()
  .catch((e: unknown) => { console.error(`Échec : ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
