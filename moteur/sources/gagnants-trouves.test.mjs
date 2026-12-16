import assert from "node:assert/strict";
import { test } from "node:test";

import { accueillirGagnants, completerFile, coutMatiere, ecarterDesBases, fusionnerBase, jugerBase, partDomaineBase, traiterCreateur } from "./gagnants-trouves.mjs";

const criteres = {
  planchers: { fr: 10000, en: 25000 }, ageConfirmeJours: 7,
  base: { taille: 30, min: 3, ageMinJours: 7 }, percee: { ratio: 3, partPlancher: 0.5 },
  portee: { ratio: 5 }, utilite: { ratioMin: 1, partPlancher: 0.5, enregMin: 0.035, partagesMin: 0.01, multipleCreateur: 1.5 }, flop: { ratioMax: 0.5 },
};
const maintenant = new Date("2026-12-14T07:00:00Z");
const le = maintenant.toISOString();
/** Élément brut de clockworks. */
const item = (id, vues, jours = 30) => ({ id, text: `vidéo ${id}`, createTimeISO: new Date(maintenant - jours * 86_400_000).toISOString(), authorMeta: { name: "prof" }, webVideoUrl: `https://t/${id}`, playCount: vues, videoMeta: {} });
const ordinaires = Array.from({ length: 6 }, (_, i) => item(`o${i}`, 1000 + i, 20 + i));

test("toute la base est triée et jugée, pas seulement la vidéo trouvée", async () => {
  const cibles = { g1: ["langues", "fr"], g2: ["incertaine", "fr"], g3: ["aucune", "fr"], g4: ["langues", "autre"], en: ["langues", "en"], p: ["lecteurs", "fr"] };
  const tries = [];
  const trier = async ({ contenus }) => { tries.push(...contenus.map((c) => c.id)); contenus.forEach((c) => { c.transcription = [{ text: "parole" }]; }); return Object.fromEntries(contenus.map((c) => { const [cible, langue] = cibles[c.id] ?? ["langues", "fr"]; return [c.id, { cible, langue }]; })); };
  let ecrite;
  const items = [...ordinaires, item("g1", 60000), item("g2", 50000), item("g3", 90000), item("g4", 90000), item("en", 20000), item("p", 40000, 3)];
  const r = await traiterCreateur({ createur: "prof", langue: "fr", items, le, maintenant, compte: {}, veille: {}, criteres, decouvertPar: "mot-cle", trier, avant: null, ecrire: (b) => { ecrite = b; } });
  assert.equal(tries.length, 12);
  // g3 est hors sujet, g4 pour un autre public, « en » sous le plancher anglais (25 000 vues).
  assert.deepEqual(r.gagnants.map((g) => [g.id, g.cible, g.langue, g.transcription[0].text]), [["g1", "langues", "fr", "parole"], ["g2", "incertaine", "fr", "parole"]]);
  assert.deepEqual(r.percees.map((c) => c.id), ["p"]);
  assert.equal(Math.round(r.partDomaine * 11), 9); // 11 contenus tranchés, dont g3 et g4 hors domaine
  assert.ok(ecrite.contenus.every((c) => c.transcription === undefined && c.cible));

  const strict = await traiterCreateur({ createur: "prof", langue: "fr", items, le, maintenant, compte: {}, veille: {}, criteres, decouvertPar: "mot-cle", partMin: 0.9, trier, avant: null, ecrire: () => {} });
  assert.deepEqual(strict.gagnants.map((g) => g.id), ["g1"]); // créateur trop hors du domaine : l'incertaine s'arrête là
  tries.length = 0;

  // Deuxième collecte : seul le nouveau contenu est trié, tout ce qui est relevé est rejugé.
  const r2 = await traiterCreateur({ createur: "prof", langue: "fr", items: [item("p", 80000, 8), item("n", 900)], le, maintenant, compte: {}, veille: {}, criteres, decouvertPar: "compte-suivi", trier, avant: ecrite, ecrire: () => {} });
  assert.deepEqual(tries, ["n"]);
  assert.deepEqual(r2.gagnants.map((g) => [g.id, g.cible]), [["p", "lecteurs"]]);
});

test("base fusionnée : la cible déjà triée reste ; part dans le domaine sans les incertaines", () => {
  const b = fusionnerBase({ contenus: [{ id: "1", debut: "2026-12-01", v: 1, cible: "langues", public: "fr" }] }, [{ id: "1", debut: "2026-12-01", v: 2, transcription: [] }, { id: "2", debut: "2026-12-10" }], { createur: "a", langue: "fr", le });
  assert.deepEqual(b.contenus, [{ id: "2", debut: "2026-12-10" }, { id: "1", debut: "2026-12-01", v: 2, cible: "langues", public: "fr" }]);
  assert.equal(partDomaineBase({ contenus: [{ cible: "langues", public: "fr" }, { cible: "aucune" }, { cible: "incertaine" }, {}] }), 0.5);
  assert.equal(partDomaineBase({ contenus: [{ cible: "incertaine" }] }), null);
  assert.deepEqual(jugerBase({ langue: "fr", contenus: [] }, new Set(), criteres), { gagnants: [], percees: [] });
});

const g = (id, o = {}) => ({ id, createur: "a", langue: "fr", cible: "langues", decouvert_par: "mot-cle", le, jugement: { statut: "gagnant_portee", ratio: 6 }, contenu: { id, format: "video", lien: `https://t/${id}`, texte: "t", hashtags: [], metriques: { duree: 60 } }, ...o });

test("accueil, gratuit : une fiche existante reçoit un relevé, un nouveau entre en file", async () => {
  const vu = { releves: [], file: [] };
  const s = { fiches: () => new Map([["9", "f9.md"]]), file: () => ({ 8: {} }), relever: (chemin) => vu.releves.push(chemin), mettreEnFile: async (l) => vu.file.push(...l) };
  const nouveaux = await accueillirGagnants([g("1"), g("1"), g("8"), g("9")], s);
  assert.deepEqual([nouveaux.map((x) => x.id), vu.releves, vu.file.map((x) => x.id)], [["1"], ["f9.md"], ["1"]]);
  // Un post d'un de nos comptes n'y entre jamais.
  assert.deepEqual(await accueillirGagnants([g("5", { createur: "Nous" })], { ...s, nous: () => new Map([["nous", {}]]) }), []);
});

test("matière payante : les plus anciens d'abord, sous le plafond ; le reste attend sans être perdu", async () => {
  const prix = { commentaire: 0.0005, apidojo: { parVideo: 0.0003 }, sttUsdParHeure: 0.12 };
  const muette = { ...g("1"), transcription: null };
  const parlee = { ...g("2"), transcription: [{ text: "x" }] };
  assert.ok(Math.abs(coutMatiere(muette, { prix, nombre: 10 }) - 0.0073) < 1e-9);
  assert.ok(Math.abs(coutMatiere(parlee, { prix, nombre: 10 }) - 0.005) < 1e-9);
  const vu = { videos: [], commentaires: [], complets: {} };
  const s = {
    incompletes: () => [muette, parlee, g("3")],
    videos: async ({ gagnants }) => { vu.videos.push(...gagnants.map((x) => x.id)); return { parId: { 1: { transcription: [{ text: "bonjour" }], plans: [] } }, cout: 0.002 }; },
    commentaires: async ({ gagnants, plafond, nombre }) => { vu.commentaires.push(gagnants.map((x) => x.id), plafond, nombre); return { parId: { 2: [{ texte: "bien", likes: 1 }] }, cout: 0.01 }; },
    completerMatiere: (id, m) => { vu.complets[id] = m; },
  };
  const r = await completerFile({ compte: "kairn", gestionnaire: {}, plafond: 0.015, nombre: 10, prix, s });
  assert.deepEqual([r.completes, r.enAttente, Math.round(r.cout * 1000)], [2, 1, 12]);
  assert.deepEqual(vu.videos, ["1"]);
  assert.deepEqual([vu.commentaires[0], Math.round(vu.commentaires[1] * 1000), vu.commentaires[2]], [["1", "2"], 13, 10]);
  assert.deepEqual([vu.complets[1].transcription[0].text, vu.complets[2].commentaires.length, vu.complets[3]], ["bonjour", 1, undefined]);
  assert.deepEqual(await completerFile({ compte: "kairn", gestionnaire: {}, plafond: 0, nombre: 10, prix, s }), { completes: 0, enAttente: 3, cout: 0 });
});

test("un gagnant sans cible après lecture complète sort de la base de son créateur : il n'est ni repris ni repayé", () => {
  const ecrites = [];
  const base = { createur: "a", contenus: [{ id: "1", cible: "memoire" }, { id: "2", cible: "memoire" }] };
  ecarterDesBases([{ id: "1", createur: "a" }, { id: "9", createur: "inconnu" }], { lire: (nom) => (nom === "a" ? base : null), ecrire: (b) => ecrites.push(b) });
  assert.deepEqual(ecrites.map((b) => b.contenus.map((c) => c.cible)), [["aucune", "memoire"]]);
});
