// moteur/lib/hooks-table.mjs
// Table des vidéos de l'étude « hooks » : une ligne par vidéo, traits a) à g) tous calculés ou lus ici (aucun appel payant).
//   a) première image   b) titre fixe à 0:00   c) sous-titres   d) hook audio   e) changements d'image / mouvements
//   f) chiffre ou somme dans le hook (dit ou écrit)   g) son (métadonnées) et musique sous la voix (demucs)
// Sources : sorties/hook-grille (images), sorties/hook-audio (Groq mots), analyse (ffmpeg : coupes du hook),
// pilote.bruts (musicMeta), sorties/hook-musique.jsonl (demucs), sorties/niveau1 et passe2 (étiquettes déjà produites).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chargerProjet } from "./format-suite.mjs";
import { chargerNiveau1Format } from "./format.mjs";
import { lisibiliteHook, premierSousTitreS } from "./hooks-grille.mjs";
import { contientChiffre } from "./hooks-audio.mjs";
import { mediane } from "./performance.mjs";

const lire = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);

/**
 * Musique sous la voix. Mesures demucs (30 premières secondes) : rel_db = accompagnement − voix (dB), acc_db = niveau absolu de l'accompagnement
 * (dBFS), acc_actif = part des fenêtres de 0,5 s où l'accompagnement dépasse −45 dBFS.
 * Présente si l'accompagnement est audible en absolu (acc_actif ≥ 0,3 ou acc_db ≥ −45) : le seul écart relatif trompe quand la voix est
 * très basse (une voix à −30 dBFS avec un résidu à −60 donne −30 dB sans qu'il y ait de musique). Étalonnage : nos voix de synthèse sans musique
 * donnent acc_db ≈ −59 et acc_actif 0 ; les 31 vidéos au son en tendance donnent toutes acc_db ≥ −46 ou acc_actif ≥ 0,37.
 * Volume (si présente) d'après l'écart relatif : faible < −20 dB, moyenne −20 à −12, forte ≥ −12.
 */
export const SEUILS_MUSIQUE = { acc_actif: 0.3, acc_db: -45, moyenne: -20, forte: -12 };
export function niveauMusique(m) {
  if (m == null || m.rel_db == null) return null;
  const presente = (m.acc_actif ?? 0) >= SEUILS_MUSIQUE.acc_actif || (m.acc_db ?? -99) >= SEUILS_MUSIQUE.acc_db;
  if (!presente) return "aucune";
  return m.rel_db >= SEUILS_MUSIQUE.forte ? "forte" : m.rel_db >= SEUILS_MUSIQUE.moyenne ? "moyenne" : "faible";
}

/** Seuils de taille (hauteur d'une ligne, % de la hauteur de l'image) : quartiles mesurés sur les 12 comptes (sous-titres Q1 4,2 / Q3 5,1 ; titres Q1 4,3 / Q3 6,35). */
export const SEUILS_TAILLE = { sous_titre: [4.2, 5.1], titre: [4.3, 6.35] };
const tailleDe = (v, [bas, haut]) => (v == null ? null : v < bas ? "petite" : v > haut ? "grande" : "moyenne");

const nbMots = (s) => (s ?? "").trim().split(/\s+/).filter(Boolean).length;
const tranche = (v, bornes, noms) => { if (v == null) return null; const i = bornes.findIndex((b) => v <= b); return noms[i < 0 ? noms.length - 1 : i]; };

export function lireMusique(dataDir) {
  const f = join(dataDir, "sorties", "hook-musique.jsonl");
  const m = new Map();
  if (existsSync(f)) for (const l of readFileSync(f, "utf8").split("\n").filter(Boolean)) { const o = JSON.parse(l); m.set(o.id, o); }
  return m;
}

/** Une ligne par vidéo au format du projet. `liftParId` : { id: {lift, vues, med, jours} } (absent pour nous / lingot). */
export function construireTable(dataDir, config, { liftParId = {}, cotes = {}, cotes3 = {} } = {}) {
  const P = chargerProjet(dataDir, config);
  const n1 = chargerNiveau1Format(dataDir);
  const passe2 = lire(join(dataDir, "sorties", "passe2.json"))?.final ?? {};
  const musique = lireMusique(dataDir);
  const lignes = [];
  for (const x of P.comptes) {
    for (const c of x.contenus) {
      const id = c.id;
      const g = lire(join(dataDir, "sorties", "hook-grille", `${id}.json`))?.valeur ?? null;
      const au = lire(join(dataDir, "sorties", "hook-audio", `${id}.json`));
      const an = lire(join(dataDir, "analyse", `${id}.json`));
      const n3 = lire(join(dataDir, "sorties", "niveau3", `${id}.json`));
      const i0 = lire(join(dataDir, "sorties", "hook-image0", `${id}.json`));
      const titre0 = g ? (i0 ? g.titre.present && i0.titre_visible_0s : g.titre.present && g.titre.visible_des_image_1) : null;
      const tl = lire(join(dataDir, "sorties", "hook-tailles", `${id}.json`));
      const hSt = tl ? Math.max(0, ...tl.elements.filter((e) => e.role === "sous_titre").map((e) => e.hauteur_pct)) || null : null;
      const hTi = tl ? Math.max(0, ...tl.elements.filter((e) => e.role === "titre").map((e) => e.hauteur_pct)) || null : null;
      const b = x.bruts.get(id);
      const mu = musique.get(id);
      const sous = g?.sous_titres.texte_par_image ?? [];
      const nonVides = sous.map(nbMots).filter((n) => n > 0);
      const phrase = au?.phrase1 || n1[id]?.premiers_mots || "";
      const lis = g ? lisibiliteHook({ phrase, texteParImage: sous, titre: g.titre.visible_des_image_1 ? g.titre.texte : "" }) : null;
      const chiffreEcrit = g ? g.chiffre_ecrit.present : null;
      const chiffreVerbal = au ? au.chiffre_verbal_3s : contientChiffre(an?.segments_0_3?.map((s) => s.text).join(" ") ?? "");
      const tr = passe2[id]?.traits ?? {};
      const lf = liftParId[id] ?? null;
      lignes.push({
        id, compte: x.compte, lien: c.lien ?? null, dateMs: c.dateMs ?? null, jours: c.jours ?? null, vues: c.metriques?.vues ?? null, duree_s: an?.duree_s ?? c.metriques?.duree ?? null,
        lift: lf?.lift ?? null, mediane_glissante: lf?.med ?? null,
        statut: cotes[id] ?? (lf ? "normale" : null), // "haut" (réussite ×2) / "bas" (flop ×0,5) / normale
        statut_x3: cotes3[id] ?? (lf ? "normale" : null),
        // a)
        premiere_image: g?.premiere_image ?? null, premiere_image_floue: g?.premiere_image_floue ?? null, premiere_image_detail: g?.premiere_image_detail ?? null,
        // b)
        titre_0s: g ? titre0 : null,
        titre_position: titre0 ? g.titre.position : "aucun",
        titre_taille: titre0 ? g.titre.taille : "aucune",
        titre_contenu: titre0 ? g.titre.contenu : "rien",
        titre_texte: titre0 ? g.titre.texte : "",
        // c)
        st_texte_par_image: sous,
        st_mots_ecran_median: nonVides.length ? mediane(nonVides) : 0, st_mots_ecran_max: nonVides.length ? Math.max(...nonVides) : 0,
        st_mots_tranche: g ? tranche(nonVides.length ? mediane(nonVides) : 0, [0, 1, 2, 3], ["aucun", "1 mot", "2 mots", "3 mots", "4 mots ou plus"]) : null,
        st_position: g?.sous_titres.position ?? null, st_taille: g?.sous_titres.taille ?? null, st_mot_en_avant: g?.sous_titres.mot_en_avant ?? null,
        st_hauteur_pct: hSt, st_taille_mesuree: tailleDe(hSt, SEUILS_TAILLE.sous_titre), titre_hauteur_pct: titre0 ? hTi : null,
        titre_taille_mesuree: titre0 ? tailleDe(hTi, SEUILS_TAILLE.titre) : null,
        st_premier_s: g ? premierSousTitreS(sous) : null,
        st_dans_0_33s: g ? premierSousTitreS(sous) != null && premierSousTitreS(sous) <= 0.34 : null,
        phrase_lisible_2s: lis?.lisible_entier ?? null, phrase_couverture_2s: lis?.couverture_max ?? null, phrase_lisible_a_s: lis?.lisible_a_s ?? null,
        // d)
        premiers_mots: au?.premiers_mots ?? null, premier_mot_s: au?.premier_mot_s ?? null,
        premier_mot_tranche: tranche(au?.premier_mot_s, [0.1, 0.3], ["≤ 0,1 s", "0,1 à 0,3 s", "> 0,3 s"]),
        phrase1: au?.phrase1 ?? null, phrase1_mots: au?.phrase1_mots ?? null, phrase1_duree_s: au?.phrase1_duree_s ?? null, phrase1_complete: au?.phrase1_complete ?? null,
        phrase1_tranche: tranche(au?.phrase1_mots, [8, 15], ["courte (≤ 8 mots)", "moyenne (9 à 15)", "longue (16 et +)"]),
        phrase1_question: au?.question_phrase1 ?? null,
        // e)
        coupes_hook: an?.mesures?.coupes_hook ?? null,
        coupes_hook_tranche: tranche(an?.mesures?.coupes_hook, [0, 1], ["0 coupe", "1 coupe", "2 coupes ou plus"]),
        changements_image_modele: g?.changements_image ?? null, mouvement: g?.mouvement_dans_image ?? null, mouvement_dans_image: g ? g.mouvement_dans_image !== "aucun" : null,
        // f)
        chiffre_verbal: chiffreVerbal, chiffre_ecrit: chiffreEcrit, chiffre_ecrit_texte: g?.chiffre_ecrit.texte ?? "",
        chiffre_hook: g ? Boolean(chiffreVerbal || chiffreEcrit) : null,
        // g)
        son_original: b?.musicMeta ? b.musicMeta.musicOriginal === true : null,
        son_nom: b?.musicMeta ? (b.musicMeta.musicOriginal ? "son original" : `${b.musicMeta.musicName} — ${b.musicMeta.musicAuthor}`) : null,
        musique_rel_db: mu?.rel_db ?? null, musique_acc_db: mu?.acc_db ?? null, musique_rel_hook_db: mu?.rel_hook_db ?? null, musique_acc_hook_db: mu?.acc_hook_db ?? null, musique_acc_actif: mu?.acc_actif ?? null,
        musique_niveau: niveauMusique(mu), musique_presente: mu ? niveauMusique(mu) !== "aucune" : null,
        musique_n3: n3?.musique ?? null, n3: Boolean(n3),
        // étiquettes déjà produites (passe 2), pour le point 4
        p2_chiffre_hook: tr.chiffre_hook ?? null, p2_objet_quotidien_3s: tr.objet_quotidien_3s ?? null, p2_question_hook: tr.question_hook ?? null, p2_adresse_tu: tr.adresse_tu ?? null,
        p2_personnage_premiere_image: tr.personnage_premiere_image ?? null, p2_hook_visuel: passe2[id]?.hook_visuel ?? null, p2_hook_verbal: passe2[id]?.hook_verbal ?? null,
        n1_personnage: n1[id]?.personnage ?? null, n1_hook_visuel: n1[id]?.hook_visuel ?? null, n1_sujet: n1[id]?.sujet ?? null,
      });
    }
  }
  return lignes;
}
