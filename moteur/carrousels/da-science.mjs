// lib/da-science.mjs
// Direction artistique du gabarit « science » : page claire éditoriale (inspirée des carrousels
// StudyTok « neuroscience backed », voir inspirations/carrousels/science-editorial/), adaptée à la
// charte Kairn, mêmes polices (Bricolage / Satoshi / Geist Mono). Photo en encart, jamais en fond.
//
// Couleurs : la palette « lavis » de l'app (Desktop/kairn/app/globals.css, depuis le 08/10/2026),
// avec ses rôles. L'accent bleu porte ce que le produit demande (ici « Lien en bio ») ; sa variante
// claire sert de surligneur et de pastille ; le lichen ne dit que la maîtrise (« tu as juste »).
// Valeurs : comptes/kairn/da/jetons.json, section science (lue et validée par da.mjs).
import { JETONS } from "./da.mjs";

const S = JETONS.science;
export const COULEURS_SCIENCE = S.couleurs;
export const FORMATS_SCIENCE = S.formats; // canevas et marges des zones d'interface de chaque appli
export const MARGE_SCIENCE = S.marge;
export const PHOTO = S.photo; // photos en encart des slides « mecanisme »
export const TYPO_SCIENCE = S.typo;
export const LUMIERE_ROCHE = S.lumiere_roche; // lueurs du fond de la slide produit, celles des panneaux roche de l'app
export const SOULIGNE = S.souligne; // soulignement des mots-clés (*…*)
