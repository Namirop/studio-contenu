// carrousels/construites.mjs
// Images construites : quand aucune photo de banque ne montre bien le sujet (une conversation avec une IA, des vidéos
// enregistrées, des captures d'écran), ou quand le geste de la slide est invisible en photo (cacher une colonne de
// mots pour se tester), on dessine le « moment » en HTML, dans la DA, au lieu de chercher une photo.
// Pas de logo ni d'interface de marque recopiée : un écran ou un papier générique. Ce n'est pas une image générée.
// Une image construite est toujours finie : elle remplit son cadre, sans bas vide ni carré gris.
// Décrites dans slides.json, `image.construite` :
//   { type: "conversation", messages: [{ de: "toi" | "ia" | "autre", nom?, texte }] }   (IA, messages entre amis)
//   { type: "liste", titre, compte?, elements: [texte, …], vignettes? }  (enregistrés, captures, liste de mots…)
//   { type: "onglets", nombre, titres: [texte, …] }                   (onglets ouverts « pour plus tard »)
//   { type: "vocabulaire", requete, photo?, mot?, masque, indice? }    (carte : photo de l'objet, mot étranger caché)
//   { type: "notes", titre?, lignes: [texte, …], barrees?: [i], surlignees?: [i] }  (page de carnet)
//   { type: "agenda", titre?, jours: [{ jour, entree? }] }             (semaine, séances espacées)
//   { type: "libre", html }                                           (petit HTML écrit par le modèle, jetons de la DA)
// `photo` (vocabulaire) est un chemin local, posé par le choix d'images à partir de `requete`.

import { existsSync, readFileSync } from "node:fs";

export const TYPES_CONSTRUITES = ["conversation", "liste", "onglets", "vocabulaire", "notes", "agenda", "libre"];

let langue = "fr";
/** Échappe un texte ; en français, espace insécable avant : ; ? ! » et après «. */
const ech = (s) => {
  let t = String(s ?? "").replace(/'/g, "’");
  if (langue === "fr") t = t.replace(/ ([:;?!»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
};

/** CSS des images construites, avec les jetons de la DA b. */
export function cssConstruite(B) {
  const C = B.couleurs;
  const t = B.typo.ecran;
  return `
.construite{display:flex;flex-direction:column;background:${C.ecran};border:2px solid ${C.encre};overflow:hidden;
  font-family:'${B.polices.ecran.famille}',system-ui,sans-serif;font-size:${t.taille}px;line-height:${t.interligne};color:${C.encre};text-align:left;
  --papier:${C.papier};--encre:${C.encre};--gris:${C.gris};--ecran:${C.ecran};--ecran-fond:${C.ecran_fond};--bulle:${C.bulle};
  --serif:'${B.polices.serif.famille}',Georgia,serif;--ecran-police:'${B.polices.ecran.famille}',system-ui,sans-serif;}
.construite .barre{flex:0 0 auto;padding:18px 26px;background:${C.ecran};border-bottom:2px solid ${C.encre};font-weight:500;
  display:flex;justify-content:space-between;align-items:baseline;}
.construite .barre span{color:${C.gris};}
.construite .fil{flex:1 1 auto;display:flex;flex-direction:column;justify-content:center;gap:22px;padding:30px;background:${C.ecran_fond};}
/* En couverture, l'image construite se lit de loin : texte plus grand. */
.cv .construite,.af .construite{font-size:${Math.round(t.taille * 1.45)}px;}
.construite .bulle{max-width:82%;padding:16px 22px;border-radius:22px;}
.construite .bulle.toi{align-self:flex-end;background:${C.encre};color:${C.ecran};border-bottom-right-radius:6px;}
.construite .bulle.ia,.construite .bulle.autre{align-self:flex-start;background:${C.ecran};border:2px solid ${C.encre};border-bottom-left-radius:6px;}
.construite .bulle .nom{display:block;font-size:0.8em;color:${C.gris};margin-bottom:4px;}
/* Liste : les lignes se partagent toute la hauteur, aucun bas vide. */
.construite .ligne{flex:1 1 0;min-height:0;display:flex;align-items:center;gap:20px;padding:10px 26px;background:${C.ecran};border-bottom:1px solid ${C.bulle};}
.construite .ligne:last-child{border-bottom:0;}
.construite .vignette{flex:0 0 auto;width:92px;height:92px;max-height:80%;aspect-ratio:1;background:${C.bulle};border:1px solid ${C.encre};}
.construite .cache{display:inline-block;height:1.05em;vertical-align:-0.15em;background:${C.encre};}
.construite .onglets{display:flex;gap:6px;padding:14px 14px 0;background:${C.bulle};border-bottom:2px solid ${C.encre};overflow:hidden;}
.construite .onglet{flex:0 0 auto;max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:10px 16px;
  background:${C.ecran_fond};border:1px solid ${C.encre};border-bottom:0;border-radius:12px 12px 0 0;font-size:${Math.round(t.taille * 0.8)}px;}
.construite .onglet.actif{background:${C.ecran};}
.construite .page{flex:1 1 auto;display:flex;align-items:center;justify-content:center;background:${C.ecran};
  font-size:${Math.round(t.taille * 2.4)}px;font-weight:500;}
/* Carte de vocabulaire : la photo de l'objet, le mot étranger caché dessous. */
.construite.carte{background:${C.ecran};}
.construite .carte-photo{flex:1 1 auto;min-height:0;background:${C.bulle} center/cover no-repeat;filter:grayscale(1) contrast(1.15);border-bottom:2px solid ${C.encre};}
.construite .carte-bas{flex:0 0 auto;padding:26px 30px;display:flex;flex-direction:column;align-items:center;gap:12px;}
.construite .carte-bas .cache{height:${Math.round(t.taille * 1.5)}px;}
.construite .carte-bas .indice{color:${C.gris};}
.construite .carte-bas .mot{font-size:1.2em;font-weight:500;}
/* Page de carnet : une ligne d'écriture par ligne du papier, qui se partagent toute la hauteur. */
.construite.notes{background:${C.ecran};padding:18px 34px 18px 56px;border-left:2px solid ${C.encre};
  font-family:'${B.polices.serif.famille}',Georgia,serif;font-style:italic;font-size:${Math.round(t.taille * 1.15)}px;line-height:1.25;}
.construite.notes > div{flex:1 1 0;min-height:0;display:flex;align-items:flex-end;padding-bottom:8px;border-bottom:2px solid ${C.bulle};}
.construite.notes .titre-notes{font-style:normal;font-weight:600;}
.construite.notes .barree{text-decoration:line-through;color:${C.gris};}
.construite.notes .surlignee span{background:${C.bulle};}
/* Agenda de la semaine : une ligne par jour, les séances écrites dans la case. */
.construite .jour{flex:1 1 0;min-height:0;display:flex;align-items:center;border-bottom:1px solid ${C.bulle};background:${C.ecran};}
.construite .jour:last-child{border-bottom:0;}
.construite .jour b{flex:0 0 120px;padding:0 22px;font-weight:500;color:${C.gris};}
.construite .jour span{flex:1 1 auto;padding:6px 18px;}
.construite .jour span.plein{margin-right:22px;background:${C.encre};color:${C.ecran};border-radius:10px;}
/* Libre : le HTML du modèle remplit le cadre. */
.construite.libre{position:relative;}
.construite.libre > *{flex:1 1 auto;}
`;
}

/**
 * À passer à `page.evaluate` après le rendu : une image construite dont le texte déborde de son cadre voit sa taille
 * de texte réduite jusqu'à tenir (16 px au plus petit). Rend le nombre d'images encore trop pleines.
 */
export function ajusterConstruites() {
  let trop = 0;
  for (const el of document.querySelectorAll(".construite")) {
    let taille = parseFloat(getComputedStyle(el).fontSize);
    const deborde = () => el.scrollHeight > el.clientHeight + 1 || [...el.querySelectorAll(".fil,.ligne,.jour")].some((x) => x.scrollHeight > x.clientHeight + 1);
    while (deborde() && taille > 16) { taille -= 1; el.style.fontSize = `${taille}px`; }
    if (deborde()) trop++;
  }
  return trop;
}

/** Image locale en data URL (photo d'une carte de vocabulaire). */
function dataUrl(chemin) {
  if (!chemin || !existsSync(chemin)) return null;
  const ext = /\.png$/i.test(chemin) ? "png" : "jpeg";
  return `data:image/${ext};base64,${readFileSync(chemin).toString("base64")}`;
}

/** Retire d'un HTML libre ce qui pourrait sortir du cadre ou de la page : scripts, gestionnaires, ressources distantes. */
export function nettoyerHtml(html) {
  return String(html ?? "")
    .replace(/<\s*(script|iframe|object|embed|link|meta|style)[\s\S]*?(<\/\s*\1\s*>|\/?>)/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(src|href)\s*=\s*("|')\s*(https?:|javascript:)[^"']*\2/gi, "")
    .replace(/url\(\s*['"]?\s*(https?:|javascript:)[^)]*\)/gi, "none")
    .replace(/position\s*:\s*fixed/gi, "position:absolute");
}

/** Un mot caché : une barre noire de la longueur du mot. */
const cache = (mot) => `<span class="cache" style="width:${Math.max(3, String(mot ?? "").length) * 0.62}em"></span>`;
/** « ███ » dans un élément de liste devient une barre (listes de mots à colonne cachée). */
const avecCaches = (t) => ech(t).replace(/█+/g, (m) => cache("x".repeat(m.length)));

/** HTML d'une image construite (le cadre prend la taille de la place de l'image). */
export function htmlConstruite(c, lang = "fr") {
  langue = lang;
  if (c.type === "conversation" || c.type === "messages") {
    const bulles = c.messages.map((m) => {
      const qui = m.de === "ia" ? "ia" : m.de === "autre" ? "autre" : "toi";
      return `<div class="bulle ${qui}">${m.nom ? `<span class="nom">${ech(m.nom)}</span>` : ""}${ech(m.texte)}</div>`;
    }).join("");
    return `<div class="construite"><div class="fil">${bulles}</div></div>`;
  }
  if (c.type === "liste") {
    // `vignettes: false` : une liste de mots, sans miniature devant chaque ligne.
    const vignette = c.vignettes === false ? "" : '<div class="vignette"></div>';
    const lignes = c.elements.map((e) => `<div class="ligne">${vignette}<div>${avecCaches(e)}</div></div>`).join("");
    return `<div class="construite"><div class="barre">${ech(c.titre)}${c.compte != null ? `<span>${ech(c.compte)}</span>` : ""}</div>${lignes}</div>`;
  }
  if (c.type === "onglets") {
    const titres = c.titres.map((t, i) => `<div class="onglet${i === 0 ? " actif" : ""}">${ech(t)}</div>`).join("");
    return `<div class="construite"><div class="onglets">${titres}</div><div class="page">${ech(c.nombre)}</div></div>`;
  }
  if (c.type === "vocabulaire") {
    const url = dataUrl(c.photo);
    return `<div class="construite carte"><div class="carte-photo"${url ? ` style="background-image:url(${url})"` : ""}></div>
      <div class="carte-bas">${c.mot ? `<span class="mot">${ech(c.mot)}</span>` : ""}${cache(c.masque)}${c.indice ? `<span class="indice">${ech(c.indice)}</span>` : ""}</div></div>`;
  }
  if (c.type === "notes") {
    const barrees = new Set(c.barrees ?? []);
    const surlignees = new Set(c.surlignees ?? []);
    const lignes = c.lignes.map((l, i) => `<div class="${[barrees.has(i) ? "barree" : "", surlignees.has(i) ? "surlignee" : ""].join(" ").trim()}"><span>${ech(l)}</span></div>`).join("");
    return `<div class="construite notes">${c.titre ? `<div class="titre-notes"><span>${ech(c.titre)}</span></div>` : ""}${lignes}</div>`;
  }
  if (c.type === "agenda") {
    const jours = c.jours.map((j) => `<div class="jour"><b>${ech(j.jour)}</b><span class="${j.entree ? "plein" : ""}">${ech(j.entree ?? "")}</span></div>`).join("");
    return `<div class="construite">${c.titre ? `<div class="barre">${ech(c.titre)}</div>` : ""}${jours}</div>`;
  }
  if (c.type === "libre") {
    return `<div class="construite libre">${nettoyerHtml(c.html)}</div>`;
  }
  throw new Error(`image construite : type inconnu « ${c.type} »`);
}
