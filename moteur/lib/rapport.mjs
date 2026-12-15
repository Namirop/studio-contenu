// lib/rapport.mjs
// Rapport Markdown daté et CSV brut des gagnants, toutes sources. Chaque source a sa section
// (colonnes propres à ce qu'elle mesure) ; les angles, les nouveautés et les tests sont communs,
// pour comparer les sources entre elles.

import { writeFileSync } from "node:fs";
import { join, relative } from "node:path";

import { FORMATS_TIKTOK, FORMATS_VIDEO } from "./analyse.mjs";
import { usd } from "./budget-veille.mjs";
import { acteurDe } from "./marques.mjs";

const cellule = (v) => String(v ?? "—").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim() || "—";
const court = (v, n = 160) => {
  const t = Array.from(String(v ?? "").replace(/\s+/g, " ").trim());
  return t.length > n ? `${t.slice(0, n - 1).join("")}…` : t.join("");
};
const pct = (x) => (x == null ? "—" : `${(x * 100).toFixed(1)} %`);
const nombre = (n) => (n == null ? "—" : Number(n).toLocaleString("fr-FR"));
const libelleAngle = (a, angles) => {
  if (!a) return "non analysé";
  const libelle = angles[a.angle]?.libelle ?? a.angle;
  return a.angle === "autre" && a.angle_precision ? `${libelle} : ${a.angle_precision}` : libelle;
};
const statut = (l) => `${l.actif ? "active" : "terminée"}${l.signalFaible ? " · permanente, signal faible" : ""}`;
// La base est toujours écrite : « ×12 likes » (face à la moyenne de likes du créateur) et « ×7 vues »
// (face à la médiane de ses vues) ne se comparent pas.
const surperformance = (sp) =>
  !sp ? "—" : `×${sp.multiplicateur.toFixed(1)} ${sp.base === "mediane" ? "vues" : "likes"}`;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const LIBELLE_COURT = { meta_ads: "Meta", tiktok_organique: "TikTok" };

/**
 * `sections` : [{ source, lignes, reprisDu, notes }] dans l'ordre des sources. `lignes` : gagnants,
 * chacun avec `analyse`, `mesures`, `nouveau`, `erreur` éventuelle, et ce que la source ajoute
 * (signalFaible et doublons pour Meta ; metriques, surperformance, paroles et fiche pour TikTok).
 */
export function ecrireRapport({ racine, date, sections, contexte }) {
  const { reglages, angles } = contexte;
  const dossierRapports = join(racine, "rapports");
  const toutes = sections.flatMap((s) => s.lignes);
  const analysees = toutes.filter((l) => l.analyse);
  const md = [];

  // ── En-tête ──
  md.push(`# Veille concurrentielle — ${date}`, "");
  for (const s of sections) {
    const etat = !s.reprise ? "collectée" : s.reprisDu ? `pas de collecte cette fois, gagnants repris du ${s.reprisDu}` : "pas de collecte cette fois, aucun instantané antérieur";
    md.push(`- **${s.source.libelle}** : ${etat} · ${s.lignes.length} gagnants, ${s.lignes.filter((l) => l.analyse).length} analysés`);
  }
  md.push("");

  const c = contexte.couts;
  md.push("**Coûts**", "");
  md.push(
    `- Cette exécution : collecte payée ${usd(c.execution.apify)}, Claude ${usd(c.execution.claude)} ` +
      `(dont tri ${usd(c.tri)}, commentaires ${usd(c.paroles)}), transcription ${usd(c.execution.groq)} — ` +
      `**total ${usd(c.execution.apify + c.execution.claude + c.execution.groq)}**`,
    `- Cumul de ${MOIS[Number(date.slice(5, 7)) - 1]} : **${usd(c.mois.total)}** sur ${c.mois.executions} exécution(s) ` +
      `(collecte ${usd(c.mois.apify)}, Claude ${usd(c.mois.claude)}, transcription ${usd(c.mois.groq)})`,
    "",
  );

  if (contexte.collectes.length) {
    md.push("**Collecte**", "");
    for (const col of contexte.collectes) {
      const origine = col.lancees
        ? `${col.lancees} recherche(s) lancée(s), ${col.payees} résultats payés (${usd(col.cout)})${col.enCache ? `, ${col.enCache} reprise(s) du cache` : ""}`
        : `${col.enCache} recherche(s) reprises du cache (gratuit)`;
      md.push(`- ${col.pays} : ${origine} ; ${col.uniques} contenus distincts, ${col.gardees} gardés.`);
      for (const s of col.secours) md.push(`  - secours : ${s.quoi} (${s.raison}) → ${s.pubs} résultats`);
    }
    md.push("");
  }

  // ── Sections par source ──
  let numero = 0;
  let legendeFaite = false;
  const legende = () => {
    if (legendeFaite) return [];
    legendeFaite = true;
    return ["", `*Angles : ${Object.values(angles).map((a) => `**${a.libelle}** — ${a.exemple}`).join(" · ")}.*`];
  };
  const annexeMeta = [];
  for (const s of sections) {
    numero++;
    md.push(`## ${numero}. ${s.source.libelle}`, "");
    if (s.reprise) {
      md.push(
        s.reprisDu
          ? `*Pas de collecte à cette exécution (fréquence propre à la source) : gagnants de la collecte du ${s.reprisDu}.*`
          : "*Pas de collecte à cette exécution (fréquence propre à la source), et pas encore d'instantané à reprendre.*",
        "",
      );
    }
    if (!s.lignes.length) {
      if (!s.reprise) md.push("Aucun gagnant.", "");
      continue;
    }
    if (s.source.id === "tiktok_organique") {
      md.push(...sectionTiktok(s, contexte, dossierRapports), ...legende(), "");
    } else {
      const { principal, annexe } = repartir(s.lignes, reglages.lignesParAnnonceur);
      annexeMeta.push(...annexe);
      md.push(
        `Critère : ≥ ${contexte.selection.joursMin} jours de diffusion, ou ≥ ${contexte.selection.joursMinAvecVariantes} jours avec ≥ ${contexte.selection.variantesMin} variantes, campagnes terminées comprises. ` +
          `Au-delà de ${contexte.selection.joursPermanente} jours sans variantes ni forte portée : « permanente, signal faible », classée après.`,
        "",
        ...tableauMeta(principal, angles),
        ...legende(),
        "",
      );
      const reunies = Map.groupBy(s.lignes.filter((l) => l.marque && l.marque !== l.annonceur), (l) => l.marque);
      for (const [marque, ls] of reunies) md.push(`Pages comptées comme une seule marque, ${marque} : ${[...new Set(ls.map((l) => l.annonceur))].join(", ")}.`, "");
      if (annexe.length) md.push(`${annexe.length} autre(s) gagnant(s), au-delà de ${reglages.lignesParAnnonceur} par marque : voir l'annexe.`, "");
      const videos = principal.filter((l) => l.analyse?.video);
      if (videos.length) {
        md.push("### Détail des vidéos", "");
        for (const l of videos) md.push(...detailVideo(l));
      }
    }
  }

  // ── Paroles de spectateurs ──
  numero++;
  md.push(`## ${numero}. Paroles de spectateurs`, "");
  const avecParoles = toutes.filter((l) => l.paroles);
  const citations = (type) =>
    avecParoles.flatMap((l) => l.paroles[type].map((p) => ({ ...p, qui: l.annonceur, lien: l.representante.lien })));
  const douleurs = citations("douleurs");
  const abandons = citations("abandons");
  const questions = citations("questions");
  if (!douleurs.length && !abandons.length && !questions.length) {
    md.push("Aucune citation cette fois.", "");
  } else {
    md.push("*Citations exactes, relevées dans les commentaires les plus likés des gagnantes TikTok.*", "");
    if (douleurs.length) md.push("**Douleur**", "", ...douleurs.map((d) => `- « ${d.citation} » — sous ${d.qui} ([vidéo](${d.lien}))`), "");
    if (abandons.length) {
      md.push("**Solutions essayées puis abandonnées**", "", ...abandons.map((d) => `- « ${d.citation} » — ${d.solution} : ${d.raison} — sous ${d.qui} ([vidéo](${d.lien}))`), "");
    }
    if (questions.length) md.push("**Questions**", "", ...questions.map((d) => `- « ${d.citation} » — sous ${d.qui} ([vidéo](${d.lien}))`), "");
  }

  // ── Angles ──
  numero++;
  md.push(`## ${numero}. Récapitulatif par angle`, "");
  const idsSources = sections.map((s) => s.source.id);
  const parAngle = Map.groupBy(analysees, (l) => libelleAngle(l.analyse, angles));
  if (parAngle.size) {
    const recap = [...parAngle].map(([angle, ls]) => {
      const acteurs = [...new Set(ls.map(acteurDe))];
      const parSource = Object.fromEntries(idsSources.map((id) => [id, ls.filter((l) => l.source === id).length]));
      const sourcesTouchees = idsSources.filter((id) => parSource[id] > 0).length;
      return {
        angle, n: ls.length, acteurs, parSource,
        multiSources: sourcesTouchees >= 2,
        multiActeurs: acteurs.length >= reglages.angleValideAnnonceurs,
      };
    });
    recap.sort((a, b) => b.multiSources - a.multiSources || b.multiActeurs - a.multiActeurs || b.acteurs.length - a.acteurs.length || b.n - a.n);
    const colonnes = idsSources.map((id) => LIBELLE_COURT[id] ?? id);
    md.push(`| Angle | ${colonnes.join(" | ")} | Acteurs distincts | Acteurs |`, `|---|${colonnes.map(() => "--:|").join("")}--:|---|`);
    for (const r of recap) {
      const marques = [r.multiSources && "validé sur plusieurs sources", r.multiActeurs && "validé par plusieurs acteurs"].filter(Boolean);
      const nom = marques.length ? `**${r.angle}** — ${marques.join(", ")}` : r.angle;
      md.push(`| ${cellule(nom)} | ${idsSources.map((id) => r.parSource[id]).join(" | ")} | ${r.acteurs.length} | ${cellule(r.acteurs.join(", "))} |`);
    }
    md.push(
      "",
      `*Validé sur plusieurs sources : gagnant à la fois en publicité et en organique. Validé par plusieurs acteurs : repris par au moins ${reglages.angleValideAnnonceurs} annonceurs ou créateurs différents.*`,
    );
  } else {
    md.push("Aucun gagnant analysé.");
  }
  md.push("");

  // ── Nouveautés ──
  numero++;
  md.push(`## ${numero}. Nouveautés depuis le dernier rapport`, "");
  if (!contexte.dernierRapport) {
    md.push("Premier rapport, pas de comparaison.", "");
  } else {
    const nouveaux = toutes.filter((l) => l.nouveau);
    md.push(`Depuis le rapport du ${contexte.dernierRapport} : ${nouveaux.length} nouveau(x) gagnant(s).`, "");
    for (const l of nouveaux) {
      md.push(`- **${l.annonceur}** (${LIBELLE_COURT[l.source] ?? l.source}, ${l.pays}) — ${libelleAngle(l.analyse, angles)} : « ${court(l.analyse?.hook ?? l.representante.texte, 120)} » [voir](${l.representante.lien})`);
    }
    md.push("");
  }

  // ── Mes tests ──
  numero++;
  md.push(`## ${numero}. Mes tests`, "");
  const tests = contexte.tests;
  if (tests.length) {
    md.push("| Date | Angle | Source | Post | Vues | Enreg. | Visites profil | Comm. |", "|---|---|---|---|--:|--:|--:|--:|");
    for (const t of tests) {
      const angle = t.angle ? angles[t.angle].libelle : `${t.angle_teste} (angle inconnu)`;
      const post = t.lien_post ? `[post](${t.lien_post})` : "—";
      md.push(`| ${cellule(t.date)} | ${cellule(angle)} | ${cellule(t.id_pub_source)} | ${post} | ${cellule(t.vues)} | ${cellule(t.enregistrements)} | ${cellule(t.visites_profil)} | ${cellule(t.commentaires)} |`);
    }
    md.push("");
  } else {
    md.push("Aucun test saisi dans tests.csv.", "");
  }
  const testes = new Set(tests.map((t) => t.angle).filter(Boolean));
  const nonTestes = [...new Set(analysees.map((l) => l.analyse.angle))].filter((a) => !testes.has(a));
  md.push(
    nonTestes.length ? `Angles de ce rapport pas encore testés : ${nonTestes.map((a) => angles[a]?.libelle ?? a).join(", ")}.` : "Tous les angles de ce rapport ont été testés.",
    "",
  );

  // ── Mots-clés ──
  numero++;
  md.push(`## ${numero}. Exploration des mots-clés`, "");
  if (!contexte.exploration.length) md.push("Aucune source collectée cette fois.", "");
  for (const ex of contexte.exploration) {
    md.push(`**${ex.pays}**`, "");
    if (ex.changements.length) {
      md.push("| Mot-clé | Résultats | Utiles | Taux | Utiles jamais vus | Décision |", "|---|--:|--:|--:|--:|---|");
      for (const ch of ex.changements) {
        const decision = { actif: "passe en collecte normale", retire: "retiré", surveille: "à resonder" }[ch.statut];
        md.push(`| ${cellule(ch.mot)} | ${ch.total} | ${ch.utiles} | ${(ch.taux * 100).toFixed(0)} % | ${ch.nouvellesUtiles} | ${decision} |`);
      }
      md.push("");
    }
    if (ex.saturation) {
      const taux = `${(ex.saturation.taux * 100).toFixed(0)} %`;
      md.push(
        ex.saturation.sature
          ? `Vague saturée : ${taux} de résultats utiles jamais vus (seuil ${(ex.seuil * 100).toFixed(0)} %). **Balayage considéré saturé, exploration arrêtée.**`
          : `Vague : ${taux} de résultats utiles jamais vus, l'exploration continue.`,
      );
    } else if (ex.sature) {
      md.push(`Balayage saturé depuis le ${ex.sature.date} (${(ex.sature.taux * 100).toFixed(0)} % de nouveautés utiles) : plus de sonde.`);
    } else if (!ex.changements.length) {
      md.push("Aucune sonde à cette exécution.");
    }
    if (ex.actifs.length) md.push(`Mots-clés en collecte normale : ${ex.actifs.join(", ")}.`);
    if (ex.retires.length) md.push(`Retirés (non retestés) : ${ex.retires.map((r) => `${r.mot} (${(r.taux * 100).toFixed(0)} %)`).join(", ")}.`);
    if (ex.remplaces?.length) {
      md.push(`Mots isolés remplacés par des expressions (taux sur les gagnants du premier rapport) : ${ex.remplaces.map((r) => `${r.mot} (${(r.taux * 100).toFixed(0)} %)`).join(", ")}.`);
    }
    if (ex.enAttente.length) md.push(`Candidats pour les prochaines vagues : ${ex.enAttente.join(", ")}.`);
    if (ex.sondeCoupee) md.push(`⚠ Sonde réduite : ${ex.sondeCoupee}.`);
    md.push("");
  }

  // ── Annexes ──
  if (annexeMeta.length) md.push("## Annexe — autres gagnants Meta", "", ...tableauMeta(annexeMeta, angles), "");
  const nonAnalyses = toutes.filter((l) => !l.analyse);
  if (nonAnalyses.length) {
    md.push("## Annexe — gagnants non analysés", "");
    for (const l of nonAnalyses) {
      md.push(`- ${l.annonceur} (${LIBELLE_COURT[l.source] ?? l.source}, ${l.pays}) — ${l.erreur ?? "reporté"} [voir](${l.representante.lien})`);
    }
    md.push("");
  }
  const fusions = toutes.filter((l) => l.doublons?.length);
  if (fusions.length) {
    md.push("## Annexe — même création, textes différents", "");
    for (const l of fusions) {
      md.push(`- ${l.annonceur} (${l.pays}) : ${l.doublons.length + 1} messages regroupés sous « ${court(l.analyse?.hook ?? l.representante.texte, 80)} » (${l.doublons.map((d) => d.raison).join(", ")})`);
    }
    md.push("");
  }
  const e = contexte.ecartes;
  if (e.horsSujet.length || e.langue) {
    md.push("## Annexe — écartés", "");
    if (e.langue) md.push(`- ${e.langue} messages dans une autre langue que celle attendue (${e.languesVues}).`);
    if (e.horsSujet.length) {
      const noms = [...new Set(e.horsSujet.map((g) => g.annonceur))].sort((a, b) => a.localeCompare(b));
      md.push(`- ${e.horsSujet.length} messages hors sujet (critère : quelqu'un qui apprend ou retient des connaissances ; ni enfants, ni parents, ni B2B, ni savoir-faire, ni vente de livres, ni orientation professionnelle) : ${noms.join(", ")}.`);
    }
    md.push("");
  }

  const cheminMd = join(dossierRapports, `${date}.md`);
  writeFileSync(cheminMd, md.join("\n"));
  const cheminCsv = join(dossierRapports, `${date}.csv`);
  writeFileSync(cheminCsv, csv(toutes, dossierRapports));
  return { cheminMd, cheminCsv };
}

/** Les `parAnnonceur` premières lignes de chaque marque, et le reste en annexe. Pur. */
export function repartir(lignes, parAnnonceur) {
  const principal = [];
  const annexe = [];
  const vus = new Map();
  for (const l of lignes) {
    const acteur = acteurDe(l);
    const n = vus.get(acteur) ?? 0;
    (n < parAnnonceur ? principal : annexe).push(l);
    vus.set(acteur, n + 1);
  }
  return { principal, annexe };
}

function sectionTiktok(s, contexte, dossierRapports) {
  const { angles } = contexte;
  const t = contexte.tiktok.surperformance;
  const lignes = [
    `Critère : surperformance face aux habitudes du créateur, pas les vues brutes. Likes ≥ ${t.ratioLikesGagnant}× la moyenne du créateur (écartée sous ${t.ratioLikesEcarte}×, sauf si ses vues atteignent ses abonnés : elle passe alors par la médiane) ; ` +
      `entre les deux, filtre grossier (vues ≥ ${t.vuesParAbonne}× les abonnés, ou ≥ ${nombre(t.vuesPetitCompte)} vues sous ${nombre(t.petitCompteAbonnes)} abonnés), ` +
      `puis vues ≥ ${t.multiplicateurMediane}× la médiane de ses ${t.videosMediane} dernières vidéos. Publiées dans les ${contexte.tiktok.fenetreJours} derniers jours, en français.`,
    "",
  ];
  const n = s.notes;
  if (n) {
    lignes.push(
      `Par les likes : ${n.gagnantesParLikes} gagnantes, ${n.ecarteesParLikes} écartées, ${n.repechees ?? 0} repêchées vers la médiane, ${n.ambigues ?? "?"} entre les deux, dont ${n.candidates} passent le filtre grossier : ` +
        `${n.medianesCalculees} médianes calculées et ${n.medianesEnCache} reprises du cache${n.medianesReportees ? `, ${n.medianesReportees} reportées (plafond)` : ""}.`,
      "",
    );
  }
  lignes.push(
    "| Créateur | Âge (j) | Vues | Surperformance | Enreg. / vues | Partages / vues | Format | Hook | Angle | Fiche | Lien |",
    "|---|--:|--:|---|--:|--:|---|---|---|---|---|",
  );
  const legendeBase = [
    "",
    `*Surperformance : « ×N likes » = likes de la vidéo face à la moyenne de likes du créateur (gagnante dès ×${t.ratioLikesGagnant}) ; ` +
      `« ×N vues » = vues face à la médiane des vues de ses ${t.videosMediane} dernières vidéos (gagnante dès ×${t.multiplicateurMediane}). ` +
      "Les deux ne se comparent pas ; le classement se fait sur la marge au-dessus du seuil de chaque base.*",
  ];
  for (const l of s.lignes) {
    const a = l.analyse;
    const m = l.metriques ?? {};
    const format = a?.format_tiktok ? FORMATS_TIKTOK[a.format_tiktok] : l.representante.format;
    const fiche = l.fiche ? `[fiche](${relative(dossierRapports, l.fiche).replace(/\\/g, "/")})` : "—";
    lignes.push(
      `| ${cellule(l.annonceur)} | ${l.jours} | ${nombre(m.vues)} | ${surperformance(l.surperformance)} | ${pct(m.enregistrementsParVue)} | ` +
        `${pct(m.partagesParVue)} | ${cellule(format)} | ${cellule(court(a?.hook ?? l.representante.texte, 120))} | ` +
        `${cellule(libelleAngle(a, angles))} | ${fiche} | [voir](${l.representante.lien}) |`,
    );
  }
  return [...lignes, ...legendeBase];
}

function tableauMeta(lignes, angles) {
  const t = [
    "| Annonceur | Pays | Jours | Statut | Variantes | Format | Hook | Angle | Promesse | Lien |",
    "|---|---|--:|---|--:|---|---|---|---|---|",
  ];
  for (const l of lignes) {
    const a = l.analyse;
    t.push(
      `| ${cellule(l.annonceur)} | ${l.pays} | ${l.jours} | ${statut(l)} | ${l.variantes} | ${l.representante.format} | ` +
        `${cellule(court(a?.hook ?? l.representante.texte, 140))} | ${cellule(libelleAngle(a, angles))} | ` +
        `${cellule(court(a?.promesse, 140))} | [voir](${l.representante.lien}) |`,
    );
  }
  return t;
}

function detailVideo(l) {
  const v = l.analyse.video;
  const m = l.mesures;
  const d = [`#### ${l.annonceur} — ${l.jours} jours, ${statut(l)} ([voir](${l.representante.lien}))`, ""];
  d.push(`- **Hook visuel** : ${court(v.hook_visuel, 300)}`);
  d.push(`- **Hook parlé** : ${v.hook_parle ? `« ${court(v.hook_parle, 300)} »` : "—"}`);
  d.push(`- **Hook écrit** : ${v.hook_ecrit ? `« ${court(v.hook_ecrit, 300)} »` : "—"}`);
  d.push(`- **Format** : ${FORMATS_VIDEO[v.format]}`);
  if (m) d.push(`- **Rythme** : ${m.duree_s} s, ${m.nb_plans} plan(s), ${m.coupes_par_s} coupe(s)/s · **musique** : ${m.musique} (${m.raison})`);
  d.push(`- **Produit à l'écran** : ${v.apparition_produit_s != null ? `${v.apparition_produit_s} s` : "jamais"}`);
  d.push(`- **Cible** : ${court(l.analyse.cible, 200)} · **CTA** : ${court(l.analyse.cta, 80)}`);
  d.push("- **Structure** :");
  for (const e of v.structure) d.push(`  - ${e.debut_s}–${e.fin_s} s : ${court(e.etape, 200)}`);
  d.push("");
  return d;
}

const COLONNES_CSV = [
  "source", "annonceur", "pays", "jours", "statut", "signal_faible", "variantes", "plateformes", "portee", "debut",
  "format", "langue", "vues", "surperformance", "base_surperformance", "enregistrements_par_vue", "partages_par_vue", "abonnes",
  "hook", "angle", "angle_precision", "promesse", "cible", "cta", "format_tiktok", "gabarit",
  "hook_visuel", "hook_parle", "hook_ecrit", "format_video", "apparition_produit_s", "structure",
  "duree_s", "nb_plans", "coupes_par_s", "musique", "nouveau", "texte", "lien", "fiche", "pub_ids",
];

function csv(lignes, dossierRapports) {
  const sortie = [COLONNES_CSV.join(";")];
  for (const l of lignes) {
    const a = l.analyse;
    const v = a?.video;
    const m = l.mesures;
    const met = l.metriques ?? {};
    const valeurs = {
      source: l.source, annonceur: l.annonceur, pays: l.pays, jours: l.jours, statut: l.actif ? "active" : "terminée",
      signal_faible: l.signalFaible ? "oui" : "non", variantes: l.variantes, plateformes: (l.plateformes ?? []).join(","),
      portee: l.portee, debut: l.debut, format: l.representante.format, langue: l.langue,
      vues: met.vues, surperformance: l.surperformance?.multiplicateur?.toFixed(2), base_surperformance: l.surperformance?.base,
      enregistrements_par_vue: met.enregistrementsParVue?.toFixed(4), partages_par_vue: met.partagesParVue?.toFixed(4), abonnes: met.abonnes,
      hook: a?.hook, angle: a?.angle, angle_precision: a?.angle_precision, promesse: a?.promesse, cible: a?.cible, cta: a?.cta,
      format_tiktok: a?.format_tiktok, gabarit: a?.gabarit,
      hook_visuel: v?.hook_visuel, hook_parle: v?.hook_parle, hook_ecrit: v?.hook_ecrit, format_video: v?.format,
      apparition_produit_s: v?.apparition_produit_s,
      structure: v?.structure.map((e) => `${e.debut_s}-${e.fin_s}s ${e.etape}`).join(" / "),
      duree_s: m?.duree_s, nb_plans: m?.nb_plans, coupes_par_s: m?.coupes_par_s, musique: m?.musique,
      nouveau: l.nouveau ? "oui" : "non", texte: l.representante.texte, lien: l.representante.lien,
      fiche: l.fiche ? relative(dossierRapports, l.fiche).replace(/\\/g, "/") : "",
      pub_ids: [...new Set([...(l.pubIds ?? []), ...(l.doublons ?? []).flatMap((d) => d.pubIds)])].join(","),
    };
    sortie.push(COLONNES_CSV.map((c) => champCsv(valeurs[c])).join(";"));
  }
  // BOM : Excel ouvre le fichier en UTF-8 sans mangler les accents.
  return `﻿${sortie.join("\r\n")}\r\n`;
}

function champCsv(valeur) {
  if (valeur == null) return "";
  const t = String(valeur).replace(/\r?\n/g, " ");
  return /[;"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
