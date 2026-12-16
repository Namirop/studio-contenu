// moteur/lib/generateur.mjs
// Scripts face caméra, par lots (README, § Scripts face caméra). Un script part d'un sujet déjà validé et de ses
// références, et de ce que la veille a rangé dans la base de savoir (lib/scripts-matiere.mjs). Trois étapes, gardées au
// registre (lib/scripts-registre.mjs), donc reprenables une par une :
//   1. matière   : les fiches utiles à ce sujet, et celles qui n'apportent rien ;
//   2. accroches : plusieurs ouvertures vraiment différentes, et l'« exemple », la phrase montrée dans l'app ;
//   3. corps     : la suite, écrite par deux modèles sans que l'un voie l'autre, et qui suit n'importe quelle accroche.
// Cibles, répartition, longueur et emprunts viennent de compte.yaml ; ce qu'on peut dire de l'app, de produit.yaml ; les
// seuls chiffres admis, de references.json. Garde-fous : lib/scripts-garde-fous.mjs (code), puis un contrôle par un
// modèle (tâche « scripts-controle »). Un texte refusé est réécrit, quatre essais au plus, sinon marqué à vérifier.

import { randomInt } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";

import { chargerReferences } from "../carrousels/references.mjs";
import { lireCycle, lireSujet } from "../carrousels/plan.mjs";
import { RACINE_STUDIO, cheminsBanc, cheminsCompte } from "./chemins.mjs";
import { lireCompte } from "./compte.mjs";
import { appelerTache, estPayante, reglageTache } from "./modeles.mjs";
import { produitPourLangue } from "./produit.mjs";
import { TACHES, consigneAccroches, consigneControle, consigneCorps, schemaAccroches, schemaControle, schemaCorps } from "./scripts-consignes.mjs";
import { compterMots, construireIndexPlagiat, dureeVersion, phraseProduit, verifierAccroches, verifierCorps } from "./scripts-garde-fous.mjs";
import { lireBase, lireReprises, matiereDuScript } from "./scripts-matiere.mjs";
import { ecrireCle, ecrireScripts, estAncien, lireCle, lireScripts, poserScript, textesDe } from "./scripts-registre.mjs";

export const ETAPES = ["matiere", "accroches", "corps"];
const ESSAIS = 4;
const DELAI_MS = 600_000;
const lettre = (depart, i) => String.fromCharCode(depart.charCodeAt(0) + i);
const majuscule = (m) => m[0].toUpperCase() + m.slice(1);
const manque = (message) => { throw new Error(message); };

// ---------------------------------------------------------------------------------------------
// Lot et contexte (lecture)
// ---------------------------------------------------------------------------------------------

const SchemaLot = z.strictObject({ scripts: z.array(z.strictObject({ numero: z.number().int().min(1), sujet: z.string(), points: z.array(z.number().int().positive()).min(1), idee: z.string().min(1), raconter: z.string().min(1), a_eviter: z.string().optional(), piste_exemple: z.string().optional(), exemple_impose: z.string().optional(), a_l_ecran: z.string().optional(), accroches_gardees: z.array(z.strictObject({ texte: z.string(), famille: z.string() })).optional() })).min(1) });

/** Écart entre un lot et la répartition voulue, en clair ; chaîne vide si elle est respectée. Pur. */
export function ecartRepartition(scripts, voulu) {
  const obtenu = Object.fromEntries([...Map.groupBy(scripts, (s) => s.cible)].map(([c, l]) => [c, l.length]));
  return [...new Set([...Object.keys(voulu), ...Object.keys(obtenu)])].filter((c) => (voulu[c] ?? 0) !== (obtenu[c] ?? 0)).map((c) => `${c} ${obtenu[c] ?? 0} au lieu de ${voulu[c] ?? 0}`).join(", ");
}

/** Lot demandé, complété par ses sujets : cible et références des points choisis. La répartition vient de compte.yaml. */
export function lireLot(chemin, { compte = "kairn" } = {}) {
  const r = SchemaLot.safeParse(parse(readFileSync(chemin, "utf8")));
  if (!r.success) throw new Error(`${chemin} invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  const scripts = r.data.scripts.map((s) => {
    const sujet = lireSujet(s.sujet, { compte });
    const points = s.points.map((n) => sujet.points.find((p) => p.numero === n) ?? manque(`sujet ${s.sujet} : pas de point ${n}`));
    return { ...s, cible: sujet.cible, refs: [...new Set(points.flatMap((p) => p.refs))] };
  });
  const ecart = ecartRepartition(scripts, lireCompte(compte).scripts.repartition);
  if (ecart) throw new Error(`répartition du lot : ${ecart} (compte.yaml, scripts.repartition)`);
  return scripts;
}

/** Façon de parler de la personne filmée : ses prises retranscrites. */
export function lireOral(compte = "kairn", dossier = cheminsCompte(compte).exemplesOral) {
  const textes = existsSync(dossier) ? readdirSync(dossier).filter((f) => f.endsWith(".txt")).sort().map((f) => readFileSync(join(dossier, f), "utf8").trim()) : [];
  return textes.length ? textes.join("\n\n") : manque(`aucune prise retranscrite dans ${dossier}`);
}

/** Tout ce dont un lot a besoin, lu une fois. */
function contexteDuLot({ compte, dataDir, registre, dossierMatieres }) {
  const cpt = lireCompte(compte);
  if (!cpt.scripts) throw new Error(`comptes/${compte}/compte.yaml : section « scripts » absente`);
  const oral = lireOral(compte);
  const index = construireIndexPlagiat({ dataDir, dossierMatieres, nosTextes: [oral, ...registre.filter(estAncien).flatMap(textesDe)] });
  if (![...index.values()].includes("veille")) throw new Error(`aucune transcription de la veille dans ${dataDir} : sans elles, rien n'empêche de recopier un créateur. Lancer depuis le dossier principal.`);
  return { cpt, reglages: cpt.scripts, marque: majuscule(cpt.marque.nom), langue: cpt.scripts.langue, produit: produitPourLangue(compte, cpt.scripts.langue), biblio: chargerReferences(), oral, index };
}

/** Ce que les consignes et les garde-fous reçoivent pour un script. */
function donneesDe(script, c) {
  const refs = script.refs.map((id) => c.biblio.get(id) ?? manque(`référence inconnue : ${id}`));
  return { script, cible: c.cpt.cibles[script.cible], cibleId: script.cible, refs, chiffres: refs.flatMap((r) => r.chiffres), oral: c.oral, langue: c.langue, produit: c.produit, marque: c.marque, reglages: c.reglages, index: c.index, familles: c.cpt.familles_hook, nombre: c.reglages.accroches };
}

// ---------------------------------------------------------------------------------------------
// Écriture (appels)
// ---------------------------------------------------------------------------------------------

/**
 * Écrit, contrôle, réécrit. `ecrire(rappel)` rend une proposition ; `refuser(p)` les refus du code ; `relire(p)` les
 * problèmes vus par le modèle de contrôle. Une proposition sans rien de grave mais avec des défauts est reprise une fois ;
 * la moins critiquée des deux est gardée. Rend { valeur, statut, alertes, essais } ; « a_verifier » si rien n'est passé.
 */
export async function jusquAuPropre({ ecrire, refuser, relire, essais = ESSAIS }) {
  let rappel = "";
  let retenue = null;
  for (let essai = 1; ; essai++) {
    const valeur = await ecrire(rappel);
    const refus = refuser(valeur);
    const problemes = refus.length ? [] : (await relire(valeur)).problemes;
    const alertes = [...refus, ...problemes.map((p) => `${p.type}, ${p.ou} : ${p.detail}`)];
    const propre = !refus.length && !problemes.some((p) => p.grave);
    const reprise = Boolean(retenue);
    if (propre && (!retenue || alertes.length < retenue.alertes.length)) retenue = { valeur, statut: "ok", alertes };
    if (retenue && (reprise || !retenue.alertes.length || essai >= essais)) return { ...retenue, essais: essai };
    if (essai >= essais) return { valeur, statut: "a_verifier", alertes, essais: essai };
    rappel = `\n\nTA VERSION PRÉCÉDENTE ${propre ? "EST BONNE, À CES DÉFAUTS PRÈS" : "A ÉTÉ REFUSÉE"} :\n${JSON.stringify(valeur)}\n\nÀ corriger, en gardant ce qui marche :\n${alertes.map((x) => `- ${x}`).join("\n")}`;
  }
}

const demander = async (tache, consigne, schema, appel) => (await appelerTache(tache, { consigne, schema, delaiMs: DELAI_MS }, { simuler: appel })).resultat;

async function ecrireAccroches(script, c, { origines, dejaDites, appel }) {
  const d = donneesDe(script, c);
  const gardees = (script.accroches_gardees ?? []).map((a) => ({ ...a, fiche: null, comment: null }));
  // Ce qui est déjà choisi passe tel quel, quoi que le modèle en ait fait.
  const completer = (v) => ({ ...v, accroches: [...gardees, ...v.accroches.filter((a) => !gardees.some((g) => g.texte === a.texte.trim()))], exemple: script.exemple_impose ?? v.exemple });
  const r = await jusquAuPropre({
    ecrire: async (rappel) => completer(await demander(TACHES.accroches, consigneAccroches({ ...d, dejaDites }) + rappel, schemaAccroches(d.familles), appel)),
    refuser: (v) => verifierAccroches(v, d),
    relire: (v) => demander(TACHES.controle, consigneControle({ ...d, script: { ...script, ...v }, origines }), schemaControle, appel),
  });
  const ficheDe = (n) => script.matiere.choisies[n - 1]?.id ?? null;
  const accroches = r.valeur.accroches.map((a, i) => ({ cle: lettre("a", i), texte: a.texte.trim(), famille: a.famille, fiche: ficheDe(a.fiche), comment: ficheDe(a.fiche) ? a.comment : null, ...(i < gardees.length ? { gardee: true } : {}) }));
  return { exemple: r.valeur.exemple.trim(), suite: r.valeur.suite.trim(), accroches, statut: r.statut, alertes: r.alertes };
}

async function ecrireCorps(script, c, tache, { origines, phrasesAvant, acces, rang, appel }) {
  const d = { ...donneesDe(script, c), accroches: script.accroches, exemple: script.exemple, phrasesAvant, acces, rang };
  const r = await jusquAuPropre({
    ecrire: (rappel) => demander(tache, consigneCorps(d) + rappel, schemaCorps, appel),
    refuser: (v) => verifierCorps(v.lignes, d),
    relire: (v) => demander(TACHES.controle, consigneControle({ ...d, lignes: v.lignes, origines }), schemaControle, appel),
  });
  const lignes = r.valeur.lignes.map((l) => l.trim());
  const fiches = r.valeur.fiches.filter((f) => script.matiere.choisies[f.n - 1]).map((f) => ({ id: script.matiere.choisies[f.n - 1].id, pour: f.pour }));
  return { lignes, mots: compterMots(lignes.join(" ")), duree_s: dureeVersion(lignes, script.accroches, c.reglages.mots_par_seconde), fiches, statut: r.statut, alertes: r.alertes, essais: r.essais };
}

/** Retire d'un script une étape et celles qui en dépendent. Pur. */
export function refaireDepuis(script, etape) {
  const i = ETAPES.indexOf(etape);
  if (i < 0) throw new Error(`étape inconnue : ${etape} (${ETAPES.join(", ")})`);
  const { matiere, accroches, exemple, suite, versions: _v, choix: _c, ...base } = script;
  return { ...base, statut: "en_cours", ...(i > 0 ? { matiere } : {}), ...(i > 1 ? { accroches, exemple, suite } : {}) };
}

/** Les tâches du générateur passent toutes par l'abonnement : une table changée en canal payant arrête avant d'appeler. */
export function refuserPayant(table) {
  const payantes = Object.values(TACHES).flat().filter((t) => estPayante(t, table));
  if (payantes.length) throw new Error(`tâche payante : ${payantes.map((t) => `${t} (${reglageTache(t, table).canal})`).join(", ")}. Aucun plafond n'est prévu pour les scripts : remettre claude-cli dans moteur/modeles.json.`);
}

const registreReel = { lire: lireScripts, ecrire: ecrireScripts, lireCle, ecrireCle };

/**
 * Écrit un lot, étape par étape. Un script déjà avancé reprend où il en était ; `refaire` efface une étape et la suite.
 * `numeros` : seulement ces scripts. `registre` et `appel` se remplacent en test. Rend les scripts du lot.
 */
export async function ecrireLot({ lot, nomLot, compte = "kairn", dataDir = cheminsBanc(compte).dataDir, dossierMatieres, racineSavoir, numeros = null, refaire = null, appel = null, log = console.log, maintenant = new Date(), registre = registreReel }) {
  if (!appel) refuserPayant();
  const lire = () => registre.lire(compte);
  const garder = (s) => { registre.ecrire(poserScript(lire(), s), compte); return s; };
  const c = contexteDuLot({ compte, dataDir, dossierMatieres, registre: lire() });
  const fiches = lireBase(racineSavoir);
  const reprises = lireReprises(compte);
  const accrocheDe = new Map(fiches.map((f) => [f.donnees.id, f.donnees.hook]));
  const originesDe = (s) => s.matiere.choisies.map((f) => accrocheDe.get(f.id)).filter(Boolean);
  const alerter = (alertes) => alertes.map((a) => `\n    ${a}`).join("");

  const scripts = lot.filter((s) => !numeros || numeros.includes(s.numero)).map((s) => {
    const deja = lire().find((x) => x.numero === s.numero);
    if (deja?.choix) throw new Error(`script ${s.numero} : déjà choisi, il n'est plus réécrit`);
    // Les champs du lot remplacent les anciens ; un champ retiré du lot ne survit pas dans le registre.
    const { a_eviter: _a, piste_exemple: _p, exemple_impose: _e, a_l_ecran: _l, accroches_gardees: _g, ...reste } = deja ?? {};
    const script = { ...reste, ...s, lot: nomLot, langue: c.langue, cree_le: deja?.cree_le ?? maintenant.toISOString().slice(0, 10), statut: deja?.statut ?? "en_cours" };
    return garder(refaire ? refaireDepuis(script, refaire) : script);
  });

  for (const [i, s] of scripts.entries()) {
    if (s.matiere) continue;
    const contexte = { marque: c.marque, produit: c.produit.fait, cible: c.cpt.cibles[s.cible].public[c.langue], sujet: s, reglages: c.reglages };
    const m = await matiereDuScript({ sujet: s, contexte, reglages: c.reglages, fiches, reprises, appel });
    log(`[${s.numero}] matière : ${m.choisies.length} fiches retenues, ${m.autres_utiles.length} autres utiles, ${m.sans_interet.length} sans intérêt${m.sans_reponse ? `, ${m.sans_reponse} sans réponse` : ""}`);
    scripts[i] = garder({ ...s, matiere: m });
  }

  // Une par une : chacune évite ce que les précédentes ont déjà dit.
  for (const [i, s] of scripts.entries()) {
    if (s.accroches) continue;
    const dejaDites = lire().filter((x) => x.numero !== s.numero && x.accroches).flatMap((x) => x.accroches.map((a) => a.texte));
    const { exemple, suite, accroches, statut, alertes } = await ecrireAccroches(s, c, { origines: originesDe(s), dejaDites, appel });
    log(`[${s.numero}] accroches : ${statut}${alerter(alertes)}`);
    scripts[i] = garder({ ...s, exemple, suite, accroches });
  }

  for (const [i, s] of scripts.entries()) {
    if (s.versions) continue;
    const mentions = c.reglages.mentions_acces;
    const acces = mentions.length ? c.produit.acces[mentions[s.numero % mentions.length]] : null;
    const phrasesAvant = lire().filter((x) => x.numero !== s.numero && x.versions).flatMap((x) => Object.values(x.versions).map((v) => phraseProduit(v.lignes, c.marque)));
    const taches = randomInt(2) ? TACHES.redaction : [...TACHES.redaction].reverse();
    const corps = await Promise.all(taches.map((t) => ecrireCorps(s, c, t, { origines: originesDe(s), phrasesAvant, acces, rang: lot.findIndex((x) => x.numero === s.numero), appel })));
    registre.ecrireCle({ ...registre.lireCle(compte), [s.numero]: Object.fromEntries(corps.map((_, k) => [lettre("A", k), reglageTache(taches[k]).modele])) }, compte);
    for (const [k, v] of corps.entries()) log(`[${s.numero}] version ${lettre("A", k)} : ${v.statut}, ${v.mots} mots, ${v.duree_s.join(" à ")} s${alerter(v.alertes)}`);
    scripts[i] = garder({ ...s, versions: Object.fromEntries(corps.map((v, k) => [lettre("A", k), v])), statut: "a_choisir" });
  }
  return scripts;
}

/** Sujets validés des cibles de la répartition, et le script qui se sert déjà de chaque point : pour composer un lot. */
export function sujetsLibres({ compte = "kairn", scripts = lireScripts(compte) } = {}) {
  const md = readFileSync(join(RACINE_STUDIO, lireCycle("1", compte).sujets), "utf8");
  const pris = new Map(scripts.filter((s) => !estAncien(s)).flatMap((s) => s.points.map((p) => [`${s.sujet}.${p}`, s.numero])));
  const { repartition } = lireCompte(compte).scripts;
  return [...md.matchAll(/^### (\S+)/gm)].map((m) => lireSujet(m[1], { compte })).filter((s) => repartition[s.cible])
    .map((s) => ({ id: s.id, cible: s.cible, couverture: s.couvertures.fr.texte, points: s.points.map((p) => ({ numero: p.numero, texte: p.fr, script: pris.get(`${s.id}.${p.numero}`) ?? null })) }));
}
