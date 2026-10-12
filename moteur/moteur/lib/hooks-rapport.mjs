// moteur/lib/hooks-rapport.mjs
// Rapport de l'étude « hooks » : docs/rapport-hooks-images-ia.md + planche HTML (premières images à 0:00 et 1,5 s).
// Les chiffres et tableaux sont calculés ici à partir des tables ; les paragraphes de lecture sont rédigés à la main dans
// projets/lapiedetective/notes-hooks.json (même principe que notes-arret2.json) : ils ne contiennent pas de chiffre calculé.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { evaluerTraits, sensibilite, resumeGroupe, ecartType, TRAITS } from "./hooks-analyse.mjs";
import { contraste, confiance, liftEtNiveau } from "./hooks-stats.mjs";
import { trajectoires, RESEAU_MASCOTTE } from "./hooks-regles.mjs";
import { mediane } from "./performance.mjs";
import { replication } from "./calcul.mjs";

const lire = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const htm = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const nf = new Intl.NumberFormat("fr-FR");
const N = (v) => (v == null ? "—" : nf.format(Math.round(v)));
const D1 = (v, d = 1) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(d).replace(".", ","));
const PC = (p, d = 0) => (p == null ? "—" : `${(100 * p).toFixed(d).replace(".", ",")} %`);
const X = (v, d = 2) => (v == null || !Number.isFinite(v) ? "—" : `×${v.toFixed(v >= 10 ? 0 : d).replace(".", ",")}`);
const PT = (v) => (v == null ? "—" : `${v >= 0 ? "+" : "−"}${Math.abs(100 * v).toFixed(0)} pts`);
const tab = (entetes, lignes) => [`| ${entetes.join(" | ")} |`, `|${entetes.map(() => "---").join("|")}|`, ...lignes.map((l) => `| ${l.map(esc).join(" | ")} |`)].join("\n");
const lienTT = (r) => (r.lien ? `[${r.compte ?? "—"}](${r.lien})` : r.compte ?? "—");
const LIBELLE_NIVEAU = { "réplique": "réplique", tendance: "tendance", a_eviter: "à éviter", signature: "signature", "non concluant": "non concluant", "trop peu": "trop peu" };
const PRIX_JOUR = (ms) => new Date(ms).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const COMPTES = ["loeil.du.hibou4", "storydkr", "cacestle", "lefutetfute", "monsieur_pourquoi", "poorclean", "tincelle.mentale", "lesbonstuyaux3", "user857623571", "1min2droit", "docccash", "zentech2d"];

const nomImage = { mascotte_seule_fond_uni: "mascotte seule, fond uni", mascotte_en_situation: "mascotte en situation", scene_sans_mascotte: "scène sans mascotte", objet_seul: "objet seul", autre: "autre" };

function chargerTout(racine) {
  const P = (n) => join(racine, "projets", n, "donnees");
  const T = (n) => lire(join(P(n), "hooks", "table.json")) ?? [];
  const sel = lire(join(P("lapiedetective"), "hooks", "selection.json"));
  return {
    dirs: { lapiedetective: P("lapiedetective"), monsieurlingot: P("monsieurlingot"), nous: P("nous") },
    t12: T("lapiedetective"), lingot: T("monsieurlingot"), nous: T("nous"), sel,
    posts: lire(join(P("lapiedetective"), "mes-posts.json")),
    notes: lire(join(racine, "projets", "lapiedetective", "notes-hooks.json")) ?? {},
  };
}

const compteN = (dir, sous) => (existsSync(join(dir, "sorties", sous)) ? readdirSync(join(dir, "sorties", sous)).filter((f) => f.endsWith(".json")).length : 0);
const avantEtude = (dir, sous) => {
  const d = join(dir, "sorties", sous);
  if (!existsSync(d)) return [0, 0];
  const fs = readdirSync(d).filter((f) => f.endsWith(".json"));
  const avant = fs.filter((f) => statSync(join(d, f)).mtime < new Date("2026-10-08T00:00:00")).length;
  return [avant, fs.length - avant];
};

// ---------------------------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------------------------

function sectionEtat(D) {
  const dir = D.dirs.lapiedetective;
  const par = {};
  for (const r of D.t12) (par[r.compte] ??= []).push(r);
  const lignes = [];
  const tot = { n: 0, n0: 0, n1: 0, n2: 0, n3a: 0, n3b: 0, g: 0, a: 0, m: 0, t: 0 };
  for (const c of COMPTES) {
    const rs = par[c] ?? [];
    const ids = rs.map((r) => r.id);
    const ex = (sous) => ids.filter((id) => existsSync(join(dir, "sorties", sous, `${id}.json`)));
    const n3 = ex("niveau3");
    const n3a = n3.filter((id) => statSync(join(dir, "sorties", "niveau3", `${id}.json`)).mtime < new Date("2026-10-08T00:00:00")).length;
    const o = {
      n: ids.length, n0: ids.filter((id) => existsSync(join(dir, "analyse", `${id}.json`))).length, n1: ex("niveau1").length, n2: ex("niveau2").length,
      n3a, n3b: n3.length - n3a, g: ex("hook-grille").length, a: ex("hook-audio").length, m: rs.filter((r) => r.musique_rel_db != null).length, t: ex("hook-tailles").length,
    };
    for (const k of Object.keys(tot)) tot[k] += o[k];
    lignes.push([c, o.n, o.n0, o.n1, o.n2, o.n3a, o.n3b || "—", o.g, o.a, o.t, o.m || "—"]);
  }
  lignes.push(["**Total**", tot.n, tot.n0, tot.n1, tot.n2, tot.n3a, tot.n3b, tot.g, tot.a, tot.t, tot.m]);
  return { tot, md: tab(["Compte", "Contenus au format", "N0 transcription + mesures", "N1", "N2 sous-titres (3 images)", "N3 avant l'étude", "N3 ajouté", "Grille du hook (9 images)", "Hook audio (mots horodatés)", "Taille du texte", "Musique (demucs)"], lignes) };
}

function sectionRepartition(D) {
  const x2 = D.sel.x2.parCompte;
  const lignes = COMPTES.map((c) => {
    const s = x2[c];
    const lifts = Object.values(s.lifts).map((v) => v.lift);
    const sg = ecartType(lifts);
    return [c + (s.exclusLift ? " ᵃ" : ""), s.nVideos, s.repartition.x2, s.repartition.x3, s.repartition.x5, s.repartition.flop05, s.repartition.flop033, s.repartition.enAttente,
      `${s.reussites.length}${s.ecartees.reussites ? ` (${s.ecartees.reussites} écartées)` : ""}`, `${s.flops.length}${s.ecartees.flops ? ` (${s.ecartees.flops} écarté)` : ""}`,
      s.signal ?? "—", sg ? X(sg, 1) : "—"];
  });
  const tot = (k) => COMPTES.reduce((a, c) => a + x2[c].repartition[k], 0);
  lignes.push(["**Total**", COMPTES.reduce((a, c) => a + x2[c].nVideos, 0), tot("x2"), tot("x3"), tot("x5"), tot("flop05"), tot("flop033"), tot("enAttente"), D.sel.x2.reussites.length, D.sel.x2.flops.length, "", ""]);
  return tab(["Compte", "Vidéos", "≥ ×2", "≥ ×3", "≥ ×5", "≤ ×0,5", "≤ ×0,33", "≤ ×0,5 mais < 7 j (en attente)", "Réussites retenues (plafond 10)", "Flops retenus (plafond 10)", "Signalé", "Irrégularité (écart-type géométrique des lifts)"], lignes);
}

const modalTexte = (liste, noms = {}) => (liste ?? []).slice(0, 3).map((m) => `${noms[m.valeur] ?? m.valeur} ${PC(m.p)}`).join(" · ") || "—";

function ligneGroupe(G, nom, g) {
  return { nom, g, n: g.n };
}

function tableauSynthese(groupes) {
  const cols = groupes.map((x) => `${x.nom} (n=${x.g.n})`);
  const f = (libelle, fn) => [libelle, ...groupes.map((x) => fn(x.g))];
  const pm = (p) => (p.n ? PC(p.p) : "—");
  const med = (r, d = 1) => (r.n ? D1(r.mediane, d) : "—");
  const lignes = [
    f("**Vues** (médiane)", (g) => N(g.vues.mediane)), f("**Lift** vs médiane glissante du compte (médiane)", (g) => X(g.lift.mediane)),
    f("**a) 1re image à 0:00**", (g) => modalTexte(g.premiere_image, nomImage)), f("   dont image floue ou en fondu", (g) => pm(g.img_floue)),
    f("**b) titre fixe dès 0:00**", (g) => pm(g.titre_0s)), f("   position (si titre)", (g) => modalTexte(g.titre_position.filter((m) => m.valeur !== "aucun"))),
    f("   contenu (si titre)", (g) => modalTexte(g.titre_contenu.filter((m) => m.valeur !== "rien"))),
    f("**c) sous-titres : aucun dans les 3 s**", (g) => pm(g.st_aucun)), f("   mots affichés à la fois (médiane des écrans non vides)", (g) => med(g.st_mots_median)),
    f("   répartition 1 / 2 / 3 / 4+ mots", (g) => modalTexte(g.st_mots_tranche.filter((m) => m.valeur !== "aucun"))), f("   position", (g) => modalTexte(g.st_position.filter((m) => m.valeur !== "aucun"))),
    f("   hauteur d'une ligne, % de l'image (médiane)", (g) => g.st_hauteur?.n ? D1(g.st_hauteur.mediane) : "—"),
    f("   **phrase du hook lisible en entier avant 2 s**", (g) => pm(g.phrase_lisible)), f("   part de la phrase visible d'un coup (médiane, meilleure image ≤ 2 s)", (g) => (g.phrase_couverture.n ? PC(g.phrase_couverture.mediane) : "—")),
    f("**d) premier mot** (s, médiane)", (g) => med(g.premier_mot_s, 2)), f("   1re phrase : mots (médiane)", (g) => med(g.phrase1_mots, 0)), f("   1re phrase : durée en s (médiane)", (g) => med(g.phrase1_duree_s)), f("   1re phrase = question", (g) => pm(g.phrase1_question)),
    f("**e) coupes dans les 3 s** (médiane)", (g) => med(g.coupes_hook, 0)), f("   0 / 1 / 2+ coupes", (g) => modalTexte(g.coupes_tranche)), f("   mouvement dans l'image", (g) => pm(g.mouvement)),
    f("**f) chiffre ou somme dans le hook** (dit ou écrit)", (g) => pm(g.chiffre_hook)), f("   dit dans les 3 s", (g) => pm(g.chiffre_verbal)), f("   écrit à l'écran", (g) => pm(g.chiffre_ecrit)),
    f("**g) son original** (et non tendance)", (g) => pm(g.son_original)), f("   musique sous la voix (demucs)", (g) => pm(g.musique)),
    f("   volume (accompagnement − voix, dB, médiane)", (g) => (g.musique_rel_db.n ? D1(g.musique_rel_db.mediane) : "—")),
  ];
  return tab(["Trait", ...cols], lignes);
}

function ajouterHauteur(g, lignes) {
  g.st_hauteur = { n: lignes.filter((l) => l.st_hauteur_pct != null).length, mediane: mediane(lignes.map((l) => l.st_hauteur_pct).filter((v) => v != null)) };
  return g;
}

function groupeDe(lignes) { return ajouterHauteur(resumeGroupe(lignes), lignes); }

function ligneTrait(r) {
  const c = r.contraste, i = r.intra;
  const intra = i && i.nCreateurs ? `${X(i.lift)} · ${LIBELLE_NIVEAU[i.niveau]} (${i.haut}↑ / ${i.bas}↓ sur ${i.nCreateurs})` : i ? "trop peu de comptes (≥ 5 vidéos de chaque côté)" : "—";
  return [`${r.groupe === "p2" ? "" : `${r.groupe}) `}${r.libelle}`, `${c.kR}/${c.nR} (${PC(c.shareR)})`, `${c.kF}/${c.nF} (${PC(c.shareF)})`, PT(c.diff), c.ratio == null ? "—" : X(c.ratio),
    c.p == null ? "—" : D1(c.p, 3), c.ic ? `${PT(c.ic[0])} à ${PT(c.ic[1])}` : "—", `${c.haut}↑ / ${c.bas}↓ (sur ${c.comptesComparables}${c.pSigne != null && c.haut + c.bas >= 4 ? `, signe p ${D1(c.pSigne, 3)}` : ""})`, intra, r.confiance];
}

const ENT_TRAITS = ["Trait", "Réussites", "Flops", "Écart", "Rapport R/F", "p (Fisher)", "Intervalle 95 % (rééchantillonnage des comptes)", "Comptes ↑ / ↓ (test du signe)", "Lift intra-créateur · niveau", "Confiance"];

// ---------------------------------------------------------------------------------------------
// Point 4 : règles
// ---------------------------------------------------------------------------------------------

function regles(D, res) {
  const parCreateur = (f) => {
    const o = {};
    for (const l of D.t12) { if (l.lift == null) continue; const v = f(l); if (v == null) continue; (o[l.compte] ??= []).push({ lift: l.lift, traits: { t: v } }); }
    return o;
  };
  const ancienne = (f) => {
    const pc = parCreateur(f);
    const rep = replication(pc, "t", { minEffectif: 5 }).find((x) => x.valeur === true);
    const nVid = D.t12.filter((l) => f(l) === true).length;
    const nCmp = new Set(D.t12.filter((l) => f(l) === true).map((l) => l.compte)).size;
    const parC = Object.entries(pc).map(([c, v]) => ({ c, n: v.filter((x) => x.traits.t).length, nHors: v.filter((x) => !x.traits.t).length, ...(() => { const a = v.filter((x) => x.traits.t).map((x) => x.lift), b = v.filter((x) => !x.traits.t).map((x) => x.lift); return { liftDans: mediane(a), liftHors: mediane(b) }; })() }));
    return { rep, nVid, nCmp, parC, partVideos: nVid / D.t12.length };
  };
  const out = {};
  for (const [cle, f] of [["chiffre", (l) => l.p2_chiffre_hook], ["objet", (l) => l.p2_objet_quotidien_3s]]) out[cle] = ancienne(b(f));
  return out;
}
const b = (f) => (l) => { const v = f(l); return v == null ? null : Boolean(v); };

function sectionRegles(D, res, tr) {
  const R = regles(D, res);
  const L = [];
  const get = (cle, k = "x2") => res[k].find((r) => r.cle === cle);
  const rv = (cle) => ligneTrait(get(cle));
  const rv3 = (cle) => ligneTrait(get(cle, "x3"));
  const fmtAnc = (a, nom) => [nom, `${a.nVid} vidéos (${PC(a.partVideos)}), ${a.nCmp} comptes`, a.rep ? `${X(a.rep.ratioMedian)}` : "—", a.rep ? `${a.rep.totalSup}↑ / ${a.rep.totalInf}↓ sur ${a.rep.nCreateurs}` : "—", a.rep ? LIBELLE_NIVEAU[a.rep.niveau] : "—"];
  L.push("### 4.1 « Pas de chiffre ni de prix dans le hook » et « pas d'objet du quotidien nommé dans les 3 premières secondes »", "");
  L.push("**Origine.** Les deux règles viennent du rapport d'Arrêt 2 du 04/10/2026 (`projets/lapiedetective/rapports/rapport.md`, §1 Résumé et §3 Traits). Ce sont deux des six traits oui/non que la passe 2 (gemini-flash, sur un digest texte : légende, 1res paroles, hook visuel) a étiquetés sur chaque vidéo, avec la définition de la fiche (§5) : « chiffre ou prix dans le hook », « objet du quotidien nommé dans les 3 premières secondes ». Aucun des deux n'a été mesuré sur les images ni sur l'audio : ce sont des étiquettes de modèle sur du texte.", "");
  L.push("Chiffres du rapport du 04/10 : *chiffre ou prix dans le hook* = 35 % des vidéos, lift intra-créateur ×0,85, 1 ↑ / 6 ↓ sur 7 comptes comparables (112 vidéos, 8 comptes), niveau « à éviter » ; *objet du quotidien* = 32 % des vidéos, ×0,76, 3 ↑ / 5 ↓ sur 8 comptes (101 vidéos, 10 comptes), niveau « à éviter ». Niveau « à éviter » = ≥ 4 comptes comparables dont ≥ 60 % en baisse, sans seuil sur l'ampleur de l'effet.", "");
  L.push("**Remesure avec les mêmes étiquettes** (lift intra-créateur, vidéos avec le trait vs sans, ≥ 5 de chaque côté) :", "");
  L.push(tab(["Règle (étiquette passe 2)", "Vidéos portant le trait", "Lift médian intra-créateur", "Comptes ↑ / ↓", "Niveau"], [fmtAnc(R.chiffre, "chiffre ou prix dans le hook"), fmtAnc(R.objet, "objet du quotidien (3 s)")]), "");
  L.push("Par compte (lift médian des vidéos avec le trait / sans) :", "");
  const pc = (a) => a.parC.filter((x) => x.n >= 5 && x.nHors >= 5).map((x) => `${x.c} ${X(x.liftDans / x.liftHors)}`).join(" · ");
  L.push(`- chiffre ou prix : ${pc(R.chiffre)}`, `- objet du quotidien : ${pc(R.objet)}`, "");
  L.push("**Remesure par le contraste réussites (≥ ×2) vs flops (≤ ×0,5)** — mêmes étiquettes puis mesures directes sur le hook :", "");
  L.push(tab(ENT_TRAITS, ["p2_chiffre_hook", "chiffre_hook", "chiffre_verbal", "chiffre_ecrit", "p2_objet_quotidien"].map(rv)), "");
  L.push("Même tableau au seuil ×3 / ×0,33 (test de sensibilité) :", "");
  L.push(tab(ENT_TRAITS, ["p2_chiffre_hook", "chiffre_hook", "chiffre_verbal", "chiffre_ecrit", "p2_objet_quotidien"].map(rv3)), "");
  L.push("### 4.2 « Le réseau de mascottes en costume s'essouffle »", "");
  L.push("**Ce qui a été mesuré exactement** (rapport du 04/10, §1 et §7) : pour chaque compte, la **médiane des vues des 10 premières vidéos** (métadonnées seules, collectées à part) comparée à la **médiane des vues des 30 dernières vidéos**. Sur les quatre comptes du « réseau » (hibou, furet, tuyau-robot, renard) : trois baissent fortement, un tient. Aucun groupe témoin ni test n'accompagne la phrase « modèle en saturation ».", "");
  const lt = tr.map((t) => [t.compte + (t.reseau ? " ★" : ""), N(t.med10), N(t.med30), X(t.ratio), N(t.med30_ge14), X(t.ratio_ge14), t.rho == null ? "—" : D1(t.rho, 2), `${t.ageMedianPremieres} j → ${t.ageMedian30} j`, t.historiqueComplet ? "historique complet (chevauchement)" : ""]);
  L.push(tab(["Compte (★ = réseau à mascotte)", "Vues médianes 10 premières", "30 dernières", "Rapport", "30 dernières hors < 14 j", "Rapport (hors < 14 j)", "Corrélation date / vues (ρ, vidéos ≥ 7 j)", "Âge médian : premières → dernières", "Remarque"], lt), "");
  const med = (xs) => mediane(xs.filter((v) => v != null));
  const res_ = tr.filter((t) => t.reseau), aut = tr.filter((t) => !t.reseau && !t.historiqueComplet);
  L.push(`Médiane des rapports « 30 dernières / 10 premières » : réseau ${X(med(res_.map((t) => t.ratio)))} (4 comptes), autres comptes à historique long ${X(med(aut.map((t) => t.ratio)))} (${aut.length} comptes) ; hors vidéos de moins de 14 jours : réseau ${X(med(res_.map((t) => t.ratio_ge14)))}, autres ${X(med(aut.map((t) => t.ratio_ge14)))}.`, "");
  return { md: L.join("\n"), R };
}

// ---------------------------------------------------------------------------------------------
// Musique
// ---------------------------------------------------------------------------------------------

function sectionMusique(D) {
  const L = [];
  const sel = D.t12.filter((l) => l.statut === "haut" || l.statut === "bas");
  const mesures = D.t12.filter((l) => l.musique_rel_db != null);
  const niveaux = ["aucune", "faible", "moyenne", "forte"];
  const ligne = (nom, rs) => { const m = rs.filter((l) => l.musique_niveau); return [nom, m.length, ...niveaux.map((n) => PC(m.filter((l) => l.musique_niveau === n).length / (m.length || 1))), m.length ? D1(mediane(m.map((l) => l.musique_rel_db))) : "—"]; };
  L.push(tab(["Groupe", "Vidéos mesurées", "aucune", "faible (< −20 dB)", "moyenne (−20 à −12)", "forte (≥ −12)", "Écart accompagnement − voix, médiane (dB)"], [
    ligne("Réussites (≥ ×2)", sel.filter((l) => l.statut === "haut")), ligne("Flops (≤ ×0,5)", sel.filter((l) => l.statut === "bas")),
    ligne("Son original (141 vidéos mesurées)", mesures.filter((l) => l.son_original === true)), ligne("Son en tendance (métadonnées) — témoin positif", mesures.filter((l) => l.son_original === false)),
    ligne("monsieurlingot (13 vidéos)", D.lingot), ligne("Nos 5 vidéos — témoin négatif", D.nous)]), "");
  const n3 = mesures.filter((l) => l.musique_n3);
  const acc = n3.filter((l) => l.musique_n3.presente === l.musique_presente).length;
  const fp = n3.filter((l) => l.musique_n3.presente && !l.musique_presente).length, fn = n3.filter((l) => !l.musique_n3.presente && l.musique_presente).length;
  return { md: L.join("\n"), acc, nN3: n3.length, fp, fn, nMes: mesures.length };
}

// ---------------------------------------------------------------------------------------------
// Planche HTML
// ---------------------------------------------------------------------------------------------

function image(src, t, sortie) {
  if (existsSync(sortie)) return sortie;
  mkdirSync(join(sortie, ".."), { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", src, "-frames:v", "1", "-vf", "scale=270:-2", "-q:v", "5", sortie]);
  return sortie;
}

function sourceVideo(D, l, projetNom) {
  const dir = D.dirs[projetNom];
  for (const f of [join(dir, "videos", `${l.id}.mp4`), join(dir, "extraction", l.id, "n3.mp4")]) if (existsSync(f)) return f;
  return null;
}

function premierSousTitre(l, jusqua = 1.5) {
  const T = [0, 0.33, 0.67, 1, 1.33, 1.67, 2, 2.33, 2.67];
  const sous = l.st_texte_par_image ?? [];
  const i = sous.findIndex((s) => (s ?? "").trim());
  const a1_5 = [...sous.slice(0, 5)].reverse().find((s) => (s ?? "").trim()) ?? "";
  return { premier: i < 0 ? null : sous[i], premierS: i < 0 ? null : T[i], a1_5 };
}

function planche(D, racine, docsDir) {
  const cache = join(docsDir, "planche-hooks");
  const rows = D.t12.filter((l) => l.lift != null);
  const top = [...rows.filter((l) => l.statut === "haut")].sort((a, b) => b.lift - a.lift).slice(0, 5);
  const flop = [...rows.filter((l) => l.statut === "bas")].sort((a, b) => a.lift - b.lift).slice(0, 5);
  const lingot = [...D.lingot].sort((a, b) => b.vues - a.vues);
  const groupes = [
    { titre: "Les 5 plus grosses réussites (lift le plus haut), 12 comptes", projet: "lapiedetective", rows: top },
    { titre: "Les 5 plus gros flops (lift le plus bas, ≥ 7 jours), 12 comptes", projet: "lapiedetective", rows: flop },
    { titre: "monsieurlingot — 13 vidéos, de la plus vue à la moins vue", projet: "monsieurlingot", rows: lingot },
    { titre: "Nos 5 vidéos (La Pie Détective)", projet: "nous", rows: D.nous },
  ];
  const cartes = [];
  for (const g of groupes) {
    const cs = [];
    for (const l of g.rows) {
      const src = sourceVideo(D, l, g.projet);
      const img0 = src ? image(src, 0, join(cache, `${l.id}-0.jpg`)) : null;
      const img15 = src ? image(src, 1.5, join(cache, `${l.id}-15.jpg`)) : null;
      const b64 = (f) => (f ? `data:image/jpeg;base64,${readFileSync(f).toString("base64")}` : "");
      const st = premierSousTitre(l);
      const lbl = g.projet === "nous" ? `v${l.id.slice(-1)} — ${D.posts.videos.find((v) => v.id === l.id)?.sujet ?? ""}` : l.compte;
      cs.push(`<article class="carte"><div class="imgs"><figure><img src="${b64(img0)}" alt=""><figcaption>0:00</figcaption></figure><figure><img src="${b64(img15)}" alt=""><figcaption>1,5 s</figcaption></figure></div>` +
        `<h3>${l.lien ? `<a href="${htm(l.lien)}">${htm(lbl)}</a>` : htm(lbl)}</h3>` +
        `<p class="meta">${l.lift != null ? `lift ${X(l.lift)} · ` : ""}${N(l.vues)} vues</p>` +
        `<p class="st"><span>sous-titre à 1,5 s</span> ${st.a1_5 ? `« ${htm(st.a1_5)} »` : "<em>aucun</em>"}</p>` +
        `<p class="st"><span>1er sous-titre</span> ${st.premier ? `« ${htm(st.premier)} » à ${D1(st.premierS, 2)} s` : "<em>aucun dans les 3 s</em>"}</p>` +
        `<p class="hook"><span>1re phrase</span> ${htm(l.phrase1 ?? l.n1_hook_visuel ?? "")}</p>` +
        `<p class="tags">${[nomImage[l.premiere_image], l.titre_0s ? "titre fixe" : "", l.chiffre_hook ? "chiffre" : "", `${l.coupes_hook ?? "?"} coupe(s)`].filter(Boolean).map((t) => `<b>${htm(t)}</b>`).join("")}</p></article>`);
    }
    cartes.push(`<section><h2>${htm(g.titre)}</h2><div class="grille">${cs.join("")}</div></section>`);
  }
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Planche des hooks — 0:00 et 1,5 s</title>
<style>:root{color-scheme:light dark;--bg:#fafaf9;--fg:#1c1917;--mut:#78716c;--ca:#fff;--bd:#e7e5e4;--ac:#b45309}@media(prefers-color-scheme:dark){:root{--bg:#171412;--fg:#f5f5f4;--mut:#a8a29e;--ca:#211d1a;--bd:#3a3430;--ac:#fbbf24}}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;padding:24px 16px 64px;max-width:1500px;margin-inline:auto}h1{font-size:22px;margin:0 0 4px}header p{color:var(--mut);margin:0 0 24px;max-width:70ch}
h2{font-size:16px;margin:36px 0 12px;border-bottom:1px solid var(--bd);padding-bottom:6px}.grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.carte{background:var(--ca);border:1px solid var(--bd);border-radius:8px;padding:10px}.imgs{display:grid;grid-template-columns:1fr 1fr;gap:6px}figure{margin:0}img{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:4px;background:var(--bd);display:block}
figcaption{font-size:11px;color:var(--mut);text-align:center;margin-top:2px}h3{font-size:13px;margin:8px 0 0}h3 a{color:var(--fg)}p{margin:3px 0}.meta{color:var(--mut);font-size:12px}.st,.hook{font-size:12px}.st span,.hook span{color:var(--ac);font-weight:600;margin-right:4px}.tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.tags b{font-weight:500;font-size:11px;border:1px solid var(--bd);border-radius:99px;padding:1px 7px;color:var(--mut)}</style></head>
<body><header><h1>Premières images : 0:00 et 1,5 s</h1><p>Réussites ≥ ×2 et flops ≤ ×0,5 la médiane glissante de leur compte (10 vidéos voisines). Images tirées des vidéos (360 px pour les 12 comptes et monsieurlingot, nos fichiers finaux réduits). Document de travail privé : contient des images de comptes tiers, à ne pas publier.</p></header>${cartes.join("")}</body></html>`;
  return { html, top, flop };
}

export { chargerTout, sectionEtat, sectionRepartition, tableauSynthese, groupeDe, ligneTrait, ENT_TRAITS, sectionRegles, sectionMusique, planche, premierSousTitre, COMPTES, nomImage, RESEAU_MASCOTTE, trajectoires, evaluerTraits, sensibilite, contraste, confiance, liftEtNiveau, TRAITS, X, N, D1, PC, PT, tab, esc, PRIX_JOUR, lienTT, LIBELLE_NIVEAU, lire };
