#!/usr/bin/env node
// carrousels/scripts/calibrer-images.mjs
// Passe les images jugées par Romain le 17/12/2026 (calibrage-images.json) dans les contrôles du choix en DA b : note
// du choix final (Opus, contre le titre), test à l'aveugle (Sonnet) et contrôle du rendu (Opus). Une image est gardée
// si elle passe les trois. Le nouveau choix doit garder les bonnes et refuser les mauvaises.
//
//   node --env-file=<racine du studio>/.env carrousels/scripts/calibrer-images.mjs [--sortie rapport.md]
// Appels par claude -p (abonnement, 0 $) : environ 3 par image et 1 par carrousel.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { cheminsCompte } from "../../lib/chemins.mjs";
import { lireConfig } from "../config.mjs";
import { lireLangue } from "../langue.mjs";
import { htmlSlideB } from "../rendu-science-b.mjs";
import { classerCandidates } from "../classement.mjs";
import { testerAveugle, titresDuTest } from "../aveugle.mjs";
import { controlerRendu } from "../controle-rendu.mjs";
import { couverturesDesAutres } from "../choix-b.mjs";
import { creerBudget } from "../budget.mjs";
import { rendreCarrousel } from "../rendu.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const SORTIES = cheminsCompte("kairn").sorties;
const cas = JSON.parse(readFileSync(join(ICI, "calibrage-images.json"), "utf8")).cas;
const config = lireConfig(join(ICI, ".."));
const budget = creerBudget(config.couts.plafondUsdParCarrousel);
const args = process.argv.slice(2);
const sortie = args.includes("--sortie") ? args[args.indexOf("--sortie") + 1] : null;
const travail = join(SORTIES, "..", "calibrage-images");
mkdirSync(travail, { recursive: true });

const lignes = (v) => (Array.isArray(v) ? v.join(" ") : String(v ?? ""));
const dataUrl = (p) => `data:image/${/\.png$/i.test(p) ? "png" : "jpeg"};base64,${readFileSync(p).toString("base64")}`;

const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1080, height: 1440 } });
const controles = new Map(); // dossier → verdicts du contrôle du rendu
const resultats = [];
try {
  for (const k of cas) {
    const dossier = join(SORTIES, k.dossier);
    const carrousel = JSON.parse(readFileSync(join(dossier, "slides.json"), "utf8"));
    const i = k.slide - 1;
    const slide = carrousel.slides[i];
    const langue = lireLangue(null, carrousel.langue);
    // L'image seule, telle qu'elle est sur la slide (cadrée, en noir et blanc).
    const chemin = slide.image?.chemin;
    await page.setContent(htmlSlideB(slide, "tiktok", { plateUrl: !slide.image?.construite && chemin && existsSync(chemin) ? dataUrl(chemin) : null, langue, variante: carrousel.couverture || "titre" }), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const png = join(travail, `${k.dossier.replace(/[\\/]/g, "-")}-${k.slide}.png`);
    await page.locator(".visuel > *").first().screenshot({ path: png });

    // Note du choix final : pour une photo seulement (une image construite ne passe pas par le classement).
    let note = { note: null, raison: "image construite, pas de note" };
    if (!slide.image?.construite) {
      const candidate = { id: `calibrage:${k.slide}`, source: "perso", apercu: png, rendu: png, auteur: "", alt: "" };
      const { notes } = await classerCandidates({ ...slide, daB: true }, [candidate], null, { config, budget, gabarit: "science-b", etape: "final" });
      note = notes.get(candidate.id) ?? { note: null, raison: "" };
    }
    const aveugle = await testerAveugle(png, titresDuTest(carrousel, i, couverturesDesAutres(carrousel)));
    if (!controles.has(k.dossier)) {
      // Les slides rendues avec le code du jour (les images construites ont changé depuis le rendu d'origine).
      const rendu = join(travail, k.dossier.replace(/[\\/]/g, "-"));
      await rendreCarrousel(carrousel, { formats: ["tiktok"], dossier: rendu });
      const pngs = carrousel.slides.map((_, n) => join(rendu, "tiktok", `${String(n + 1).padStart(2, "0")}.png`));
      controles.set(k.dossier, await controlerRendu(pngs, carrousel.slides.map((s) => lignes(s.titre))));
    }
    const controle = controles.get(k.dossier).get(i) ?? { verdict: "ok", raison: "" };
    const gardee = (slide.image?.construite || note.note >= config.images.noteMin) && aveugle.ok && controle.verdict === "ok";
    const juste = gardee === (k.attendu === "bon");
    resultats.push({ ...k, titre: lignes(slide.titre), note, aveugle, controle, gardee, juste });
    console.log(`${juste ? "✓" : "✗"} ${k.attendu.padEnd(7)} ${k.dossier} slide ${k.slide} (${k.image}) : note ${note.note}, aveugle ${aveugle.ok ? "ok" : "refus"} (${aveugle.certitude}), rendu ${controle.verdict} → ${gardee ? "gardée" : "refusée"}`);
  }
} finally {
  await navigateur.close();
}

const titreAveugle = (v, n) => (n && v.titres[n - 1] ? `« ${v.titres[n - 1]} »` : "aucun");
const md = [
  "| Attendu | Image | Slide | Note (Opus) | Test à l'aveugle (Sonnet) | Rendu (Opus) | Résultat |",
  "|---|---|---|---|---|---|---|",
  ...resultats.map((r) => `| ${r.attendu} | ${r.image} | ${r.dossier} ${r.slide} « ${r.titre} » | ${r.note.note} : ${r.note.raison} | ${r.aveugle.ok ? "réussi" : "raté"}, ${titreAveugle(r.aveugle, r.aveugle.titre)} (lien ${r.aveugle.certitude}${r.aveugle.hesitation ? `, hésite avec ${titreAveugle(r.aveugle, r.aveugle.hesitation)}` : ""}) : ${r.aveugle.pourquoi} | ${r.controle.verdict}${r.controle.raison ? ` : ${r.controle.raison}` : ""} | ${r.gardee ? "gardée" : "refusée"} ${r.juste ? "✓" : "✗"} |`),
  "",
  `${resultats.filter((r) => r.juste).length} sur ${resultats.length} jugées comme Romain.`,
].join("\n");
console.log(`\n${md}`);
if (sortie) writeFileSync(sortie, md);
