// lib/classement.mjs
// Classement des candidates d'une slide par Claude Haiku (vision), sur les critères de la DA
// Kairn : lien avec le TEXTE de cette slide, lumière chaude de fin de journée, aspect photo de
// téléphone réelle (pas corporate), et une zone calme où poser le texte.

import { existsSync, readFileSync } from "node:fs";
import { extraireJson, texteSlide } from "./util.mjs";
import { coutClaude } from "./budget.mjs";

const SYSTEME = `Tu classes des photos candidates pour une slide d'un carrousel Kairn (contenu FR sobre, fond photo sombre + texte).
Critères, par ordre d'importance :
1. LIEN AVEC LE TEXTE DE CETTE SLIDE (pas le thème général) : la photo doit illustrer ce que dit précisément la slide.
2. LUMIÈRE chaude, fin d'après-midi ou soirée avec une lampe allumée. Ni pièce noire, ni photo surexposée.
3. Aspect PHOTO DE TÉLÉPHONE réelle, prise sur le vif — surtout pas une image corporate, stock posée ou studio.
4. Une ZONE CALME (peu chargée) où le texte pourra se poser sans gêner le sujet.
Si aucune candidate ne colle vraiment au texte, préfère un gros plan sur l'OBJET dont parle la slide à un joli décor hors sujet.
Une photo personnelle (source « perso ») qui correspond au texte est à préférer quand elle est pertinente.
Réponds UNIQUEMENT en JSON : {"classement":[{"id":"...","note":<0-10>,"raison":"<courte>"}]} du meilleur au moins bon, toutes les candidates classées.`;

function blocImage(candidate) {
  // Fichier local (photo perso) → base64 ; sinon URL (Anthropic récupère l'image).
  if (candidate.apercu && existsSync(candidate.apercu)) {
    const ext = candidate.apercu.toLowerCase().endsWith(".png") ? "png" : "jpeg";
    return {
      type: "image",
      source: { type: "base64", media_type: `image/${ext}`, data: readFileSync(candidate.apercu).toString("base64") },
    };
  }
  return { type: "image", source: { type: "url", url: candidate.apercu } };
}

/**
 * Classe les candidates d'une slide. Rend { ordre: candidates triées, notes: Map<id,{note,raison}> }.
 * `consigne` = brief visuel de la slide (facultatif).
 */
export async function classerCandidates(slide, candidates, consigne, { client, config, prix, budget }) {
  if (candidates.length === 0) return { ordre: [], notes: new Map() };
  if (candidates.length === 1) return { ordre: candidates, notes: new Map([[candidates[0].id, { note: 5, raison: "seule candidate" }]]) };

  budget.verifier(config.couts.estimationsUsd.classementParSlide, `classement d'une slide (${candidates.length} images)`);

  const contenu = [
    { type: "text", text: `TEXTE DE LA SLIDE : « ${texteSlide(slide)} »${consigne ? `\nCONSIGNE VISUELLE : ${consigne}` : ""}\n\nVoici les ${candidates.length} candidates :` },
  ];
  candidates.forEach((c, i) => {
    contenu.push({ type: "text", text: `Candidate ${i + 1} — id=${c.id}${c.perso ? " (photo perso)" : ""}` });
    contenu.push(blocImage(c));
  });

  const rep = await client.messages.create({
    model: config.modeles.classement,
    max_tokens: config.classement.maxTokens,
    system: SYSTEME,
    messages: [{ role: "user", content: contenu }],
  });
  budget.ajouter(coutClaude(rep.usage, config.modeles.classement, prix));

  const texte = rep.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const parse = extraireJson(texte);
  const classement = Array.isArray(parse) ? parse : parse.classement || [];

  const notes = new Map();
  for (const e of classement) if (e?.id) notes.set(e.id, { note: e.note ?? 0, raison: e.raison || "" });
  const parId = new Map(candidates.map((c) => [c.id, c]));
  const ordre = [];
  for (const e of classement) if (parId.has(e.id)) ordre.push(parId.get(e.id));
  // Candidates non citées par le modèle : ajoutées à la fin dans l'ordre d'origine.
  for (const c of candidates) if (!ordre.includes(c)) ordre.push(c);
  return { ordre, notes };
}
