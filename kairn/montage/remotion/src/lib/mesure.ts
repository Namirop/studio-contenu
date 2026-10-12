/** Largeur (px) d'un texte dans une police donnée (syntaxe CSS `font`), mesurée sur un canevas : les polices sont déjà chargées. */
let canevas: CanvasRenderingContext2D | null = null;

export function largeurTexte(texte: string, police: string): number {
  if (typeof document === "undefined") return texte.length * 0.6 * 100;
  canevas ??= document.createElement("canvas").getContext("2d");
  if (!canevas) return texte.length * 0.6 * 100;
  canevas.font = police;
  return canevas.measureText(texte).width;
}
