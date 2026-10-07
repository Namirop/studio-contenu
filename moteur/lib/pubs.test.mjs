import assert from "node:assert/strict";
import { test } from "node:test";

import { enCamelCase } from "./apify.mjs";
import {
  classer,
  depuisApify,
  empreinteMedia,
  estGagnante,
  estSignalFaible,
  fusionnerCreations,
  fusionnerParEmpreinte,
  joursDeDiffusion,
  normaliserTexte,
  regrouper,
} from "./pubs.mjs";

const AUJOURDHUI = new Date("2026-09-24T12:00:00Z");
const SELECTION = {
  joursMin: 60, joursMinAvecVariantes: 30, variantesMin: 3, exigerActive: false,
  joursPermanente: 365, porteeForte: 100000,
};

const pub = (champs) => ({
  id: "1", source: "meta_ads", collecteur: "apify", pays: "FR", annonceur: "Speechify", pageId: "9",
  debut: "2026-01-01", fin: null, actif: true, jours: 10, plateformes: ["FACEBOOK"], texte: "Salut",
  titre: "", cta: "", format: "image", videoUrl: null, imageUrl: null, creation: null, collation: 1,
  portee: null, lien: "", recherche: "", ...champs,
});

test("normaliserTexte retire casse, ponctuation et emojis, garde les accents", () => {
  assert.equal(normaliserTexte("Fatigué de LIRE ?! 📚👀  Écoutez…"), "fatigué de lire écoutez");
  assert.equal(normaliserTexte("Fatigué de lire"), normaliserTexte("fatigué, de lire !! 😍"));
});

test("jours de diffusion : jusqu'à la fin, ou jusqu'à aujourd'hui si active", () => {
  assert.equal(joursDeDiffusion("2026-07-01", "2026-08-30", AUJOURDHUI), 60);
  assert.equal(joursDeDiffusion("2026-09-01T00:00:00Z", null, AUJOURDHUI), 24);
});

test("variantes : toutes les pubs du message comptent, terminées comprises", () => {
  const groupes = regrouper([
    pub({ id: "1", texte: "Retiens tout 📚", jours: 70, actif: false }),
    pub({ id: "2", texte: "retiens TOUT !", jours: 20, format: "video", actif: false }),
    pub({ id: "3", texte: "Retiens tout.", actif: false, jours: 40 }),
    pub({ id: "4", texte: "Autre chose" }),
  ]);
  assert.equal(groupes.length, 2);
  const g = groupes.find((x) => x.pubIds.length === 3);
  assert.equal(g.variantes, 3);
  assert.equal(g.actif, false);
  assert.equal(g.jours, 70);
  // La représentante est la vidéo, même plus courte : c'est elle qu'on analyse en image.
  assert.equal(g.representante.id, "2");
});

test("collation : Meta rassemble plusieurs pubs sous une même création", () => {
  const [g] = regrouper([pub({ collation: 5, actif: false })]);
  assert.equal(g.variantes, 5);
});

test("sélection : durée seule, ou durée et variantes, campagnes terminées comprises", () => {
  assert.equal(estGagnante({ jours: 60, variantes: 1, actif: false }, SELECTION), true);
  assert.equal(estGagnante({ jours: 35, variantes: 3, actif: false }, SELECTION), true);
  assert.equal(estGagnante({ jours: 35, variantes: 2, actif: true }, SELECTION), false);
  assert.equal(estGagnante({ jours: 90, variantes: 1, actif: false }, { ...SELECTION, exigerActive: true }), false);
});

test("au-delà d'un an sans variantes ni portée : signal faible, classé après", () => {
  const permanente = { jours: 800, variantes: 1, portee: null };
  const appuyee = { jours: 800, variantes: 1, portee: ">1M" };
  const recente = { jours: 90, variantes: 1, portee: null };
  assert.equal(estSignalFaible(permanente, SELECTION), true);
  assert.equal(estSignalFaible(appuyee, SELECTION), false);
  assert.deepEqual(classer([permanente, recente, appuyee], SELECTION), [appuyee, recente, permanente]);
});

test("empreinte d'un média : l'identifiant d'asset, stable malgré l'URL signée", () => {
  const efg = Buffer.from(JSON.stringify({ xpv_asset_id: 1477423260214631 })).toString("base64");
  assert.equal(empreinteMedia(`https://video.x/v.mp4?efg=${encodeURIComponent(efg)}&oh=a`), "asset:1477423260214631");
  assert.equal(empreinteMedia("https://scontent.x/v/t39/495338_n.jpg?oh=b"), "fichier:495338_n.jpg");
  assert.equal(empreinteMedia(null), null);
});

test("traductions d'une même vidéo : un seul gagnant", () => {
  const groupes = regrouper([
    pub({ id: "1", texte: "Tired of reading?", creation: "asset:1", jours: 90 }),
    pub({ id: "2", texte: "Fatigué de lire ?", creation: "asset:1", jours: 133 }),
    pub({ id: "3", texte: "Autre vidéo", creation: "asset:2" }),
    pub({ id: "4", texte: "Même vidéo, autre page", creation: "asset:1", pageId: "10" }),
  ]);
  const fusion = fusionnerCreations(groupes);
  assert.equal(fusion.length, 3);
  const g = fusion.find((x) => x.pubIds.includes("1"));
  assert.deepEqual(g.pubIds.sort(), ["1", "2"]);
  assert.equal(g.jours, 133);
  assert.equal(g.doublons.length, 1);
});

test("secours : même durée et même première image, un seul gagnant", () => {
  const e = "f".repeat(64);
  const lignes = [
    { pays: "FR", pageId: "9", jours: 100, variantes: 1, pubIds: ["1"], mesures: { duree_s: 24.4, empreinte: e } },
    { pays: "FR", pageId: "9", jours: 80, variantes: 4, pubIds: ["2"], mesures: { duree_s: 24.6, empreinte: `0${e.slice(1)}` } },
    { pays: "FR", pageId: "9", jours: 70, variantes: 1, pubIds: ["3"], mesures: { duree_s: 31, empreinte: e } },
  ];
  const r = fusionnerParEmpreinte(lignes);
  assert.equal(r.length, 2);
  assert.equal(r[0].doublons.length, 1);
  assert.equal(r[0].variantes, 4);
});

test("pub dynamique (DCO) : texte et vidéo lus dans les cartes", () => {
  const p = depuisApify(
    {
      adArchiveID: "42", pageID: "9", pageName: "Speechify", isActive: false,
      startDate: 1746514800, endDate: 1768636800, publisherPlatform: ["FACEBOOK"],
      collationCount: 3, reachEstimate: ">1M",
      snapshot: {
        body: { text: "{{product.brand}}" }, title: "{{product.name}}", ctaText: "Install now",
        videos: [], images: [],
        cards: [
          { body: "Écoute tes livres", title: "Essai gratuit", videoHdUrl: "", videoSdUrl: "https://v/sd.mp4" },
          { body: "Autre carte", title: "", videoHdUrl: "", videoSdUrl: "" },
        ],
      },
    },
    "FR",
    AUJOURDHUI,
  );
  assert.equal(p.source, "meta_ads");
  assert.equal(p.texte, "Écoute tes livres");
  assert.equal(p.titre, "Essai gratuit");
  assert.equal(p.format, "video");
  assert.equal(p.videoUrl, "https://v/sd.mp4");
  assert.equal(p.creation, "fichier:sd.mp4");
  assert.equal(p.debut, "2025-05-06");
  assert.equal(p.jours, 256);
});

test("actor économique : snake_case ramené au format de l'officiel", () => {
  const item = enCamelCase({
    ad_archive_id: "7", page_id: "9", page_name: "Quizlet", is_active: true, start_date: 1756684800,
    end_date: 1758672000, collation_count: 2, publisher_platform: ["FACEBOOK"],
    snapshot: { body: { text: "Apprends" }, cta_text: "Install", videos: [{ video_hd_url: "https://v/hd.mp4" }] },
  });
  const p = depuisApify(item, "FR", AUJOURDHUI);
  assert.equal(p.id, "7");
  assert.equal(p.pageId, "9");
  assert.equal(p.actif, true);
  assert.equal(p.videoUrl, "https://v/hd.mp4");
  assert.equal(p.cta, "Install");
});
