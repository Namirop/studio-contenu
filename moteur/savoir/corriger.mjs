#!/usr/bin/env node
// moteur/savoir/corriger.mjs
// Décisions de Romain sur la cible d'une fiche, en une commande. Elles priment sur tout : ni le tri, ni le relecteur, ni
// une réécriture ne les change ensuite. Chacune est notée au journal (avant, après) et entre au registre des cas jugés.
//
//   npm run savoir:juger -- ok 2=culture-g 5=aucune 7=lecteurs?        réponse au contrôle de la semaine (bilan)
//   npm run savoir:juger -- 7560731954727980310=culture-g --raison "capitales"     n'importe quelle fiche
//   npm run savoir:annuler -- 7560731954727980310                      défait le dernier changement de cible
//
// Un numéro est celui du dernier contrôle, un id long celui d'une fiche, ou d'un cas du registre sans fiche (vidéo jugée
// sur le banc) : seul son jugement change alors. « ok » : toutes les autres du contrôle sont
// bien rangées. Une réponse : une cible ou « aucune » ; `a/b` : a, mais b se défend ; `?` à la fin : cas limite, il ne
// compte pas comme une erreur nette ; `pas-a` : ailleurs qu'en a, sans dire où.

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { SAVOIR, cheminsBanc } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { AUCUNE } from "../lib/tri-cibles.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { ROMAIN, convient, ecrireCas, garderContenu, lireCas, poserCas } from "./cas-juges.mjs";
import { fichierControles, lireControles } from "./controle.mjs";
import { DOSSIER_MATIERES } from "./depuis-veille.mjs";
import { annoter } from "./ecrire.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { lireJournal, noterRelecture } from "./journal-relectures.mjs";
import { contenuDeFiche, court } from "./matiere.mjs";
import { cibleCourante, rangerFiche } from "./ranger.mjs";
import { fichiersRelecture } from "./relire.mjs";

/** « culture-g/langues? » → { cible, aussi, exclues, incertain }. Une cible inconnue est refusée. Pur. */
export function lireReponse(texte, connues) {
  const incertain = texte.endsWith("?");
  const parts = texte.replace(/\?$/, "").split("/").map((t) => t.trim());
  const pas = parts.filter((p) => p.startsWith("pas-")).map((p) => p.slice(4));
  const cibles = parts.filter((p) => !p.startsWith("pas-"));
  const fausses = [...pas, ...cibles].filter((c) => !connues.includes(c));
  if (fausses.length) throw new Error(`cible inconnue : ${fausses.join(", ")} (${connues.join(", ")})`);
  if (pas.length && cibles.length) throw new Error(`« ${texte} » : une cible, ou pas-<cible>, pas les deux`);
  return { cible: cibles[0] ?? null, aussi: cibles.slice(1), exclues: pas, incertain };
}

/**
 * Réponses de la ligne de commande en [{ id, jugement, origine }]. `controle` : dernier contrôle ({ semaine, fiches:
 * [{ n, id, motif, cible }] }) ou null. « ok » confirme la cible montrée pour chaque numéro sans réponse. Pur.
 */
export function lireReponses(mots, { controle, connues }) {
  const parNumero = new Map((controle?.fiches ?? []).map((f) => [String(f.n), f]));
  const origineDe = (f) => `controle:${controle.semaine}:${f.motif}`;
  const reponses = new Map();
  for (const mot of mots.filter((m) => m !== "ok")) {
    const [gauche, droite] = mot.split("=");
    if (!droite) throw new Error(`« ${mot} » : attendu <numéro ou id>=<cible>, ou ok`);
    const f = parNumero.get(gauche);
    if (!f && !/^(tiktok-)?\d{6,}$/.test(gauche)) throw new Error(`pas de fiche n° ${gauche} dans le contrôle${controle ? ` de la semaine ${controle.semaine}` : ""}`);
    const id = f?.id ?? court(gauche);
    const demandee = f ?? controle?.fiches.find((x) => x.id === id);
    reponses.set(id, { id, jugement: lireReponse(droite === "ok" && demandee ? demandee.cible : droite, connues), origine: demandee ? origineDe(demandee) : "commande" });
  }
  if (mots.includes("ok")) {
    if (!controle) throw new Error("aucun contrôle en cours : « ok » n'a rien à confirmer");
    for (const f of controle.fiches) if (!reponses.has(f.id)) reponses.set(f.id, { id: f.id, jugement: lireReponse(f.cible, connues), origine: origineDe(f) });
  }
  return [...reponses.values()];
}

/** Change le jugement d'un cas du registre qui n'a pas de fiche : journal et registre. Rend { id, de, vers }. */
function rejuger({ id, jugement, origine }, { compte, raison, fichiers, le, issue }) {
  const cas = lireCas(compte, fichiers.cas);
  const avant = cas.find((c) => c.id === id);
  if (!avant) throw new Error(`aucune fiche ni cas jugé ${id}`);
  const vers = jugement.cible ?? avant.cible ?? AUCUNE;
  const de = avant.cible ?? vers;
  noterRelecture({ le, id, par: ROMAIN, origine, issue, de, vers, raison, jugement }, compte, fichiers.journal);
  ecrireCas(poserCas(cas, { ...avant, ...jugement, raison, par: ROMAIN, le: le.slice(0, 10), origine }), compte, fichiers.cas);
  return { id, de, vers };
}

/** Applique des décisions de Romain : fiches, journal, registre, index. Rend [{ id, de, vers }]. */
export function juger(reponses, { compte = "kairn", raison = null, racine = SAVOIR, dossiers = { dossierMatieres: DOSSIER_MATIERES, dataDir: cheminsBanc(compte).dataDir }, fichiers = fichiersRelecture(compte), maintenant = new Date(), issue = "jugee" } = {}) {
  const le = maintenant.toISOString();
  const faits = [];
  for (const { id, jugement, origine } of reponses) {
    // Relues à chaque tour : ranger une fiche peut en avoir déplacé d'autres.
    const fiche = listerFiches(racine).find((f) => f.donnees.type === "contenu" && court(f.donnees.id) === id);
    if (!fiche) { faits.push(rejuger({ id, jugement, origine }, { compte, raison, fichiers, le, issue })); continue; }
    const d = fiche.donnees;
    const de = cibleCourante(d);
    const bonne = convient(jugement, de);
    const vers = bonne || !jugement.cible ? de : jugement.cible;
    if (jugement.cible) rangerFiche(fiche.chemin, { cible: vers, raison: raison ?? (bonne ? d.raison_cible ?? d.hors_sujet ?? null : null), par: ROMAIN }, racine);
    else annoter(fiche.chemin, { a_verifier: bonne ? undefined : `Romain : pas ${jugement.exclues.join(", ")}${raison ? `, ${raison}` : ""}` });
    noterRelecture({ le, id, par: ROMAIN, origine, issue, de, vers, raison, ...(d.raison_cible ? { raison_avant: d.raison_cible } : {}), jugement }, compte, fichiers.journal);
    const contenu = contenuDeFiche(d, dossiers);
    if (contenu) ecrireCas(poserCas(lireCas(compte, fichiers.cas), { id, lien: d.url, createur: d.createur, ...jugement, raison, par: ROMAIN, le: le.slice(0, 10), origine, contenu: garderContenu(contenu) }), compte, fichiers.cas);
    faits.push({ id, de, vers });
  }
  if (faits.length) ecrireIndex(racine);
  return faits;
}

/** Défait le dernier changement de cible d'une fiche. C'est une décision de Romain : elle prime à son tour. */
export function annuler(id, options = {}) {
  const { compte = "kairn", fichiers = fichiersRelecture(compte) } = options;
  const dernier = lireJournal(compte, fichiers.journal).filter((l) => l.id === court(id) && l.de !== l.vers).at(-1);
  if (!dernier) throw new Error(`aucun changement de cible noté pour ${court(id)}`);
  return juger([{ id: court(id), jugement: { cible: dernier.de, aussi: [], exclues: [], incertain: false }, origine: "annulation" }], { ...options, raison: options.raison ?? "changement annulé", issue: "annulee" })[0];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: v, positionals: [action, ...mots] } = parseArgs({ allowPositionals: true, options: { compte: { type: "string", default: "kairn" }, raison: { type: "string" } } });
  let verrou = null;
  try {
    if (!["juger", "annuler"].includes(action) || !mots.length) throw new Error("usage : npm run savoir:juger -- ok 2=culture-g | npm run savoir:annuler -- <id>");
    verrou = prendreVerrou();
    const connues = [...Object.keys(lireCompte(v.compte).cibles), AUCUNE];
    const faits = action === "annuler" ? mots.map((id) => annuler(id, { compte: v.compte, raison: v.raison })) : juger(lireReponses(mots, { controle: lireControles(v.compte, fichierControles(v.compte)).at(-1) ?? null, connues }), { compte: v.compte, raison: v.raison ?? null });
    for (const f of faits) console.log(`${f.id} : ${f.de === f.vers ? `${f.de}, confirmée` : `${f.de} → ${f.vers}`}`);
  } catch (e) { console.error(e.message); process.exitCode = 1; } finally { verrou?.rendre(); }
}
