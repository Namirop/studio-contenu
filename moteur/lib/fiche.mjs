// lib/fiche.mjs
// Fiche de décomposition d'une gagnante organique : fiches/tiktok/<id>.md, avec sa planche
// contact (<id>.jpg). Elle décrit une structure réutilisable ; elle n'écrit aucun contenu.

import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { promisify } from "node:util";

import { FORMATS_TIKTOK, ROLES } from "./analyse.mjs";

const executer = promisify(execFile);

const cellule = (v) => String(v ?? "—").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim() || "—";
const pct = (x) => `${(x * 100).toFixed(1)} %`;
const nombre = (n) => (n == null ? "—" : Number(n).toLocaleString("fr-FR"));
const temps = (s) => (s == null ? "—" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

/** Planche contact : moments horodatés d'une vidéo, ou images numérotées d'un carrousel. */
export async function produirePlanche({ racine, reglages, sortie, video, images, nombreImages }) {
  mkdirSync(join(sortie, ".."), { recursive: true });
  const script = join(racine, "video", "planche.py");
  const args = video
    ? [script, "video", video, sortie, "--images", String(nombreImages)]
    : [script, "images", sortie, ...images];
  await executer(reglages.python, [...args, "--police", reglages.police], {
    timeout: 5 * 60_000,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  });
  return sortie;
}

/** Écrit la fiche et rend son chemin. `l` : gagnante analysée (groupe + analyse + paroles). */
export function ecrireFiche({ racine, l, planche, archive }) {
  const dossier = join(racine, "fiches", "tiktok");
  mkdirSync(dossier, { recursive: true });
  const id = l.representante.id;
  const a = l.analyse;
  const m = l.metriques;
  const sp = l.surperformance;
  const lien = (chemin) => relative(dossier, chemin).replace(/\\/g, "/");
  const carrousel = l.representante.format === "carrousel";
  const md = [];

  md.push(`# ${l.annonceur} — ${a.hook.replace(/\s+/g, " ").slice(0, 90)}`, "");
  md.push(
    `[Post original](${l.representante.lien}) · publié le ${l.debut} · ${FORMATS_TIKTOK[a.format_tiktok]}` +
      (archive ? ` · archive : [${lien(archive).split("/").pop()}](${lien(archive)})` : ""),
    "",
    "*Référence personnelle : décomposition d'une structure, aucun contenu à reprendre tel quel.*",
    "",
  );

  md.push("## 1. Planche contact", "");
  md.push(planche ? `![Planche contact](${lien(planche)})` : "Planche indisponible.", "");

  md.push(`## 2. ${carrousel ? "Déroulé, image par image" : "Chronologie"}`, "");
  md.push(`| ${carrousel ? "Image" : "Temps"} | Ce qu'on voit | Texte à l'écran | Ce qui est dit | Rôle |`, "|---|---|---|---|---|");
  for (const e of a.chronologie) {
    const quand = carrousel ? String(e.debut_s) : `${temps(e.debut_s)}–${temps(e.fin_s)}`;
    md.push(`| ${quand} | ${cellule(e.visible)} | ${cellule(e.texte_ecran)} | ${cellule(e.parole)} | ${ROLES[e.role]} |`);
  }
  if (carrousel && a.carrousel_textes?.length) {
    md.push("", "**Texte de chaque image**", "");
    for (const t of a.carrousel_textes) md.push(`${t.image}. ${t.texte.replace(/\s+/g, " ")}`);
    if (a.carrousel_image_produit) md.push("", `Le produit apparaît sur l'image ${a.carrousel_image_produit}.`);
  }
  md.push("");

  md.push("## 3. Mécanique de rétention", "");
  md.push(`- **Promesse du début** : ${a.retention.promesse_initiale}`);
  md.push(`- **Tenue** : ${a.retention.tenue_a_s == null ? "jamais" : carrousel ? `image ${a.retention.tenue_a_s}` : `à ${temps(a.retention.tenue_a_s)}`}`);
  md.push(`- **Ce qui est retardé, et comment** : ${a.retention.retarde}`, "");

  md.push("## 4. Gabarit", "", `> ${a.gabarit}`, "");

  md.push("## 5. Chiffres", "");
  md.push(`| Vues | Surperformance | Enregistrements / vues | Partages / vues | Abonnés du créateur |`, "|--:|---|--:|--:|--:|");
  const base = sp.base === "mediane"
    ? `×${sp.multiplicateur.toFixed(1)} vues (face à la médiane de ses vues : ${nombre(Math.round(sp.mediane))})`
    : `×${sp.multiplicateur.toFixed(1)} likes (face à sa moyenne de likes)`;
  md.push(`| ${nombre(m.vues)} | ${base} | ${pct(m.enregistrementsParVue)} | ${pct(m.partagesParVue)} | ${nombre(m.abonnes)} |`, "");
  md.push(
    `Produit mentionné : ${a.produit.mentionne ? a.produit.lequel ?? "oui" : "non"} · appel à l'action : ${a.appel_action.present ? a.appel_action.lequel ?? "oui" : "non"}`,
    "",
  );

  md.push("## 6. Paroles de spectateurs", "");
  const p = l.paroles;
  if (!p || !(p.douleurs.length + p.abandons.length + p.questions.length)) {
    md.push("Aucune citation exploitable dans les commentaires.", "");
  } else {
    if (p.douleurs.length) md.push("**Douleur**", "", ...p.douleurs.map((d) => `- « ${d.citation} »`), "");
    if (p.abandons.length) md.push("**Solutions abandonnées**", "", ...p.abandons.map((d) => `- « ${d.citation} » — ${d.solution} : ${d.raison}`), "");
    if (p.questions.length) md.push("**Questions**", "", ...p.questions.map((d) => `- « ${d.citation} »`), "");
  }

  const chemin = join(dossier, `${id}.md`);
  writeFileSync(chemin, md.join("\n"));
  return chemin;
}
