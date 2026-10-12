// moteur/lib/hooks-analyse.mjs
// Analyse de l'étude « hooks » : catalogue des traits a) à g), contraste réussites / flops (×2 / ×0,5 et ×3 / ×0,33),
// lift intra-créateur, sensibilité, hypothèse des sous-titres, règles à revérifier. Pur : lit les tables, rend un objet.

import { contraste, confiance, liftEtNiveau, resumeContinu } from "./hooks-stats.mjs";
import { mediane } from "./performance.mjs";

const b = (f) => (l) => { const v = f(l); return v == null ? null : Boolean(v); };
const egal = (champ, valeur) => (l) => (l[champ] == null ? null : l[champ] === valeur);
const cat = (champ, valeur) => b(egal(champ, valeur));

/** Catalogue des traits binaires. `groupe` = lettre de la grille de Romain (a à g) ; `p2` = étiquette de la passe 2 (point 4). */
export const TRAITS = [
  { cle: "img_mascotte_seule", groupe: "a", libelle: "1re image : mascotte seule sur fond uni", f: cat("premiere_image", "mascotte_seule_fond_uni") },
  { cle: "img_mascotte_situation", groupe: "a", libelle: "1re image : mascotte en situation (décor, objet, action)", f: cat("premiere_image", "mascotte_en_situation") },
  { cle: "img_sans_mascotte", groupe: "a", libelle: "1re image : scène sans mascotte", f: cat("premiere_image", "scene_sans_mascotte") },
  { cle: "img_objet_seul", groupe: "a", libelle: "1re image : objet seul", f: cat("premiere_image", "objet_seul") },
  { cle: "img_floue", groupe: "a", libelle: "1re image floue ou en fondu", f: b((l) => l.premiere_image_floue) },
  { cle: "titre_0s", groupe: "b", libelle: "titre fixe visible dès 0:00", f: b((l) => l.titre_0s) },
  { cle: "titre_haut", groupe: "b", libelle: "titre fixe en haut", f: b((l) => (l.titre_0s == null ? null : l.titre_position === "haut")) },
  { cle: "titre_centre", groupe: "b", libelle: "titre fixe au centre", f: b((l) => (l.titre_0s == null ? null : l.titre_position === "centre")) },
  { cle: "titre_bas", groupe: "b", libelle: "titre fixe en bas", f: b((l) => (l.titre_0s == null ? null : l.titre_position === "bas")) },
  { cle: "titre_grand", groupe: "b", libelle: "titre fixe en grandes lettres (> 6,35 % de la hauteur)", f: b((l) => (l.titre_0s == null || l.titre_taille_mesuree == null ? null : l.titre_taille_mesuree === "grande")) },
  { cle: "titre_promesse", groupe: "b", libelle: "titre fixe = promesse", f: cat("titre_contenu", "promesse") },
  { cle: "titre_question", groupe: "b", libelle: "titre fixe = question", f: cat("titre_contenu", "question") },
  { cle: "titre_chiffre", groupe: "b", libelle: "titre fixe = chiffre ou somme", f: cat("titre_contenu", "chiffre_ou_somme") },
  { cle: "st_aucun", groupe: "c", libelle: "pas de sous-titres dans les 3 premières secondes", f: b((l) => (l.st_mots_tranche == null ? null : l.st_mots_ecran_max === 0)) },
  { cle: "st_1mot", groupe: "c", libelle: "sous-titres : 1 mot à la fois", f: cat("st_mots_tranche", "1 mot") },
  { cle: "st_2mots", groupe: "c", libelle: "sous-titres : 2 mots à la fois", f: cat("st_mots_tranche", "2 mots") },
  { cle: "st_3plus", groupe: "c", libelle: "sous-titres : 3 mots ou plus à la fois", f: b((l) => (l.st_mots_tranche == null ? null : l.st_mots_ecran_median >= 3)) },
  { cle: "st_centre", groupe: "c", libelle: "sous-titres au centre", f: b((l) => (l.st_position == null || l.st_mots_ecran_max === 0 ? null : l.st_position === "centre")) },
  { cle: "st_bas", groupe: "c", libelle: "sous-titres en bas", f: b((l) => (l.st_position == null || l.st_mots_ecran_max === 0 ? null : l.st_position === "bas")) },
  { cle: "st_grands", groupe: "c", libelle: "sous-titres en grandes lettres (> 5,1 % de la hauteur)", f: b((l) => (l.st_taille_mesuree == null || l.st_mots_ecran_max === 0 ? null : l.st_taille_mesuree === "grande")) },
  { cle: "st_petits", groupe: "c", libelle: "sous-titres en petites lettres (< 4,2 % de la hauteur)", f: b((l) => (l.st_taille_mesuree == null || l.st_mots_ecran_max === 0 ? null : l.st_taille_mesuree === "petite")) },
  { cle: "st_mot_avant", groupe: "c", libelle: "sous-titres : un mot mis en avant (couleur/taille)", f: b((l) => (l.st_mots_ecran_max === 0 ? null : l.st_mot_en_avant)) },
  { cle: "st_des_debut", groupe: "c", libelle: "sous-titres dès la 1re image (≤ 0,33 s)", f: b((l) => (l.st_mots_ecran_max === 0 ? null : l.st_dans_0_33s)) },
  { cle: "phrase_lisible", groupe: "c", libelle: "phrase du hook lisible en entier à l'écran avant 2 s", f: b((l) => l.phrase_lisible_2s) },
  { cle: "audio_attente", groupe: "d", libelle: "premier mot après 0,3 s", f: cat("premier_mot_tranche", "> 0,3 s") },
  { cle: "phrase_courte", groupe: "d", libelle: "1re phrase courte (≤ 8 mots)", f: cat("phrase1_tranche", "courte (≤ 8 mots)") },
  { cle: "phrase_moyenne", groupe: "d", libelle: "1re phrase moyenne (9 à 15 mots)", f: cat("phrase1_tranche", "moyenne (9 à 15)") },
  { cle: "phrase_longue", groupe: "d", libelle: "1re phrase longue (16 mots et +)", f: cat("phrase1_tranche", "longue (16 et +)") },
  { cle: "phrase_question", groupe: "d", libelle: "1re phrase = question", f: b((l) => l.phrase1_question) },
  { cle: "coupes_0", groupe: "e", libelle: "aucune coupe dans les 3 premières secondes", f: cat("coupes_hook_tranche", "0 coupe") },
  { cle: "coupes_1", groupe: "e", libelle: "1 coupe dans les 3 premières secondes", f: cat("coupes_hook_tranche", "1 coupe") },
  { cle: "coupes_2plus", groupe: "e", libelle: "2 coupes ou plus dans les 3 premières secondes", f: cat("coupes_hook_tranche", "2 coupes ou plus") },
  { cle: "mouvement", groupe: "e", libelle: "mouvement dans l'image (zoom, travelling, animation)", f: b((l) => l.mouvement_dans_image) },
  { cle: "chiffre_hook", groupe: "f", libelle: "chiffre ou somme dans le hook (dit ou écrit)", f: b((l) => l.chiffre_hook) },
  { cle: "chiffre_verbal", groupe: "f", libelle: "chiffre ou somme dit dans les 3 premières secondes", f: b((l) => (l.chiffre_hook == null ? null : l.chiffre_verbal)) },
  { cle: "chiffre_ecrit", groupe: "f", libelle: "chiffre ou somme écrit à l'écran", f: b((l) => (l.chiffre_hook == null ? null : l.chiffre_ecrit)) },
  { cle: "son_original", groupe: "g", libelle: "son original (et non son en tendance)", f: b((l) => l.son_original) },
  { cle: "musique", groupe: "g", libelle: "musique de fond sous la voix (demucs)", f: b((l) => l.musique_presente) },
  { cle: "musique_marquee", groupe: "g", libelle: "musique moyenne ou forte (≥ −20 dB sous la voix)", f: b((l) => (l.musique_niveau == null ? null : l.musique_niveau === "moyenne" || l.musique_niveau === "forte")) },
  { cle: "musique_hook", groupe: "g", libelle: "musique audible dans les 3 premières secondes (accompagnement ≥ −45 dBFS)", f: b((l) => (l.musique_acc_hook_db == null ? null : l.musique_acc_hook_db >= -45)) },
  // Étiquettes de la passe 2 (analyse de départ), pour le point 4.
  { cle: "p2_chiffre_hook", groupe: "p2", libelle: "[passe 2] chiffre ou prix dans le hook", f: b((l) => l.p2_chiffre_hook) },
  { cle: "p2_objet_quotidien", groupe: "p2", libelle: "[passe 2] objet du quotidien nommé dans les 3 premières secondes", f: b((l) => l.p2_objet_quotidien_3s) },
  { cle: "p2_question", groupe: "p2", libelle: "[passe 2] question dans le hook", f: b((l) => l.p2_question_hook) },
  { cle: "p2_tu", groupe: "p2", libelle: "[passe 2] adresse en « tu »", f: b((l) => l.p2_adresse_tu) },
  { cle: "p2_perso_img1", groupe: "p2", libelle: "[passe 2] personnage présent dès la 1re image", f: b((l) => l.p2_personnage_premiere_image) },
];

const sens = (c) => (c.diff == null ? 0 : Math.sign(c.diff));

/** Évalue tous les traits sur `lignes` (table avec statut / statut_x3 / lift). Rend { x2: [...], x3: [...] } triés par écart absolu. */
export function evaluerTraits(lignes, traits = TRAITS) {
  const res = { x2: [], x3: [] };
  for (const t of traits) {
    const ln = liftEtNiveau(lignes, t.f);
    for (const [k, cle] of [["x2", "statut"], ["x3", "statut_x3"]]) {
      const c = contraste(lignes, t.f, { cle });
      res[k].push({ cle: t.cle, groupe: t.groupe, libelle: t.libelle, contraste: c, confiance: confiance(c), intra: ln, sens: sens(c) });
    }
  }
  for (const k of ["x2", "x3"]) res[k].sort((a, c) => Math.abs(c.contraste.diff ?? 0) - Math.abs(a.contraste.diff ?? 0));
  return res;
}

/** Les traits dont la lecture change entre ×2/×0,5 et ×3/×0,33 : sens inverse, ou confiance « moyenne+ » d'un seul côté. */
export function sensibilite(res) {
  const x3 = new Map(res.x3.map((r) => [r.cle, r]));
  const rang = { "trop peu": 0, faible: 1, moyenne: 2, "élevée": 3 };
  const out = [];
  for (const a of res.x2) {
    const c = x3.get(a.cle);
    if (!c || a.contraste.diff == null || c.contraste.diff == null) continue;
    const memeSens = sens(a) === sens(c) || Math.abs(a.contraste.diff) < 0.03 || Math.abs(c.contraste.diff) < 0.03;
    const ecartConfiance = Math.abs(rang[a.confiance] - rang[c.confiance]);
    out.push({ cle: a.cle, libelle: a.libelle, x2: a, x3: c, change: !memeSens || (ecartConfiance >= 2) || ((rang[a.confiance] >= 2) !== (rang[c.confiance] >= 2)) });
  }
  return out;
}

/** Résumé par groupe pour le tableau synthèse « réussites / flops / lingot hit / lingot autres / nous ». */
export function resumeGroupe(lignes) {
  const n = lignes.length;
  const part = (f) => { const v = lignes.map(f).filter((x) => x != null); return v.length ? { n: v.length, k: v.filter(Boolean).length, p: v.filter(Boolean).length / v.length } : { n: 0, k: 0, p: null }; };
  const cont = (f) => resumeContinu(lignes, f);
  const modal = (champ) => {
    const c = {}; for (const l of lignes) if (l[champ] != null) c[l[champ]] = (c[l[champ]] ?? 0) + 1;
    const e = Object.entries(c).sort((x, y) => y[1] - x[1]);
    return e.map(([k, v]) => ({ valeur: k, n: v, p: v / lignes.filter((l) => l[champ] != null).length }));
  };
  return {
    n,
    // a)
    premiere_image: modal("premiere_image"), img_floue: part((l) => l.premiere_image_floue),
    // b)
    titre_0s: part((l) => l.titre_0s), titre_position: modal("titre_position"), titre_taille: modal("titre_taille"), titre_contenu: modal("titre_contenu"),
    // c)
    st_aucun: part((l) => (l.st_mots_tranche == null ? null : l.st_mots_ecran_max === 0)),
    st_mots_median: cont((l) => (l.st_mots_ecran_max > 0 ? l.st_mots_ecran_median : null)), st_mots_tranche: modal("st_mots_tranche"), st_position: modal("st_position"), st_taille: modal("st_taille"),
    phrase_lisible: part((l) => l.phrase_lisible_2s), phrase_couverture: cont((l) => l.phrase_couverture_2s), st_premier_s: cont((l) => l.st_premier_s),
    // d)
    premier_mot_s: cont((l) => l.premier_mot_s), phrase1_mots: cont((l) => l.phrase1_mots), phrase1_duree_s: cont((l) => l.phrase1_duree_s), phrase1_tranche: modal("phrase1_tranche"), phrase1_question: part((l) => l.phrase1_question),
    // e)
    coupes_hook: cont((l) => l.coupes_hook), coupes_tranche: modal("coupes_hook_tranche"), mouvement: part((l) => l.mouvement_dans_image),
    // f)
    chiffre_hook: part((l) => l.chiffre_hook), chiffre_verbal: part((l) => (l.chiffre_hook == null ? null : l.chiffre_verbal)), chiffre_ecrit: part((l) => (l.chiffre_hook == null ? null : l.chiffre_ecrit)),
    // g)
    son_original: part((l) => l.son_original), musique: part((l) => l.musique_presente), musique_niveau: modal("musique_niveau"), musique_rel_db: cont((l) => l.musique_rel_db),
    lift: cont((l) => l.lift), vues: cont((l) => l.vues), duree_s: cont((l) => l.duree_s),
  };
}

/** Répartition des vidéos d'un créateur (pour « qui est régulier, qui est irrégulier »). */
export function ecartType(lifts) {
  const v = lifts.filter((x) => x > 0).map(Math.log);
  if (v.length < 3) return null;
  const m = v.reduce((a, c) => a + c, 0) / v.length;
  return Math.exp(Math.sqrt(v.reduce((a, c) => a + (c - m) ** 2, 0) / (v.length - 1)));
}

export { mediane };
