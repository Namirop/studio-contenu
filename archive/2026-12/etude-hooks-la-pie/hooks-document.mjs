// moteur/lib/hooks-document.mjs
// Assemble docs/rapport-hooks-images-ia.md (+ planche HTML + analyse.json) à partir des tables de l'étude « hooks ».
// Voir hooks-rapport.mjs pour les sections ; les paragraphes de lecture viennent de notes-hooks.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as H from "./hooks-rapport.mjs";
import { mediane } from "./performance.mjs";

const { X, N, D1, PC, PT, tab, esc, LIBELLE_NIVEAU } = H;
const para = (notes, cle) => (Array.isArray(notes[cle]) ? notes[cle] : notes[cle] ? [notes[cle]] : [`⚠ (texte « ${cle} » à rédiger dans notes-hooks.json)`]);

function couts(D) {
  const somme = (dir, depuis) => {
    const f = join(dir, "couts.json");
    const j = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
    return j.filter((e) => !depuis || e.date >= depuis).reduce((a, e) => ({ apify: a.apify + (e.apify ?? 0), groq: a.groq + (e.groq ?? 0), modeles: a.modeles + (e.modeles ?? 0) }), { apify: 0, groq: 0, modeles: 0 });
  };
  const a = somme(D.dirs.lapiedetective, "2026-10-08"), b = somme(D.dirs.monsieurlingot), c = somme(D.dirs.nous);
  const tot = { apify: a.apify + b.apify + c.apify, groq: a.groq + b.groq + c.groq, modeles: a.modeles + b.modeles + c.modeles };
  return { a, b, c, tot, total: tot.apify + tot.groq + tot.modeles };
}

function tableauVideos(rows, extra) {
  return tab(["Vidéo", "Vues", ...extra.map((e) => e[0])], rows.map((l) => [H.lienTT(l) === l.compte ? l.id : H.lienTT(l), N(l.vues), ...extra.map((e) => e[1](l))]));
}

function sectionNous(D, notes) {
  const L = [];
  const mp = D.posts.videos;
  const T = (v) => D.nous.find((l) => l.id === v.id);
  const lignes = mp.map((v) => {
    const l = T(v);
    return [`v${v.numero} (stats : « ${v.sujet} ») → fichier ${v.dossier}`, `${N(v.vues)} / ${v.likes} / ${v.partages} / ${v.enregistrements}`, `${v.retentionPct["1s"]} / ${v.retentionPct["2s"]} / ${v.retentionPct["3s"]} %`, v.regardeMoyenPct != null ? `${v.regardeMoyenPct} %` : "—", v.dureeAffichee,
      l ? `${H.nomImage[l.premiere_image]}${l.premiere_image_floue ? " (floue)" : ""}` : "—", l ? (l.titre_0s ? `oui (${l.titre_position}, ${l.titre_contenu})` : "non") : "—",
      l ? `${l.st_mots_ecran_median} mots, ${l.st_position}, ${D1(l.st_hauteur_pct)} %` : "—", l ? `${l.phrase_lisible_2s ? "oui" : "non"} (${PC(l.phrase_couverture_2s)})` : "—",
      l ? `« ${l.premiers_mots.replace(/^[\s«"“]+/u, "")} » · ${D1(l.premier_mot_s, 2)} s · ${l.phrase1_mots} mots / ${D1(l.phrase1_duree_s)} s` : "—", l ? `${l.coupes_hook} coupe(s)${l.mouvement_dans_image ? ", mouvement" : ""}` : "—",
      l ? (l.chiffre_hook ? "oui" : "non") : "—", l ? `musique ${l.musique_niveau} (${D1(l.musique_rel_db)} dB)` : "—"];
  });
  L.push(tab(["Vidéo", "Vues / likes / partages / enreg.", "Restants à 1 s / 2 s / 3 s", "Regardé en moyenne", "Durée", "a) 1re image", "b) titre fixe 0:00", "c) sous-titres (mots, position, hauteur)", "c) phrase lisible < 2 s (part visible)", "d) hook audio", "e) coupes 0–3 s", "f) chiffre", "g) musique dans le fichier"], lignes), "");
  const r = (k) => mp.map((v) => v.retentionPct[k]);
  L.push(`Rétention moyenne de nos 5 vidéos : ${D1(r("1s").reduce((a, b) => a + b, 0) / 5, 0)} % à 1 s, ${D1(r("2s").reduce((a, b) => a + b, 0) / 5, 0)} % à 2 s, ${D1(r("3s").reduce((a, b) => a + b, 0) / 5, 0)} % à 3 s.`, "");
  return L.join("\n");
}

function sectionLingot(D, notes, res) {
  const L = [];
  const rows = [...D.lingot].sort((a, b) => b.dateMs - a.dateMs);
  const hit = D.lingot.reduce((a, l) => (l.vues > a.vues ? l : a));
  const autres = D.lingot.filter((l) => l !== hit);
  const pil = H.lire(join(D.dirs.monsieurlingot, "pilote", "monsieurlingot.json"));
  const parId = new Map(pil.contenus.map((c) => [c.id, c]));
  const brut = new Map((pil.bruts ?? []).map((x) => [String(x.id), x]));
  const m = (l) => parId.get(l.id).metriques;
  const taux = (l, k) => (m(l).vues ? m(l)[k] / m(l).vues : null);
  L.push(`Compte : ${pil.bruts[0].authorMeta.nickName} (@monsieurlingot), ${N(pil.bruts[0].authorMeta.fans)} abonnés au moment de la collecte (${pil.collecteLe.slice(0, 10)}), ${D.lingot.length} vidéos collectées, toutes entre le ${new Date(Math.min(...D.lingot.map((l) => l.dateMs))).toISOString().slice(0, 10)} et le ${new Date(Math.max(...D.lingot.map((l) => l.dateMs))).toISOString().slice(0, 10)}. Le champ « date de création du compte » de la fiche TikTok indique le 06/01/2025, ce qui ne colle pas avec « moins d'une semaine » : toutes les vidéos publiées datent d'octobre 2026.`, "");
  L.push("### Toutes les vidéos, de la plus récente à la plus ancienne", "");
  L.push(tab(["Publiée (Paris)", "Vidéo", "Vues", "Likes / vues", "Partages / vues", "Enreg. / vues", "Commentaires", "Durée", "1re image", "Titre fixe", "Sous-titres (mots, taille %)", "1re phrase (mots)", "Chiffre dans le hook"],
    rows.map((l) => [H.PRIX_JOUR(l.dateMs).replace(/^\w+ /, (s) => s.slice(0, 3) + " "), `[${(parId.get(l.id).texte ?? "").replace(/#\S+/g, "").trim().slice(0, 62)}](${l.lien})${l === hit ? " **← hit**" : ""}`, N(l.vues), PC(taux(l, "likes"), 1), PC(taux(l, "partages"), 2), PC(taux(l, "enregistrements"), 2), N(m(l).commentaires), `${l.duree_s ? Math.round(l.duree_s) : "?"} s`,
      H.nomImage[l.premiere_image], l.titre_0s ? `${l.titre_contenu} (${l.titre_position})` : "non", `${l.st_mots_ecran_median} / ${D1(l.st_hauteur_pct)}`, `${l.phrase1_mots}`, l.chiffre_hook ? `oui (${l.chiffre_verbal ? "dit" : ""}${l.chiffre_verbal && l.chiffre_ecrit ? "+" : ""}${l.chiffre_ecrit ? "écrit" : ""})` : "non"])), "");
  const med = (xs) => mediane(xs.filter((v) => v != null));
  L.push(`Médiane de ses autres vidéos : ${N(med(autres.map((l) => l.vues)))} vues ; le hit en a ${N(hit.vues)} (**${X(hit.vues / med(autres.map((l) => l.vues)), 0)}** sa médiane, ${X(hit.vues / Math.max(...autres.map((l) => l.vues)), 0)} sa meilleure autre vidéo). Taux du hit : ${PC(taux(hit, "likes"), 1)} de likes, ${PC(taux(hit, "partages"), 2)} de partages, ${PC(taux(hit, "enregistrements"), 2)} d'enregistrements, ${N(m(hit).commentaires)} commentaires (${PC(taux(hit, "commentaires"), 3)}). Médiane des autres : ${PC(med(autres.map((l) => taux(l, "likes"))), 1)} / ${PC(med(autres.map((l) => taux(l, "partages"))), 2)} / ${PC(med(autres.map((l) => taux(l, "enregistrements"))), 2)}.`, "");
  L.push("### Le hit", "");
  const n1 = H.lire(join(D.dirs.monsieurlingot, "sorties", "niveau1", `${hit.id}.json`))?.valeur;
  const n3 = H.lire(join(D.dirs.monsieurlingot, "sorties", "niveau3", `${hit.id}.json`));
  const an = H.lire(join(D.dirs.monsieurlingot, "analyse", `${hit.id}.json`));
  const b = brut.get(hit.id);
  const heureParis = H.PRIX_JOUR(hit.dateMs);
  L.push(`- **Vidéo** : [${hit.id}](${hit.lien}) — « ${n1?.premiers_mots} »`, `- **Publication** : ${heureParis} (heure de Paris), ${hit.jours} jours avant la collecte ; durée ${Math.round(hit.duree_s)} s.`,
    `- **Son** : ${hit.son_nom} ; musique sous la voix (demucs) : ${hit.musique_niveau ?? "non mesurée"} (${D1(hit.musique_rel_db)} dB sous la voix) ; musique décrite par le niveau 3 : ${n3?.musique?.presente ? `oui (${n3.musique.style}, ${n3.musique.volume})` : "non"}.`,
    `- **Sujet** : ${n1?.sujet} (angle : ${n1?.angle}).`, `- **Hook visuel** : ${n1?.hook_visuel} — 1re image classée « ${H.nomImage[hit.premiere_image]} » ; titre fixe ${hit.titre_0s ? `« ${hit.titre_texte} » (${hit.titre_position}, ${D1(hit.titre_hauteur_pct)} % de la hauteur)` : "aucun"} ; sous-titres : ${hit.st_mots_ecran_median} mot à la fois, ${hit.st_position}, ${D1(hit.st_hauteur_pct)} % de la hauteur, phrase lisible en entier avant 2 s : ${hit.phrase_lisible_2s ? "oui" : `non (${PC(hit.phrase_couverture_2s)} de la phrase visible d'un coup, sous-titre et titre fixe compris)`}.`,
    `- **Hook audio** : « ${hit.phrase1} » (${hit.phrase1_mots} mots, ${D1(hit.phrase1_duree_s)} s) ; premier mot à ${D1(hit.premier_mot_s, 2)} s ; coupes dans les 3 premières secondes : ${hit.coupes_hook} ; chiffre dans le hook : ${hit.chiffre_hook ? "oui" : "non"}.`, "");
  L.push("**Structure du script** (niveau 1 et niveau 3) : " + (n1?.structure ?? []).map((s, i) => `${i + 1}. ${s}`).join(" → ") + ".", "");
  L.push("**Texte intégral** (transcription) :", "", `> ${an?.texte_complet?.replace(/\s+/g, " ")}`, "");
  if (n3) L.push("**Relances** (niveau 3) : " + n3.relances.map((r) => `${r.seconde} s ${r.type}`).join(" ; ") + ".", "");
  const com = H.lire(join(D.dirs.monsieurlingot, "commentaires", `${hit.id}.json`));
  const t4 = H.lire(join(D.dirs.monsieurlingot, "sorties", "t4", `${hit.id}.json`));
  if (com) {
    const cats = {};
    (t4?.commentaires ?? []).forEach((x) => { cats[x.categorie] = (cats[x.categorie] ?? 0) + 1; });
    L.push(`**Commentaires** : ${N(m(hit).commentaires)} au total sur ${N(hit.vues)} vues ; ${com.commentaires.length} récupérés (les plus likés). Classement : ${Object.entries(cats).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(", ")}. Les plus likés :`, "");
    for (const c of com.commentaires.slice(0, 8)) L.push(`- ${c.likes} likes — « ${c.texte.replace(/\s+/g, " ").slice(0, 220)} »`);
    L.push("");
  }
  return { md: L.join("\n"), hit, autres };
}

/** Annexe C : pour chaque créateur, réussites vs flops sur la même grille (parts pour les traits oui/non, médianes pour les mesures). */
function annexeParCreateur(D) {
  const L = [];
  const part = (rs, f) => { const v = rs.map(f).filter((x) => x != null); return v.length ? `${PC(v.filter(Boolean).length / v.length)} (${v.filter(Boolean).length}/${v.length})` : "—"; };
  const med = (rs, f, d = 1) => { const v = rs.map(f).filter((x) => x != null && Number.isFinite(x)); return v.length ? D1(mediane(v), d) : "—"; };
  for (const c of H.COMPTES) {
    const R = D.t12.filter((l) => l.compte === c && l.statut === "haut"), F = D.t12.filter((l) => l.compte === c && l.statut === "bas");
    const s = D.sel.x2.parCompte[c];
    L.push(`### ${c}`, "", `${s.nVideos} vidéos : ${R.length} réussite${R.length > 1 ? "s" : ""}, ${F.length} flop${F.length > 1 ? "s" : ""} retenus${s.signal ? ` — **${s.signal}**` : ""}. Lift médian des réussites ${R.length ? X(mediane(R.map((l) => l.lift))) : "—"}, des flops ${F.length ? X(mediane(F.map((l) => l.lift))) : "—"}.`, "");
    const ligne = (lib, fn) => [lib, fn(R), fn(F)];
    L.push(tab(["Trait", `Réussites (n=${R.length})`, `Flops (n=${F.length})`], [
      ligne("a) 1re image : mascotte en situation", (rs) => part(rs, (l) => l.premiere_image === "mascotte_en_situation")),
      ligne("a) 1re image : mascotte seule, fond uni", (rs) => part(rs, (l) => l.premiere_image === "mascotte_seule_fond_uni")),
      ligne("a) 1re image : scène sans mascotte", (rs) => part(rs, (l) => l.premiere_image === "scene_sans_mascotte")),
      ligne("a) 1re image : objet seul", (rs) => part(rs, (l) => l.premiere_image === "objet_seul")),
      ligne("b) titre fixe dès 0:00", (rs) => part(rs, (l) => l.titre_0s)),
      ligne("b) titre : promesse ou question", (rs) => part(rs, (l) => (l.titre_0s == null ? null : l.titre_0s && (l.titre_contenu === "promesse" || l.titre_contenu === "question")))),
      ligne("b) hauteur du titre, % de l'image (médiane)", (rs) => med(rs, (l) => l.titre_hauteur_pct)),
      ligne("c) sous-titres affichés dans les 3 s", (rs) => part(rs, (l) => (l.st_mots_tranche == null ? null : l.st_mots_ecran_max > 0))),
      ligne("c) mots à la fois (médiane, écrans non vides)", (rs) => med(rs, (l) => (l.st_mots_ecran_max > 0 ? l.st_mots_ecran_median : null))),
      ligne("c) position : centre", (rs) => part(rs, (l) => (l.st_mots_ecran_max > 0 ? l.st_position === "centre" : null))),
      ligne("c) hauteur d'une ligne, % de l'image (médiane)", (rs) => med(rs, (l) => (l.st_mots_ecran_max > 0 ? l.st_hauteur_pct : null))),
      ligne("c) phrase du hook lisible en entier avant 2 s", (rs) => part(rs, (l) => l.phrase_lisible_2s)),
      ligne("d) premier mot (s, médiane)", (rs) => med(rs, (l) => l.premier_mot_s, 2)),
      ligne("d) 1re phrase : mots (médiane)", (rs) => med(rs, (l) => l.phrase1_mots, 0)),
      ligne("d) 1re phrase : durée en s (médiane)", (rs) => med(rs, (l) => l.phrase1_duree_s)),
      ligne("e) coupes dans les 3 s (médiane)", (rs) => med(rs, (l) => l.coupes_hook, 0)),
      ligne("e) mouvement dans l'image", (rs) => part(rs, (l) => l.mouvement_dans_image)),
      ligne("f) chiffre ou somme dans le hook", (rs) => part(rs, (l) => l.chiffre_hook)),
      ligne("g) son original", (rs) => part(rs, (l) => l.son_original)),
      ligne("g) musique sous la voix", (rs) => part(rs, (l) => l.musique_presente)),
    ]), "");
  }
  return L.join("\n");
}

/** Test exact de permutation (somme des rangs) : les `k` vidéos du groupe sont-elles plus vues qu'au hasard ? p unilatéral. */
function permutation(vues, indices, sens = "haut") {
  const n = vues.length, k = indices.length;
  const ordre = vues.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const rang = Array(n); ordre.forEach(([, i], r) => { rang[i] = r + 1; });
  const obs = indices.reduce((a, i) => a + rang[i], 0);
  let total = 0, extreme = 0;
  const rec = (debut, restant, somme) => {
    if (restant === 0) { total++; if (sens === "haut" ? somme >= obs : somme <= obs) extreme++; return; }
    for (let r = debut; r <= n - restant + 1; r++) rec(r + 1, restant - 1, somme + r);
  };
  rec(1, k, 0);
  return { p: extreme / total, k, n };
}

function testsLingot(D) {
  const rows = D.lingot;
  const vues = rows.map((l) => l.vues);
  const idx = (f) => rows.map((l, i) => (f(l) ? i : -1)).filter((i) => i >= 0);
  const tests = [
    ["titre fixe classé « question » par le modèle (certains sans point d'interrogation), en haut dès 0:00", idx((l) => l.titre_contenu === "question"), "haut"],
    ["titre fixe quel qu'il soit", idx((l) => l.titre_0s), "haut"],
    ["1re image « mascotte seule sur fond uni »", idx((l) => l.premiere_image === "mascotte_seule_fond_uni"), "bas"],
    ["chiffre ou somme dans le hook", idx((l) => l.chiffre_hook), "bas"],
  ];
  const L = [tab(["Trait (13 vidéos de monsieurlingot)", "Vidéos", "Vues médianes avec / sans", "Test exact de permutation (p unilatéral)"], tests.map(([nom, ids, sens]) => {
    const p = permutation(vues, ids, sens);
    const avec = mediane(ids.map((i) => vues[i])), sans = mediane(vues.filter((_, i) => !ids.includes(i)));
    return [nom, ids.length, `${N(avec)} / ${N(sans)}`, `${D1(p.p, 4)} (${sens === "haut" ? "plus vues" : "moins vues"})`];
  })), ""];
  return L.join("\n");
}

function couvertureAnnexe(D) {
  const comptes = [["monsieurlingot", D.dirs.monsieurlingot, D.lingot], ["nous", D.dirs.nous, D.nous]];
  return tab(["Projet", "Vidéos", "N0 (transcription, mesures)", "N1", "N2 (sous-titres)", "N3", "N4 (commentaires)", "Grille du hook", "Hook audio", "Taille du texte", "Musique (demucs)"], comptes.map(([nom, dir, rows]) => {
    const ex = (sous) => rows.filter((l) => existsSync(join(dir, "sorties", sous, `${l.id}.json`))).length;
    return [nom, rows.length, rows.filter((l) => existsSync(join(dir, "analyse", `${l.id}.json`))).length, ex("niveau1"), ex("niveau2"), ex("niveau3"), nom === "nous" ? "sans objet" : `${ex("t4")} (${rows.length - ex("t4")} sans commentaire)`, ex("hook-grille"), ex("hook-audio"), ex("hook-tailles"), rows.filter((l) => l.musique_rel_db != null).length];
  }));
}

export function assembler(racine, { docsDir }) {
  const D = H.chargerTout(racine);
  const notes = D.notes;
  const maintenant = new Date("2026-10-08T12:00:00Z").getTime();
  // Les tables sont reconstruites par `hooks.mjs table` ; elles sont lues telles quelles ici.
  const x2 = D.t12.filter((l) => l.statut === "haut"), f2 = D.t12.filter((l) => l.statut === "bas");
  const res = H.evaluerTraits(D.t12);
  const sens = H.sensibilite(res);
  const G = {
    R: H.groupeDe(x2), F: H.groupeDe(f2),
    LH: H.groupeDe(D.lingot.filter((l) => l.vues === Math.max(...D.lingot.map((x) => x.vues)))), LA: H.groupeDe(D.lingot.filter((l) => l.vues !== Math.max(...D.lingot.map((x) => x.vues)))),
    NOUS: H.groupeDe(D.nous),
  };
  const etat = H.sectionEtat(D);
  const tr = H.trajectoires(D.dirs.lapiedetective, H.COMPTES, maintenant);
  const reg = H.sectionRegles(D, res, tr);
  const mus = H.sectionMusique(D);
  const lingot = sectionLingot(D, notes, res);
  const co = couts(D);
  const pl = H.planche(D, racine, docsDir);
  mkdirSync(docsDir, { recursive: true });
  writeFileSync(join(docsDir, "planche-hooks-images-ia.html"), pl.html);
  const L = [];
  const comptesAvecR = H.COMPTES.filter((c) => D.sel.x2.parCompte[c].reussites.length), comptesAvecF = H.COMPTES.filter((c) => D.sel.x2.parCompte[c].flops.length);
  L.push("# Hooks : ce qui sépare une vidéo qui perce d'une vidéo qui flop (format « images IA + voix off »)", "",
    `Étude du 08/10/2026 — projet \`lapiedetective\` (12 comptes), \`monsieurlingot\` (13 vidéos), nos 5 vidéos. Analyse et rapport seulement : aucune recommandation de production. Planche des premières images : [planche-hooks-images-ia.html](planche-hooks-images-ia.html).`, "");
  L.push("## 0. Résumé", "", ...para(notes, "resume"), "");
  L.push("## 1. Méthode et définitions", "",
    "- **Réussite** = vidéo à ≥ ×2 la médiane glissante des vues de son créateur ; **flop** = ≤ ×0,5 et publiée depuis au moins 7 jours (avant, une vidéo sous la médiane est « en attente », pas un flop) ; entre les deux = normale. Médiane glissante = les 10 vidéos voisines dans le temps du même compte, hors épinglées et hors vidéos de moins de 7 jours (même calcul que toute l'étude du 04/10).",
    `- **Plafond** : au plus 10 réussites et 10 flops par compte (les plus extrêmes). Il a écarté ${COMPTES_ECARTEES(D)}. Test de sensibilité : seuils ×3 et ×0,33 (${D.sel.x3.reussites.length} réussites, ${D.sel.x3.flops.length} flops).`,
    `- **Périmètre** : ${etat.tot.n} vidéos au format (conformes et variantes) des 12 comptes, soit toutes celles qui ont un lift. Les comptes sans réussite ou sans flop sont signalés plus bas, pas forcés. poorclean (13 vidéos, sous le seuil de 15 du protocole du 04/10) n'a aucun flop ; il reste dans les tableaux de groupes mais ne pèse pas dans les lifts intra-créateur (qui exigent 5 vidéos de chaque côté).`,
    "- **Deux lectures de chaque trait.** (1) *Contraste réussites / flops* : part du trait chez les réussites vs chez les flops, rapport, test exact de Fisher, intervalle à 95 % obtenu en rééchantillonnant les **comptes** (les vidéos d'un même compte ne sont pas indépendantes), et sens de l'écart compte par compte. (2) *Lift intra-créateur* sur toutes les vidéos : lift médian des vidéos avec le trait divisé par celui des vidéos sans, dans le même compte (≥ 5 de chaque côté), puis niveau par les règles habituelles (réplique / tendance / à éviter / signature, validées dans deux moitiés de comptes).",
    "- **Confiance** : *élevée* = p < 0,05 et intervalle excluant 0 et ≥ 6 comptes comparables dont ≥ 70 % vont dans le même sens ; *moyenne* = p < 0,05, ou (p < 0,15, intervalle excluant 0, ≥ 4 comptes dont ≥ 70 % concordent) ; *faible* = le reste ; *trop peu* = moins de 5 réussites ou 5 flops renseignés, ou moins de 8 vidéos porteuses du trait. Les vidéos d'un même compte partagent style, sujets et audience : tout écart se lit d'abord comme « compte par compte », jamais comme un effet démontré.",
    "- **Mesures.** Image : 9 images par vidéo (3 par seconde de 0 à 2,67 s) décrites par qwen3-vl-32b (secours gemini-flash) ; le modèle décrit (texte lu image par image, type de plan, titre), le code décide (mots à la fois, lisibilité, coupes). Taille du texte : boîtes englobantes demandées au modèle, en % de la hauteur de l'image (une ligne), seuils = quartiles des 12 comptes. Audio : mots horodatés des 12 premières secondes (Groq whisper-large-v3-turbo) : premier mot, 1re phrase (jusqu'à la 1re ponctuation forte). Coupes : détection de plans ffmpeg (0–3 s). Chiffre : chiffres, devises, % et nombres en lettres ≥ 2 dans les paroles des 3 premières secondes, ou écrits à l'écran. Son : métadonnées TikTok (son original ou non). Musique : séparation voix / accompagnement par demucs htdemucs en local sur les 30 premières secondes, niveau = accompagnement − voix en dB (étalonnage plus bas).",
    "- **Phrase du hook lisible en entier avant 2 s** : la 1re phrase prononcée (ses 12 premiers mots au plus : personne ne lit 25 mots en 2 s) est lisible en entier si **tous** ses mots figurent ensemble sur une même image (sous-titre + titre fixe) à un instant ≤ 2 s.", "");
  L.push("## 2. État des données (point 1)", "",
    "Pour les 12 comptes (330 vidéos au format, 30 par compte au plus ; 13 à 30 selon l'âge du compte) :", "", etat.md, "",
    "Pour monsieurlingot et nos 5 vidéos (mêmes niveaux, mêmes mesures) :", "", couvertureAnnexe(D), "",
    ...para(notes, "etat"), "");
  L.push("## 3. Réussites et flops, créateur par créateur", "", H.sectionRepartition(D), "",
    "ᵃ trop peu de vidéos pour un lift fiable (13 < 15) : gardé dans les tableaux de groupes, absent des lifts intra-créateur.", "", ...para(notes, "repartition"), "");
  L.push("## 4. Tableau de synthèse : réussites, flops, monsieurlingot, nous", "",
    H.tableauSynthese([{ nom: "12 comptes — réussites (≥ ×2)", g: G.R }, { nom: "12 comptes — flops (≤ ×0,5)", g: G.F }, { nom: "monsieurlingot — hit", g: G.LH }, { nom: "monsieurlingot — 12 autres", g: G.LA }, { nom: "Nous (5 vidéos)", g: G.NOUS }]), "",
    "Les « mots à la fois » ne comptent que les écrans où un sous-titre est affiché. La part de phrase visible d'un coup est le plus grand pourcentage de mots de la 1re phrase présents ensemble à l'écran avant 2 s.", "", ...para(notes, "synthese"), "");
  const top = res.x2.filter((r) => r.groupe !== "p2" && r.contraste.nR >= 5 && r.contraste.nF >= 5 && r.contraste.kR + r.contraste.kF >= 8 && Math.abs(r.contraste.diff ?? 0) >= 0.05);
  L.push("## 5. Les traits qui séparent le plus réussites et flops", "",
    "Traits triés par écart de part entre réussites et flops (seuil ×2 / ×0,5), hors traits portés par moins de 8 vidéos ou écart inférieur à 5 points :", "",
    H.esc("") + tab(H.ENT_TRAITS, top.map(H.ligneTrait)), "",
    `**Tous les traits** (${res.x2.length}) sont dans le tableau détaillé en annexe A.`, "",
    ...para(notes, "lecture_traits"), "");
  const chg = sens.filter((s) => s.change);
  L.push("### 5.1 Sensibilité au seuil (×2 / ×0,5 contre ×3 / ×0,33)", "",
    tab(["Trait", "Écart ×2 / ×0,5", "Confiance", "Écart ×3 / ×0,33", "Confiance", "La lecture change ?"], sens.filter((s) => s.x2.groupe !== "p2").sort((a, b) => Math.abs(b.x3.contraste.diff ?? 0) - Math.abs(a.x3.contraste.diff ?? 0)).slice(0, 16).map((s) => [`${s.x2.groupe}) ${s.libelle}`, PT(s.x2.contraste.diff), s.x2.confiance, PT(s.x3.contraste.diff), s.x3.confiance, s.change ? "**oui**" : "non"])), "",
    `Traits dont la lecture change (sens inversé, ou passage entre « faible » et « moyenne ou plus ») : ${chg.length ? chg.map((s) => s.libelle).join(" ; ") : "aucun"}.`, "",
    ...para(notes, "sensibilite"), "");
  // Sous-titres
  const lis = res.x2.find((r) => r.cle === "phrase_lisible"), lis3 = res.x3.find((r) => r.cle === "phrase_lisible");
  const un = res.x2.find((r) => r.cle === "st_1mot"), aucun = res.x2.find((r) => r.cle === "st_aucun"), titre = res.x2.find((r) => r.cle === "titre_0s");
  const parCompteLis = H.COMPTES.map((c) => { const rs = D.t12.filter((l) => l.compte === c && l.phrase_lisible_2s != null); return [c, rs.length, PC(rs.filter((l) => l.phrase_lisible_2s).length / (rs.length || 1)), D1(mediane(rs.map((l) => l.st_mots_ecran_median)), 0), D1(mediane(rs.map((l) => l.phrase1_mots)), 0)]; });
  L.push("## 6. L'hypothèse des sous-titres (c)", "",
    "Hypothèse : des sous-titres de 1 à 3 mots n'affichent que des fragments de la phrase du hook (« SI TON AVION »), donc le spectateur ne lit pas l'accroche avant de partir.", "",
    tab(["Mesure", "Réussites", "Flops", "Écart", "p", "Comptes ↑ / ↓", "Confiance"], [lis, lis3, un, aucun, titre].filter(Boolean).map((r, i) => [`${i === 1 ? "(seuil ×3) " : ""}${r.libelle}`, `${r.contraste.kR}/${r.contraste.nR} (${PC(r.contraste.shareR)})`, `${r.contraste.kF}/${r.contraste.nF} (${PC(r.contraste.shareF)})`, PT(r.contraste.diff), D1(r.contraste.p, 3), `${r.contraste.haut}↑ / ${r.contraste.bas}↓ (sur ${r.contraste.comptesComparables})`, r.confiance])), "",
    "Par compte : part des vidéos dont la 1re phrase est lisible en entier avant 2 s, mots à la fois (médiane) et longueur de la 1re phrase (médiane) :", "",
    tab(["Compte", "Vidéos", "Phrase lisible < 2 s", "Mots à la fois", "Mots de la 1re phrase"], parCompteLis), "",
    ...para(notes, "verdict_soustitres"), "");
  L.push("## 7. Musique et ambiance (point 3)", "",
    `**Ce qui existait** : le son de chaque contenu dans les métadonnées TikTok (original ou non, titre, auteur) et, pour 114 vidéos, la description de la musique par le niveau 3 (modèle qui écoute la vidéo). Le champ « musique » de l'analyse automatique (oui / inconnu) ne mesurait que la présence d'une piste audio, pas une musique. **Ce qui manquait** : une mesure fiable de la musique sous la voix, sur les réussites et flops. **Fait** : les 141 vidéos de la sélection ont été passées dans demucs (htdemucs, CPU, 30 premières secondes de l'audio déjà extrait, 0 $ ; ~15 s de calcul par vidéo) : niveau de la voix, niveau de l'accompagnement (batterie + basse + autres), et leur écart en dB. Pas de re-téléchargement : l'audio était déjà sur disque.`, "",
    "**Règle de décision et étalonnage.** Une musique est *présente* si l'accompagnement séparé est audible en absolu (dépasse −45 dBFS dans ≥ 30 % des fenêtres de 0,5 s, ou niveau médian ≥ −45 dBFS) : l'écart relatif seul trompe quand la voix est très basse (voix à −30 dBFS, résidu à −60 : −30 dB d'écart, aucune musique). Le volume (si présente) se lit sur l'écart accompagnement − voix : faible < −20 dB, moyenne −20 à −12, forte ≥ −12. **Témoin négatif** : nos 5 vidéos (voix de synthèse seule, passées dans la même chaîne 16 kHz mono) : −35 dB d'écart, accompagnement à −59 dBFS, actif 0 %. **Témoin positif** : les 31 vidéos dont le son TikTok n'est pas un son original (musique tierce) sont toutes détectées (0 faux négatif). Zone grise : une dizaine de vidéos entre 10 et 30 % de fenêtres actives (musique très discrète ou bruit) sont classées « aucune ».", "",
    mus.md, "",
    `Accord avec la description du niveau 3 : ${mus.acc} vidéos sur ${mus.nN3} (${PC(mus.acc / (mus.nN3 || 1))}) ; le niveau 3 annonce de la musique que demucs n'entend pas dans ${mus.fp} cas et l'inverse dans ${mus.fn} cas. Le style de la musique n'a été relevé que par le niveau 3 (texte libre, peu fiable) ; la séparation donne la présence et le volume, pas le style.`, "",
    ...para(notes, "lecture_musique"), "");
  L.push("## 8. Les règles à revérifier (point 4)", "", reg.md, "", ...para(notes, "verdicts_regles"), "");
  L.push("## 9. Nos 5 vidéos sur la même grille (point 5)", "", sectionNous(D, notes), "", ...para(notes, "lecture_nous"), "");
  L.push("## 10. monsieurlingot (point 6)", "", lingot.md, "", "### Ce qui change entre le hit et ses 12 autres vidéos, et ce que les 13 vidéos disent entre elles", "", testsLingot(D), "", ...para(notes, "lecture_lingot"), "");
  L.push("## 11. Ce qui est solide, ce qui ne l'est pas", "", ...para(notes, "solide"), "");
  L.push("## 12. Limites et anomalies", "", ...para(notes, "limites"), "");
  L.push("## 13. Coût réel", "",
    tab(["Poste", "Apify", "Transcription Groq", "Modèles (OpenRouter)", "Total"], [
      ["12 comptes — étude (08/10)", `${D1(co.a.apify, 2)} $`, `${D1(co.a.groq, 2)} $`, `${D1(co.a.modeles, 2)} $`, `${D1(co.a.apify + co.a.groq + co.a.modeles, 2)} $`],
      ["monsieurlingot (collecte, niveaux 0 à 4, grille, audio)", `${D1(co.b.apify, 2)} $`, `${D1(co.b.groq, 2)} $`, `${D1(co.b.modeles, 2)} $`, `${D1(co.b.apify + co.b.groq + co.b.modeles, 2)} $`],
      ["Nos 5 vidéos", `${D1(co.c.apify, 2)} $`, `${D1(co.c.groq, 2)} $`, `${D1(co.c.modeles, 2)} $`, `${D1(co.c.apify + co.c.groq + co.c.modeles, 2)} $`],
      ["**Total**", `**${D1(co.tot.apify, 2)} $**`, `**${D1(co.tot.groq, 2)} $**`, `**${D1(co.tot.modeles, 2)} $**`, `**${D1(co.total, 2)} $**`]]), "",
    "Musique (demucs) : local, 0 $. Mesuré dans `couts.json` de chaque projet (étapes `hooks-*`). Rien n'a dépassé les plafonds du projet (Apify 8 $, OpenRouter 9 $).", "");
  L.push("## Annexe A — tous les traits (×2 / ×0,5)", "", tab(H.ENT_TRAITS, res.x2.map(H.ligneTrait)), "",
    "## Annexe B — tous les traits (×3 / ×0,33)", "", tab(H.ENT_TRAITS, res.x3.map(H.ligneTrait)), "",
    "## Annexe C — créateur par créateur : réussites vs flops sur la grille a) à g)", "", annexeParCreateur(D), "");
  return { md: L.join("\n"), D, res, sens, G, co, pl };
}

function COMPTES_ECARTEES(D) {
  const x = D.sel.x2.parCompte;
  const r = Object.values(x).reduce((a, s) => a + s.ecartees.reussites, 0), f = Object.values(x).reduce((a, s) => a + s.ecartees.flops, 0);
  const det = Object.values(x).filter((s) => s.ecartees.reussites || s.ecartees.flops).map((s) => `${s.compte} : ${s.ecartees.reussites} réussite${s.ecartees.reussites > 1 ? "s" : ""}, ${s.ecartees.flops} flop${s.ecartees.flops > 1 ? "s" : ""}`).join(", ");
  return `${r} réussite${r > 1 ? "s" : ""} et ${f} flop${f > 1 ? "s" : ""} au total (${det})`;
}
