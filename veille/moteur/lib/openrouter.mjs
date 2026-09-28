// moteur/lib/openrouter.mjs
// Appel d'un modèle via OpenRouter (tous les candidats du banc passent par là). Sortie JSON validée
// par un schéma zod. Règles du banc :
//   - reasoning coupé (sauf candidat qui l'exige) ;
//   - usage accounting : le coût réel revient dans la réponse (data.usage.cost) ;
//   - palier Flex pour Gemini : provider { sort: price, allow_fallbacks } → prend le moins cher
//     (Flex) et bascule sur Standard si Flex est indisponible (règle Romain) ;
//   - indisponibilité (timeout, 429, 5xx, réponse vide) : on réessaie, ça ne disqualifie PAS ;
//   - échec de format (JSON invalide ou schéma non respecté) : ErreurFormat, pas de retry, disqualifie.

import { z } from "zod";

const API = "https://openrouter.ai/api/v1/chat/completions";
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Échec de format/schéma : disqualifiant (un seul suffit à écarter le candidat pour la tâche). */
export class ErreurFormat extends Error {
  constructor(message) {
    super(message);
    this.name = "ErreurFormat";
  }
}

/** Indisponibilité après tous les essais : ne disqualifie pas (à réessayer / signaler). */
export class ErreurIndispo extends Error {
  constructor(message) {
    super(message);
    this.name = "ErreurIndispo";
  }
}

const STATUTS_INDISPO = new Set([408, 409, 425, 429, 500, 502, 503, 504, 520, 522, 524, 529]);

/**
 * Appelle `modele` avec `messages` (format OpenAI/OpenRouter). Rend { valeur, coutUsd, usage,
 * provider, modele }. `schema` est un schéma zod : il devient le response_format json_schema ET
 * valide la réponse. `flex` épingle le palier le moins cher avec repli (Gemini).
 */
export async function appelerModele({
  cle,
  modele,
  messages,
  schema,
  schemaNom = "sortie",
  maxSortie = 1024,
  flex = false,
  provider = null,
  temperature = 0,
  reasoning = false,
  essaisMax = 4,
  delaiMaxMs = 180_000,
  baseDelaiMs = 2000,
}) {
  if (!cle) throw new Error("MOTEUR_OPENROUTER_API_KEY absente : émission impossible");
  const corps = {
    model: modele,
    messages,
    max_tokens: maxSortie,
    temperature,
    reasoning: reasoning ? { enabled: true } : { enabled: false },
    usage: { include: true },
    response_format: {
      type: "json_schema",
      json_schema: { name: schemaNom, strict: true, schema: z.toJSONSchema(schema) },
    },
  };
  // `provider` explicite prime (ex. forcer Vertex pour la vidéo base64) ; sinon Flex = le moins cher.
  if (provider) corps.provider = provider;
  else if (flex) corps.provider = { sort: "price", allow_fallbacks: true };

  let derniereIndispo = null;
  for (let essai = 0; essai < essaisMax; essai++) {
    if (essai > 0) await attendre(baseDelaiMs * 2 ** (essai - 1));
    let reponse;
    try {
      reponse = await fetch(API, {
        method: "POST",
        headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
        body: JSON.stringify(corps),
        signal: AbortSignal.timeout(delaiMaxMs),
      });
    } catch (e) {
      derniereIndispo = `réseau/timeout : ${e.message}`;
      continue;
    }
    if (STATUTS_INDISPO.has(reponse.status)) {
      derniereIndispo = `HTTP ${reponse.status}`;
      continue;
    }
    const data = await reponse.json().catch(() => null);
    if (!reponse.ok || !data) {
      // 4xx hors indispo = requête refusée (clé, modèle, entrée) : ni format ni indispo.
      throw new Error(`OpenRouter refuse ${modele} (HTTP ${reponse.status}) : ${JSON.stringify(data).slice(0, 300)}`);
    }
    const texte = data.choices?.[0]?.message?.content;
    if (!texte) {
      derniereIndispo = "réponse vide";
      continue;
    }
    let brut;
    try {
      brut = JSON.parse(texte);
    } catch {
      throw new ErreurFormat(`JSON invalide de ${modele} : ${texte.slice(0, 200)}`);
    }
    const v = schema.safeParse(brut);
    if (!v.success) {
      throw new ErreurFormat(`schéma non respecté par ${modele} : ${v.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 300)}`);
    }
    return {
      valeur: v.data,
      coutUsd: typeof data.usage?.cost === "number" ? data.usage.cost : null,
      usage: data.usage ?? null,
      provider: data.provider ?? null,
      modele: data.model ?? modele,
    };
  }
  throw new ErreurIndispo(`${modele} indisponible après ${essaisMax} essais (${derniereIndispo})`);
}
