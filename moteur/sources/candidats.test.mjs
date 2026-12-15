import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { besoinPourTout, bilanCandidats, lignesCandidats, lireCandidats, noterCandidats, rythme } from "./candidats.mjs";

const le = (jour, h = "08") => new Date(`2026-12-${jour}T${h}:00:00`).toISOString();
const e = (evenement, cible, o = {}) => ({ le: le(15), evenement, createur: "x", cible, langue: "fr", ...o });

test("candidats : arrivés, jugés, en attente, expirés par cible ; une cible sans rien reste affichée", () => {
  const evenements = [e("arrive", "langues"), e("arrive", "memoire"), e("juge", "langues", { cout: 0.112 }), e("juge", "langues", { cout: 0 }), e("expire", "etudiants"), e("arrive", "incertaine")];
  const b = bilanCandidats({ evenements, enAttente: [{ cible: "memoire" }, { cible: "etudiants" }], cibles: ["langues", "memoire", "etudiants", "lecteurs"] });
  assert.deepEqual(b.map((x) => [x.cible, x.arrives, x.juges, x.payes, x.attente, x.expires]), [
    ["langues", 1, 2, 1, 0, 0], ["memoire", 1, 0, 0, 1, 0], ["etudiants", 0, 0, 0, 1, 1], ["lecteurs", 0, 0, 0, 0, 0], ["incertaine", 1, 0, 0, 0, 0],
  ]);
  assert.match(lignesCandidats(b).at(-1), /total +3 +2 +2 +1/);
  const f = join(mkdtempSync(join(tmpdir(), "candidats-")), "c.jsonl");
  noterCandidats([], f);
  assert.deepEqual(lireCandidats(0, f), []);
  noterCandidats(evenements, f);
  assert.equal(lireCandidats(Date.parse(le(16)), f).length, 0);
  assert.equal(lireCandidats(0, f).length, 6);
});

test("rythme : la facture remplace les estimations, les pubs Meta s'ajoutent, les jours sans passage comptent", () => {
  const p = (jour, poste, cout, o = {}) => ({ le: le(jour), poste, cout, ...o });
  const passages = [p(10, "decouverte", 9), p(13, "decouverte", 0.3), p(13, "comptes_suivis", 0.1), p(16, "decouverte", 0.5), p(16, "pubs_meta", 0.6), p(16, "facture", 0, { details: { total: 0.45 } })];
  const depenses = [{ le: le(13), poste: "decouverte", quoi: "sonde", cout: 0.08 }, { le: le(16), poste: "decouverte", quoi: "photo", cout: 0.02 }, { le: le(16), poste: "decouverte", quoi: "base", cout: 0.3 }];
  const r = rythme({ passages, depenses, evenements: [e("arrive", "langues"), e("arrive", "memoire", { banc: true }), e("juge", "langues", { cout: 0.1 })], depuis: le(12), maintenant: le(17, "20") });
  assert.deepEqual([r.jours, r.passages, r.candidats, r.bases, r.candidatsParPassage], [5, 2, 1, 1, 0.5]);
  assert.ok(Math.abs(r.cout - (0.4 + 0.45 + 0.6)) < 1e-9);
  assert.ok(Math.abs(r.sondesUsdParPassage - 0.05) < 1e-9);
  assert.equal(rythme({ passages, depenses, evenements: [], depuis: le(17), maintenant: le(17) }), null);
});

test("clés pour juger tout le monde : arrivées, file d'attente, sondes et postes fixes", () => {
  const mesure = { passages: 2, candidatsParPassage: 10, sondesUsdParPassage: 0.1 };
  const credits = Array.from({ length: 10 }, () => ({ reste: 5, renouvele: 5, fin: "2027-01-13T23:59:59.999Z" }));
  const b = besoinPourTout({ mesure, coutCandidat: 0.14, fixesParJour: 0.3, enAttente: 30, credits, margeParCle: 0.5, maintenant: le(15) });
  assert.ok(Math.abs(b.parJour - (1.4 + 0.1 + 0.3 + 0.14)) < 1e-9);
  assert.equal(b.cles, 3); // 58,20 $ sur 30 jours, dix clés en donnent 45, puis une partie se renouvelle le 14/01
  assert.equal(b.clesRegime, 2); // 1,80 $ par jour sans la file, soit 54 $ par cycle pour 45 $ utiles
  assert.equal(besoinPourTout({ mesure: null }), null);
});
