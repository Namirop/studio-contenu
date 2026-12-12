// moteur/carrousels/jetons-app.mjs
// Aligne les couleurs et les polices des jetons de DA sur le code de l'app : les valeurs sont lues dans ses
// feuilles de jetons (variables CSS) et dans son module de polices, d'après la table `source` de jetons.json
// (rôle du studio → jeton de l'app). Rien n'est recopié à la main. Lancé par scripts/aligner-jetons.mjs.

/** Les variables CSS `--nom: #rrggbb;` d'une feuille, en minuscules. */
export function lireVariablesCss(css) {
  const variables = {};
  for (const [, nom, valeur] of css.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) variables[nom] = valeur.toLowerCase();
  return variables;
}

/**
 * Les polices de l'app par rôle (`display`, `texte`, `donnees`), d'après les exports `police<Role>` de son module :
 * le nom de la fonction next/font/google, ou pour une police locale le nom de fichier avant la graisse.
 */
export function lirePolicesApp(source) {
  const polices = {};
  for (const [, role, appel, corps] of source.matchAll(/export const police(\w+)\s*=\s*(\w+)\(\{([\s\S]*?)\}\);/g)) {
    const nom = appel === "localFont" ? /path:\s*"[^"]*\/([A-Za-z]+)-\d+\.\w+"/.exec(corps)?.[1] : appel;
    if (nom) polices[role.toLowerCase()] = nom;
  }
  return polices;
}

const hexVersRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** La valeur d'un rôle : `"--jeton"`, ou `{ jeton, alpha }` (rgba), ou `{ jeton, format: "rgb" }` (« r, g, b »). */
function valeurDe(regle, variables) {
  const { jeton, alpha, format } = typeof regle === "string" ? { jeton: regle } : regle;
  const hex = variables[jeton];
  if (!hex) throw new Error(`jeton ${jeton} absent de la feuille de l'app`);
  if (alpha !== undefined) return `rgba(${hexVersRgb(hex).join(", ")}, ${alpha})`;
  if (format === "rgb") return hexVersRgb(hex).join(", ");
  return hex;
}

/**
 * Nouveaux jetons alignés sur l'app, et la liste des écarts corrigés.
 * @param jetons   contenu de jetons.json (avec `source`)
 * @param css      feuille des couleurs de l'app
 * @param polices  module des polices de l'app
 */
export function alignerJetons(jetons, css, polices) {
  const { source } = jetons;
  const variables = lireVariablesCss(css);
  const app = lirePolicesApp(polices);
  const suivant = structuredClone(jetons);
  const ecarts = [];

  for (const [chemin, regle] of Object.entries(source.couleurs)) {
    const [section, cle] = chemin.split(".");
    const valeur = valeurDe(regle, variables);
    const avant = suivant[section].couleurs[cle];
    if (avant !== valeur) ecarts.push(`${chemin} : ${avant ?? "—"} → ${valeur}`);
    suivant[section].couleurs[cle] = valeur;
  }

  for (const [roleStudio, roleApp] of Object.entries(source.polices.roles)) {
    const nomApp = app[roleApp];
    if (!nomApp) throw new Error(`police « ${roleApp} » introuvable dans le module de polices de l'app`);
    const famille = source.polices.familles[nomApp];
    if (!famille) throw new Error(`l'app utilise ${nomApp}, que le studio n'a pas (kairn/polices, source.polices.familles)`);
    if (suivant.polices[roleStudio] !== famille) ecarts.push(`polices.${roleStudio} : ${suivant.polices[roleStudio]} → ${famille}`);
    suivant.polices[roleStudio] = famille;
  }

  return { jetons: suivant, ecarts };
}
