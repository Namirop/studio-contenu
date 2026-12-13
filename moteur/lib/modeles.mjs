// moteur/lib/modeles.mjs
// Seul point d'entrée des modèles : `appelerTache("tri", { systeme, consigne, schema })`. La table modeles.json dit,
// pour chaque tâche, le modèle et le canal :
//   - claude-cli : `claude -p` sur l'abonnement, 0 $, jamais de clé API transmise (lib/claude-cli.mjs) ;
//   - api-anthropic : API d'Anthropic, payante ;
//   - openrouter : OpenRouter, payant (lib/openrouter.mjs).
// Passer une tâche d'un canal à l'autre, c'est changer sa ligne. Un canal en échec lève une erreur : aucun autre ne
// prend sa place, donc rien ne devient payant sans que la table le dise.
//
// Une demande s'écrit une fois et vaut pour les trois canaux : texte (`consigne`) ou conversation (`messages`, contenu
// en texte ou en blocs, forme Anthropic ou OpenAI), images en blocs ou en fichiers (`fichiers`), `schema` en JSON
// Schema ou zod. Chaque appel est noté dans donnees/journaux/modeles.jsonl (durée, coût payé, prix catalogue) : le
// bilan hebdomadaire en tire ce que la veille coûterait par l'API (sources/hebdo.mjs).

import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import { ENV_PARTAGE, RACINE_STUDIO } from "./chemins.mjs";
import { appelCli, conversationEnConsigne } from "./claude-cli.mjs";
import { appelerModele } from "./openrouter.mjs";

export const CANAUX = ["claude-cli", "api-anthropic", "openrouter"];
export const FICHIER_TABLE = join(RACINE_STUDIO, "moteur", "modeles.json");
export const FICHIER_JOURNAL = join(RACINE_STUDIO, "donnees", "journaux", "modeles.jsonl");
const ESSAIS_CLI = 3;

const SchemaTable = z.strictObject({
  _lire: z.string(),
  taches: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), z.strictObject({ canal: z.enum(CANAUX), modele: z.string().min(1), flex: z.boolean().optional(), reasoning: z.boolean().optional() })),
  prixUsdParMTok: z.record(z.string(), z.strictObject({ entree: z.number().positive(), sortie: z.number().positive() })),
}).superRefine((t, ctx) => {
  for (const [nom, r] of Object.entries(t.taches)) {
    // Un identifiant OpenRouter porte son éditeur (« anthropic/… ») ; la CLI et l'API d'Anthropic n'en veulent pas.
    if (r.modele !== "appelant" && (r.canal === "openrouter") !== r.modele.includes("/")) ctx.addIssue({ code: "custom", path: ["taches", nom, "modele"], message: `« ${r.modele} » n'est pas un modèle du canal ${r.canal}` });
    if (r.canal === "api-anthropic" && !t.prixUsdParMTok[r.modele]) ctx.addIssue({ code: "custom", path: ["prixUsdParMTok"], message: `prix manquant pour ${r.modele}` });
  }
});

/** Table validée. Pur sur l'objet lu. */
export function validerTable(brut) {
  const r = SchemaTable.safeParse(brut);
  if (!r.success) throw new Error(`modeles.json invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  return r.data;
}

let memoire = null;
export const lireTable = () => (memoire ??= validerTable(JSON.parse(readFileSync(FICHIER_TABLE, "utf8"))));

/** Réglage d'une tâche : { canal, modele, … }. Une tâche absente de la table est une erreur. */
export function reglageTache(tache, table = lireTable()) {
  const r = table.taches[tache];
  if (!r) throw new Error(`tâche « ${tache} » absente de moteur/modeles.json`);
  return r;
}

/** La tâche passe-t-elle par un canal payant ? Sert aux dry-runs et aux plafonds des appelants. */
export const estPayante = (tache, table) => reglageTache(tache, table).canal !== "claude-cli";

/** Modèle demandé à la CLI ou à l'API, sans l'éditeur ; « appelant » exige que l'appelant le donne. */
function modeleDe(tache, reglage, demande) {
  if (reglage.modele !== "appelant") return reglage.modele;
  if (!demande) throw new Error(`tâche « ${tache} » : le modèle doit être donné par l'appelant`);
  return reglage.canal === "openrouter" ? demande : demande.replace(/^anthropic\//, "");
}

// --- Formes communes ----------------------------------------------------------------------------

const estZod = (s) => typeof s?.safeParse === "function";
/** JSON Schema d'une demande. `$schema`, que zod écrit toujours, est retiré : la CLI refuse un schéma qui le porte. */
export const enJsonSchema = (s) => { const { $schema: _dialecte, ...reste } = estZod(s) ? z.toJSONSchema(s) : s; return reste; };
const TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };
const enBloc = (c) => (typeof c === "string" ? [{ type: "text", text: c }] : c);

/** Blocs d'une conversation ramenés à la forme Anthropic : texte, image base64 ou par URL. Une vidéo reste refusée. Pur. */
export function versAnthropic(blocs) {
  return enBloc(blocs).map((b) => {
    if (b.type === "text" || b.type === "image") return b;
    if (b.type === "image_url") {
      const m = b.image_url.url.match(/^data:([^;]+);base64,(.*)$/s);
      return { type: "image", source: m ? { type: "base64", media_type: m[1], data: m[2] } : { type: "url", url: b.image_url.url } };
    }
    throw new Error(`bloc « ${b.type} » : seul le canal openrouter sait le lire`);
  });
}

/** Blocs ramenés à la forme OpenAI qu'attend OpenRouter. Pur. */
export function versOpenRouter(blocs) {
  if (typeof blocs === "string") return blocs;
  return blocs.map((b) => (b.type === "image" ? { type: "image_url", image_url: { url: b.source.type === "url" ? b.source.url : `data:${b.source.media_type};base64,${b.source.data}` } } : b));
}

/** Fichiers images ({ dossier, noms }) en blocs, chacun précédé de son nom : la consigne les cite par leur nom. */
const blocsFichiers = ({ dossier, noms }) => noms.flatMap((n) => [{ type: "text", text: `Fichier ${n} :` }, { type: "image", source: { type: "base64", media_type: TYPES[extname(n).toLowerCase()] ?? "image/jpeg", data: readFileSync(join(dossier, n)).toString("base64") } }]);

/** Conversation complète : { systeme, messages } quel que soit ce que l'appelant a donné. Pur hors lecture des fichiers. */
export function conversation({ systeme, consigne, messages, fichiers }, avecFichiers = true) {
  const liste = messages ?? [{ role: "user", content: consigne }];
  const sys = [systeme, ...liste.filter((m) => m.role === "system").map((m) => m.content)].filter(Boolean).join("\n\n");
  const tours = liste.filter((m) => m.role !== "system").map((m) => ({ ...m }));
  if (avecFichiers && fichiers?.noms.length) {
    const i = tours.findIndex((m) => m.role === "user");
    tours[i] = { ...tours[i], content: [...enBloc(tours[i].content), ...blocsFichiers(fichiers)] };
  }
  return { systeme: sys || undefined, messages: tours };
}

/** Prix catalogue d'un usage de l'API Anthropic ; null si le modèle n'a pas de prix dans la table. Pur. */
export function prixUsage(usage, modele, prix) {
  const p = prix[modele];
  if (!p || !usage) return null;
  const entree = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) * 1.25 + (usage.cache_read_input_tokens ?? 0) * 0.1;
  return (entree * p.entree + (usage.output_tokens ?? 0) * p.sortie) / 1e6;
}

/**
 * Repli côté serveur si le modèle décline : documenté pour Opus 5 et Fable, où des classifieurs peuvent refuser une
 * requête. Rien à envoyer pour les autres modèles.
 */
export function optionsRepli(modele) {
  if (!/^claude-(opus-5|fable-5)/.test(modele)) return { corps: {}, requete: undefined };
  return { corps: { fallbacks: "default" }, requete: { headers: { "anthropic-beta": "server-side-fallback-2026-07-01" } } };
}

// --- Canaux -------------------------------------------------------------------------------------

function cleApi(nom) {
  if (!process.env[nom]?.trim() && existsSync(ENV_PARTAGE)) process.loadEnvFile(ENV_PARTAGE);
  const cle = process.env[nom]?.trim();
  if (!cle) throw new Error(`${nom} absente du .env`);
  return cle;
}

/** claude -p. Des images en blocs sont posées dans un dossier temporaire et lues par l'outil Read. */
async function parCli(d, modele, appel) {
  const conv = conversation(d, false);
  const images = conv.messages.flatMap((m) => versAnthropic(m.content)).filter((b) => b.type === "image");
  const dossier = images.length ? mkdtempSync(join(tmpdir(), "modele-")) : null;
  try {
    let n = 0;
    const messages = !dossier ? conv.messages : conv.messages.map((m) => ({ ...m, content: versAnthropic(m.content).map((b) => {
      if (b.type !== "image") return b;
      if (b.source.type !== "base64") throw new Error("image par URL : la télécharger avant un appel claude -p");
      const nom = `image-${String(++n).padStart(2, "0")}.${b.source.media_type.split("/")[1].replace("jpeg", "jpg")}`;
      writeFileSync(join(dossier, nom), Buffer.from(b.source.data, "base64"));
      return { type: "text", text: `[image ${nom}]` };
    }) }));
    const consigne = `${dossier ? "Ouvre chaque image citée entre crochets avec l'outil Read, dans le dossier courant.\n\n" : ""}${conversationEnConsigne(messages)}`;
    const lecture = Boolean(dossier || d.fichiers?.noms.length);
    if (dossier && d.fichiers) throw new Error("images en blocs et en fichiers dans la même demande");
    const cwd = dossier ?? d.fichiers?.dossier;
    for (let essai = 1; ; essai++) {
      try {
        const r = await appel({ systeme: conv.systeme, consigne, modele, schema: d.schema ? enJsonSchema(d.schema) : null, outils: lecture ? ["Read"] : [], ...(lecture ? { cwd } : {}), ...(d.delaiMs ? { delaiMs: d.delaiMs } : {}), ...(d.effort ? { effort: d.effort } : {}) });
        return { resultat: r.resultat, coutUsd: 0, coutListeUsd: r.coutListeUsd ?? null, usage: null, modele };
      } catch (e) {
        // La CLI s'arrête parfois au démarrage ou dépasse son délai quand la machine est chargée : un nouvel essai suffit.
        if (essai >= ESSAIS_CLI || !/sortie non JSON|délai de/.test(e.message)) throw e;
      }
    }
  } finally {
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  }
}

let client = null;
async function parApi(d, modele, table) {
  client ??= new Anthropic({ apiKey: cleApi("ANTHROPIC_API_KEY"), maxRetries: 4 });
  const conv = conversation(d);
  const repli = optionsRepli(modele);
  const format = !d.schema ? {} : { format: estZod(d.schema) ? zodOutputFormat(d.schema) : { type: "json_schema", schema: d.schema } };
  const requete = {
    model: modele, max_tokens: d.maxSortie ?? 8000, ...(conv.systeme ? { system: conv.systeme } : {}),
    ...(d.schema || d.effort ? { output_config: { ...(d.effort ? { effort: d.effort } : {}), ...format } } : {}),
    messages: conv.messages.map((m) => ({ ...m, content: typeof m.content === "string" ? m.content : versAnthropic(m.content) })), ...repli.corps,
  };
  // La sortie structurée ne contraint pas toujours les listes fermées : `essaisSortie` permet un second essai.
  for (let essai = 1; ; essai++) {
    let rep;
    try {
      rep = estZod(d.schema) ? await client.messages.parse(requete, repli.requete) : await client.messages.create(requete, repli.requete);
    } catch (e) {
      if (essai < (d.essaisSortie ?? 1) && /parse structured output/i.test(e.message)) continue;
      throw e;
    }
    if (rep.stop_reason === "refusal") throw new Error(`refus du modèle (${rep.stop_details?.category ?? "sans catégorie"})`);
    const texte = rep.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    let resultat = texte;
    if (d.schema) { resultat = rep.parsed_output ?? null; if (!estZod(d.schema)) try { resultat = JSON.parse(texte); } catch { resultat = null; } }
    if (d.schema && (resultat == null || rep.stop_reason === "max_tokens")) {
      if (essai < (d.essaisSortie ?? 1)) continue;
      throw new Error(`sortie invalide (stop_reason : ${rep.stop_reason})`);
    }
    const cout = prixUsage(rep.usage, modele, table.prixUsdParMTok);
    return { resultat, coutUsd: cout ?? 0, coutListeUsd: cout, usage: rep.usage, modele: rep.model ?? modele };
  }
}

async function parOpenRouter(d, modele, reglage) {
  const conv = conversation(d);
  // Un JSON Schema passe tel quel ; OpenRouter attend un objet qui valide, comme un schéma zod.
  const schema = !d.schema || estZod(d.schema) ? d.schema : z.fromJSONSchema(d.schema);
  if (!schema) throw new Error("le canal openrouter demande un schéma de sortie");
  const r = await appelerModele({
    cle: cleApi("MOTEUR_OPENROUTER_API_KEY"), modele, schema, schemaNom: d.schemaNom ?? "sortie",
    messages: [...(conv.systeme ? [{ role: "system", content: conv.systeme }] : []), ...conv.messages.map((m) => ({ ...m, content: versOpenRouter(m.content) }))],
    maxSortie: d.maxSortie ?? 4000, flex: d.flex ?? reglage.flex ?? false, reasoning: d.reasoning ?? reglage.reasoning ?? false,
    ...Object.fromEntries(["provider", "temperature", "essaisMax", "retryFormat", "delaiMaxMs"].filter((k) => d[k] !== undefined).map((k) => [k, d[k]])),
  });
  return { ...r, resultat: r.valeur, coutListeUsd: r.coutUsd };
}

// --- Entrée -------------------------------------------------------------------------------------

/** Ligne du journal des appels. Pur. */
export const ligneAppel = ({ le, tache, canal, modele, dureeMs, coutUsd = null, coutListeUsd = null, erreur = null }) => ({ le, tache, canal, modele, duree_s: Math.round(dureeMs / 100) / 10, cout_usd: coutUsd, catalogue_usd: coutListeUsd, ...(erreur ? { erreur } : {}) });

function journaliser(ligne) {
  // Les tests n'écrivent pas dans les données.
  if (process.env.NODE_TEST_CONTEXT) return;
  try { mkdirSync(dirname(FICHIER_JOURNAL), { recursive: true }); appendFileSync(FICHIER_JOURNAL, `${JSON.stringify(ligne)}\n`); } catch (e) { console.error(`journal des modèles : ${e.message}`); }
}

/**
 * Appelle le modèle d'une tâche par son canal. Demande : { systeme?, consigne? | messages?, fichiers?, schema?,
 * modele? (tâche « appelant » seulement), maxSortie?, delaiMs?, effort?, essaisSortie?, et les options d'OpenRouter }.
 * Rend { resultat, valeur (le même), coutUsd (payé ; 0 par la CLI), coutListeUsd, usage, modele, canal, duree }.
 * `simuler` remplace le canal en test : il reçoit ce que recevrait appelCli et rend { resultat }.
 */
export async function appelerTache(tache, demande, { simuler = null, table = lireTable() } = {}) {
  const reglage = reglageTache(tache, table);
  const modele = modeleDe(tache, reglage, demande.modele);
  const debut = Date.now();
  const note = (x) => journaliser(ligneAppel({ le: new Date(debut).toISOString(), tache, canal: reglage.canal, modele, dureeMs: Date.now() - debut, ...x }));
  try {
    const r = simuler || reglage.canal === "claude-cli" ? await parCli(demande, modele, simuler ?? appelCli)
      : reglage.canal === "api-anthropic" ? await parApi(demande, modele, table) : await parOpenRouter(demande, modele, reglage);
    if (estZod(demande.schema) && reglage.canal === "claude-cli") r.resultat = demande.schema.parse(r.resultat);
    if (!simuler) note(r);
    return { ...r, valeur: r.resultat, canal: reglage.canal, duree: Date.now() - debut };
  } catch (e) {
    if (!simuler) note({ erreur: String(e.message).slice(0, 160), coutUsd: e.coutUsd ?? null });
    throw e;
  }
}

/** Journal des appels depuis `depuisMs`. */
export function lireAppels(depuisMs = 0, fichier = FICHIER_JOURNAL) {
  if (!existsSync(fichier)) return [];
  return readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((l) => Date.parse(l.le) >= depuisMs);
}

/**
 * Bilan par tâche sur `jours` jours : appels, échecs, durée, coût payé, prix catalogue, projection sur 30 jours. Pur.
 */
export function bilanTaches(appels, jours) {
  return [...Map.groupBy(appels, (a) => a.tache)].map(([tache, l]) => {
    const somme = (k) => l.reduce((s, a) => s + (a[k] ?? 0), 0);
    return { tache, canal: l.at(-1).canal, modele: l.at(-1).modele, appels: l.length, echecs: l.filter((a) => a.erreur).length, duree_s: somme("duree_s"), paye: somme("cout_usd"), catalogue: somme("catalogue_usd"), projection: (somme("catalogue_usd") / jours) * 30 };
  }).sort((a, b) => b.catalogue - a.catalogue);
}
