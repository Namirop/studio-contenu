// Client ElevenLabs minimal (Node 22+, sans dépendance). Repris de voix-off-bd/tools/voices/lib.mjs :
// même enveloppe fetch, même ajout/retrait d'une voix de la bibliothèque quand l'API l'exige.
import { existsSync } from "node:fs";
import { join } from "node:path";

export const API = "https://api.elevenlabs.io";

// Clé partagée dans ../commun/.env (un .env local de la veille prime, une variable déjà posée aussi)
export function chargerCle(racineVeille) {
  for (const f of [join(racineVeille, ".env"), join(racineVeille, "..", "commun", ".env")]) {
    if (existsSync(f)) process.loadEnvFile(f);
  }
  const cle = process.env.ELEVENLABS_API_KEY?.trim();
  if (!cle) throw new Error("ELEVENLABS_API_KEY manquante (../commun/.env).");
  return cle;
}

export async function api(cle, route, { method = "GET", body, raw = false } = {}) {
  const res = await fetch(API + route, {
    method,
    headers: { "xi-api-key": cle, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const texte = await res.text();
    const err = new Error(`${method} ${route.split("?")[0]} → ${res.status} ${texte.slice(0, 400)}`);
    err.status = res.status;
    err.body = texte;
    throw err;
  }
  return raw ? res : res.json();
}

export async function solde(cle) {
  const s = await api(cle, "/v1/user/subscription");
  return {
    offre: s.tier,
    utilises: s.character_count,
    limite: s.character_limit,
    restants: s.character_limit - s.character_count,
    remise: new Date(s.next_character_count_reset_unix * 1000),
    emplacements: { pris: s.voice_slots_used, max: s.voice_limit },
  };
}

/**
 * Synthèse avec horodatage par caractère. Une voix de la bibliothèque partagée est d'abord
 * utilisée telle quelle ; si l'API la refuse, elle est ajoutée au compte (emplacement vérifié)
 * puis retirée juste après pour libérer l'emplacement.
 */
export async function synthese(cle, { voix, texte, modele, reglages }) {
  const appel = (id) =>
    api(cle, `/v1/text-to-speech/${id}/with-timestamps?output_format=mp3_44100_128`, {
      method: "POST",
      // language_code refusé par multilingual_v2 (doc ElevenLabs) : envoyé aux autres modèles seulement
      body: {
        text: texte,
        model_id: modele,
        voice_settings: reglages,
        ...(modele === "eleven_multilingual_v2" ? {} : { language_code: "fr" }),
      },
    });
  try {
    return await appel(voix.voiceId);
  } catch (e) {
    const refusVoix = [400, 403, 404].includes(e.status) && /voice/i.test(e.body ?? "");
    if (!refusVoix || !voix.publicOwnerId) throw e;
  }
  const s = await solde(cle);
  if (s.emplacements.pris >= s.emplacements.max) {
    throw new Error(`plus d'emplacement de voix (${s.emplacements.pris}/${s.emplacements.max}) pour « ${voix.nom} »`);
  }
  const ajout = await api(cle, `/v1/voices/add/${voix.publicOwnerId}/${voix.voiceId}`, {
    method: "POST",
    body: { new_name: `casting ${voix.nom}`.slice(0, 60) },
  });
  const id = ajout.voice_id ?? voix.voiceId;
  try {
    return await appel(id);
  } finally {
    await api(cle, `/v1/voices/${id}`, { method: "DELETE" }).catch(() => {});
  }
}

// Débit de parole à partir de l'alignement : mots / (fin du dernier caractère − début du premier)
export function debit(texte, alignement) {
  const debuts = alignement?.character_start_times_seconds ?? [];
  const fins = alignement?.character_end_times_seconds ?? [];
  if (!debuts.length) return null;
  const parole = fins.at(-1) - debuts[0];
  const mots = texte.split(/\s+/).filter((m) => /\p{L}|\d/u.test(m)).length;
  return { duree: Math.round(fins.at(-1) * 100) / 100, motsParSeconde: Math.round((mots / parole) * 100) / 100, mots };
}

/**
 * Caractères décomptés par la génération lancée quand le compteur du compte valait `utilisesAvant`, lus dans
 * l'historique (le compteur de l'abonnement se met à jour avec retard). Repérage par le compteur et non par la
 * date : l'horloge du PC peut différer de celle du serveur (27 s d'écart observé le 05/10/2026). Attend jusqu'à 100 s.
 */
export async function decompte(cle, utilisesAvant) {
  for (let essai = 0; essai < 20; essai++) {
    const { history } = await api(cle, "/v1/history?page_size=5");
    const h = history.find((x) => x.character_count_change_from >= utilisesAvant);
    if (h) return h.character_count_change_to - h.character_count_change_from;
    await new Promise((r) => setTimeout(r, 5000));
  }
  return null;
}
