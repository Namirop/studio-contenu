// carrousels/construites.mjs
// Images construites : quand aucune photo de banque ne montre bien le sujet (une conversation avec une IA, des vidéos
// enregistrées, des onglets ouverts), on dessine le « moment » en HTML, dans la DA, au lieu de chercher une photo.
// Pas de logo ni d'interface de marque recopiée : un écran générique. Ce n'est pas une image générée par IA.
// Décrites dans slides.json, `image.construite` :
//   { type: "conversation", messages: [{ de: "toi" | "ia", texte }] }
//   { type: "liste", titre, compte?, elements: [texte, …], vignettes? }  (enregistrés, captures, liste de mots…)
//   { type: "onglets", nombre, titres: [texte, …] }                   (onglets ouverts « pour plus tard »)

const ech = (s) => String(s ?? "").replace(/'/g, "’").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** CSS des images construites, avec les jetons de la DA b. */
export function cssConstruite(B) {
  const C = B.couleurs;
  const t = B.typo.ecran;
  return `
.construite{display:flex;flex-direction:column;background:${C.ecran_fond};border:2px solid ${C.encre};overflow:hidden;
  font-family:'${B.polices.ecran.famille}',system-ui,sans-serif;font-size:${t.taille}px;line-height:${t.interligne};color:${C.encre};text-align:left;}
.construite .barre{flex:0 0 auto;padding:18px 26px;background:${C.ecran};border-bottom:2px solid ${C.encre};font-weight:500;
  display:flex;justify-content:space-between;align-items:baseline;}
.construite .barre span{color:${C.gris};}
.construite .fil{flex:1 1 auto;display:flex;flex-direction:column;justify-content:center;gap:22px;padding:30px;}
/* En couverture, l'image construite se lit de loin : texte plus grand. */
.cv .construite,.af .construite{font-size:${Math.round(t.taille * 1.45)}px;}
.construite .bulle{max-width:82%;padding:16px 22px;border-radius:22px;}
.construite .bulle.toi{align-self:flex-end;background:${C.encre};color:${C.ecran};border-bottom-right-radius:6px;}
.construite .bulle.ia{align-self:flex-start;background:${C.ecran};border:2px solid ${C.encre};border-bottom-left-radius:6px;}
.construite .ligne{display:flex;align-items:center;gap:20px;padding:16px 26px;background:${C.ecran};border-bottom:1px solid ${C.bulle};}
.construite .vignette{flex:0 0 auto;width:92px;height:92px;background:${C.bulle};border:1px solid ${C.encre};}
.construite .onglets{display:flex;gap:6px;padding:14px 14px 0;background:${C.bulle};border-bottom:2px solid ${C.encre};overflow:hidden;}
.construite .onglet{flex:0 0 auto;max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:10px 16px;
  background:${C.ecran_fond};border:1px solid ${C.encre};border-bottom:0;border-radius:12px 12px 0 0;font-size:${Math.round(t.taille * 0.8)}px;}
.construite .onglet.actif{background:${C.ecran};}
.construite .page{flex:1 1 auto;display:flex;align-items:center;justify-content:center;background:${C.ecran};
  font-size:${Math.round(t.taille * 2.4)}px;font-weight:500;}
`;
}

/** HTML d'une image construite (le cadre prend la taille de la place de l'image). */
export function htmlConstruite(c) {
  if (c.type === "conversation") {
    const bulles = c.messages.map((m) => `<div class="bulle ${m.de === "ia" ? "ia" : "toi"}">${ech(m.texte)}</div>`).join("");
    return `<div class="construite"><div class="fil">${bulles}</div></div>`;
  }
  if (c.type === "liste") {
    // `vignettes: false` : une liste de mots, sans miniature devant chaque ligne.
    const vignette = c.vignettes === false ? "" : '<div class="vignette"></div>';
    const lignes = c.elements.map((e) => `<div class="ligne">${vignette}<div>${ech(e)}</div></div>`).join("");
    return `<div class="construite"><div class="barre">${ech(c.titre)}${c.compte != null ? `<span>${ech(c.compte)}</span>` : ""}</div>${lignes}</div>`;
  }
  if (c.type === "onglets") {
    const titres = c.titres.map((t, i) => `<div class="onglet${i === 0 ? " actif" : ""}">${ech(t)}</div>`).join("");
    return `<div class="construite"><div class="onglets">${titres}</div><div class="page">${ech(c.nombre)}</div></div>`;
  }
  throw new Error(`image construite : type inconnu « ${c.type} »`);
}
