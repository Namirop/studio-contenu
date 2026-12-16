// moteur/savoir/bilan-relecture.mjs
// Section « Relecture des fiches » du bilan hebdomadaire (sources/hebdo.mjs) : ce que le relecteur a changé, les fiches que
// Romain vérifie cette semaine, le taux mesuré sur ses réponses, les règles proposées, l'étape d'autonomie et les avis sur
// les comptes. `rendreRelecture` est pur ; `relectureHebdo` choisit le contrôle, lance l'apprentissage et rend le texte.

import { lireComptes } from "../sources/comptes-suivis.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { apprendre, lireRegles } from "./apprendre.mjs";
import { accordAvis, lireAvisComptes } from "./avis-comptes.mjs";
import { ajusterEtape, bilanAutonomie, lireEtat } from "./autonomie.mjs";
import { A_VERIFIER, choisirControle, lireControles, noterControle, reponsesControle, taux } from "./controle.mjs";
import { listerFiches } from "./index.mjs";
import { lireJournal } from "./journal-relectures.mjs";
import { court } from "./matiere.mjs";

const JOUR = 86_400_000;
const propre = (t) => String(t ?? "—").replace(/\s+/g, " ").replace(/\|/g, "/");

/** « 93 % (28 sur 30) », ou « pas assez de cas (12) » sous `casMin`. Pur. */
export const texteTaux = ({ n, justes }, casMin) => (n < casMin ? `pas assez de cas (${n})` : `${Math.round((justes / n) * 100)} % (${justes} sur ${n})`);

/** Section du bilan, en Markdown. Pur. */
export function rendreRelecture({ semaine, controle, enAttente, fiches, relectures, raisons = new Map(), reponses, regles, causes = [], autonomie, etat, avis, accord, reglages }) {
  const parId = new Map(fiches.map((d) => [court(d.id), d]));
  const lien = (id) => { const d = parId.get(id); return d ? `[@${d.createur}](${d.url})` : id; };
  const n = (issue) => relectures.filter((l) => l.issue === issue).length;
  const L = ["## Relecture des fiches", "", `${relectures.length} fiches relues cette semaine : ${n("accord")} d'accord avec le tri, ${n("corrigee")} corrigées, ${n("a-verifier")} à vérifier.`, ""];
  if (n("corrigee")) {
    L.push("Corrigées par le relecteur (pour en défaire une : `npm run savoir:annuler -- <id>`) :", "");
    for (const l of relectures.filter((x) => x.issue === "corrigee")) L.push(`- ${l.id} ${lien(l.id)} : ${l.de} → ${l.vers}. ${propre(l.raison)}`);
    L.push("");
  }
  L.push(`### À vérifier par toi (semaine ${semaine})`, "");
  if (!controle.length) L.push("Aucune fiche à vérifier.", "");
  else {
    L.push("| n° | Vidéo | Rangée en | Raison | Pourquoi elle est là |", "|--:|---|---|---|---|");
    for (const f of controle) { const d = parId.get(f.id); L.push(`| ${f.n} | ${lien(f.id)} | ${f.cible} | ${propre(f.motif === A_VERIFIER ? d?.a_verifier : d?.raison_cible ?? raisons.get(f.id))} | ${f.motif === A_VERIFIER ? "désaccord" : "tirée au hasard"} |`); }
    L.push("", "Réponse, en une commande (`ok` : toutes les autres sont bien rangées ; `?` : cas limite) :", "", "```bash", `npm run savoir:juger -- ok ${Math.min(2, controle.length)}=culture-g`, "```", "");
    if (enAttente > controle.filter((f) => f.motif === A_VERIFIER).length) L.push(`${enAttente} fiches attendent en tout ; les autres viendront les semaines suivantes.`, "");
  }
  const t = taux(reponses);
  L.push("### Fiches bien rangées", "", "D'après tes réponses seules, sur les fiches tirées au hasard.", "", "| Cible | Bien rangées |", "|---|---|", `| **Toutes** | ${texteTaux(t.total, reglages.taux_cas_min)} |`);
  for (const c of t.parCible) L.push(`| ${c.cible} | ${texteTaux(c, reglages.taux_cas_min)} |`);
  L.push("", "### Règles", "");
  const delaSemaine = regles.filter((r) => r.semaine === semaine);
  const enCours = regles.filter((r) => r.statut === "proposee" && r.semaine !== semaine);
  if (!delaSemaine.length && !enCours.length) L.push(causes.length ? "Aucune règle proposée : aucune cause ne revient assez souvent." : "Aucune règle proposée.");
  for (const r of [...delaSemaine, ...enCours]) {
    const bilan = `${r.test.repares.length} cas réparés, ${r.test.casses.length} cassés sur ${r.test.cas}`;
    L.push(`- **${r.id}** (${r.cible}, ${r.action}), ${{ proposee: `proposée : \`npm run savoir:regle -- ${r.id} oui\` ou \`non\``, rejetee: `rejetée au test : ${r.test.motif}`, appliquee: r.par === "relecteur" ? `appliquée seule (\`npm run savoir:regle -- ${r.id} non\` la retire)` : "appliquée", refusee: "refusée" }[r.statut]}. Cause, ${r.cas.length} cas : ${propre(r.cause)} ${bilan}.`);
    if (r.statut !== "rejetee") L.push(`  - avant : ${propre(r.avant)}`, `  - après : ${propre(r.apres)}`);
  }
  if (causes.length) L.push("", `Causes de la semaine : ${causes.map((c) => `${propre(c.cause)} (${c.cas.length})`).join(" ; ")}`);
  L.push("", "### Autonomie", "", `Étape ${etat.etape}${etat.motif ? ` (${etat.motif})` : ""}. ${autonomie.proposer ? "**Passage à l'étape 2 proposé** : les règles qui passent leur test s'appliqueraient seules. Pour l'accepter : `npm run savoir:etape -- 2`." : etat.etape === 1 ? `Pour proposer l'étape 2, il manque : ${autonomie.manque.join(" ; ")}.` : `Erreurs nettes : ${autonomie.nettes.erreurs} sur ${autonomie.nettes.n}.`}`, "");
  if (avis.length || accord.n) {
    L.push("### Comptes proposés : avis du relecteur", "");
    for (const a of avis) L.push(`- @${a.compte} : **${a.avis}**. ${propre(a.raison)}`);
    if (accord.n) L.push(`- Accord avec tes réponses jusqu'ici : ${accord.accords} sur ${accord.n}.`);
    L.push("");
  }
  return L.join("\n");
}

/** Passage hebdomadaire de la relecture. Rend le texte de la section ; une erreur de l'apprentissage n'empêche pas le reste. */
export async function relectureHebdo({ compte = "kairn", semaine, maintenant = new Date(), log = console.log, appel = null }) {
  const veille = lireVeilleCompte(compte);
  const reglages = veille.quotidien.relecture;
  const t = maintenant.getTime();
  const journal = lireJournal(compte);
  const fiches = listerFiches().map((f) => f.donnees);
  const choix = { fiches, journal, semaine, maintenant: t, total: reglages.controle.fiches, hasardMin: reglages.controle.hasard_min };
  const { fiches: nouveau, enAttente } = choisirControle(choix);
  // Un second bilan la même semaine garde le contrôle déjà demandé : ses numéros servent peut-être déjà.
  const deja = lireControles(compte).find((c) => c.semaine === semaine);
  const controle = deja?.fiches ?? nouveau;
  if (!deja && controle.length) noterControle({ semaine, le: maintenant.toISOString(), fiches: controle }, compte);
  const bilan = (etat) => bilanAutonomie({ etat, journal, regles: lireRegles(compte), reglages, maintenant: t });
  const etat = ajusterEtape(compte, bilan(lireEtat(compte)), t);
  let causes = [];
  let erreur = null;
  try { ({ causes } = await apprendre({ compte, journal, semaine, reglages: reglages.regles, etape: etat.etape, maintenant, log, appel })); } catch (e) { erreur = `apprentissage : ${e.message}`; log(`  ${erreur}`); }
  const avis = lireAvisComptes(compte);
  const proposes = new Set(Object.entries(lireComptes().comptes ?? {}).filter(([, c]) => c.statut === "propose").map(([nom]) => nom));
  const texte = rendreRelecture({
    semaine, controle, enAttente, fiches, relectures: journal.filter((l) => l.par === "relecteur" && l.origine === "quotidien" && t - Date.parse(l.le) <= 7 * JOUR), raisons: new Map(journal.map((l) => [l.id, l.raison])), reponses: reponsesControle(journal),
    regles: lireRegles(compte), causes, autonomie: bilan(etat), etat, avis: avis.filter((a) => proposes.has(a.compte)), accord: accordAvis(avis, veille), reglages,
  });
  return { texte, erreur };
}
