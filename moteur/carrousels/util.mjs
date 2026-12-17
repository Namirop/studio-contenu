// lib/util.mjs — petits utilitaires partagés.

/** Extrait le premier objet/tableau JSON d'une réponse Claude (tolère les ``` et le texte autour). */
export function extraireJson(texte) {
  if (!texte) throw new Error("réponse vide");
  const sansFence = texte.replace(/```(?:json)?/gi, "").trim();
  const debut = sansFence.search(/[[{]/);
  if (debut === -1) throw new Error(`aucun JSON trouvé dans : ${texte.slice(0, 200)}`);
  const ouvre = sansFence[debut];
  const ferme = ouvre === "[" ? "]" : "}";
  let profondeur = 0, dansChaine = false, echap = false;
  for (let i = debut; i < sansFence.length; i++) {
    const c = sansFence[i];
    if (dansChaine) {
      if (echap) echap = false;
      else if (c === "\\") echap = true;
      else if (c === '"') dansChaine = false;
    } else if (c === '"') dansChaine = true;
    else if (c === ouvre) profondeur++;
    else if (c === ferme) {
      profondeur--;
      if (profondeur === 0) return JSON.parse(sansFence.slice(debut, i + 1));
    }
  }
  throw new Error("JSON non terminé dans la réponse");
}

const lignes = (v) => (Array.isArray(v) ? v.join(" ") : v);
const sansMarques = (s) => String(s || "").replace(/\*([^*]+)\*/g, "$1"); // retire les *soulignés*

/** Résumé texte d'une slide (pour les prompts de rédaction/classement). */
export function slideEnTexte(slide) {
  if (slide.type === "tier") return `TIER LIST — ${lignes(slide.titre)} : ${slide.rangs.map((r) => `${r.rang} = ${r.items.join(", ")}`).join(" ; ")}`;
  if (slide.type === "couverture") {
    return slide.nombre ? `COUVERTURE — ${slide.nombre} ${lignes(slide.titre)}. ${slide.sous_titre}` : `COUVERTURE — ${lignes(slide.titre)}`;
  }
  if (slide.type === "fin") return `FIN — ${[lignes(slide.titre), slide.ligne, slide.ligne && slide.paragraphe, slide.lien].filter(Boolean).join(" / ")}`;
  if (slide.type === "mecanisme") return `#${slide.numero} ${slide.nom} — ${lignes(slide.titre)}. ${sansMarques(slide.corps)}`;
  if (slide.type === "kairn" || slide.type === "produit") return `PRODUIT (renvoie au #${slide.renvoi}) : ${lignes(slide.titre)} ${slide.corps ?? `${slide.rate} / ${slide.reussi}`}`;
  return `#${slide.numero} — ${lignes(slide.instruction)} → ${lignes(slide.reflexe)}. ${slide.corps}`;
}

/** Le texte concret de la slide (sans les métadonnées), pour juger le lien image/texte. */
export function texteSlide(slide) {
  if (slide.type === "tier") return `${lignes(slide.titre)} ${slide.rangs.flatMap((r) => r.items).join(", ")}`;
  if (slide.type === "couverture") return [lignes(slide.titre), slide.sous_titre].filter(Boolean).join(". ");
  if (slide.type === "mecanisme") return `${slide.nom}. ${lignes(slide.titre)}. ${sansMarques(slide.corps)}`;
  if (slide.type === "fin") return [lignes(slide.titre), slide.paragraphe].filter(Boolean).join(" ");
  return `${lignes(slide.instruction)} ${lignes(slide.reflexe)} ${slide.corps}`;
}
