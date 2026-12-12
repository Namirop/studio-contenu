// moteur/carrousels/telephone.mjs
// Le grand téléphone de la slide produit : châssis, bord noir, îlot, et une capture cadrée de l'app (la question
// et ses deux réponses). Il sort de derrière le socle du bas de la slide : on ne voit pas son pied, rien de
// la capture n'est coupé. Les cotes sont des fractions de la largeur de l'écran (--l).

/** Largeur CSS de l'app dans la capture, et taille de son corps de texte (`--t-corps`), en pixels. */
const LARGEUR_APP = 390;
const CORPS_APP = 16;

/**
 * Largeur de l'écran pour que le corps de texte de l'app ait la taille demandée sur la slide. C'est la règle de
 * lisibilité : un texte dans le téléphone n'est jamais plus petit que le corps des autres slides.
 */
export const largeurEcran = (tailleCorps) => (LARGEUR_APP * tailleCorps) / CORPS_APP;

const f = (part) => `calc(var(--l)*${part})`;

/** Marge vide au bas de la capture cadrée, en pixels de l'app (`AIR` du script de capture). */
const AIR_APP = 14;
/** La même, une fois agrandie : ce que le socle peut recouvrir sans toucher une réponse, moins un peu d'air. */
export const margeCapture = (tailleCorps) => ((AIR_APP - 5) * tailleCorps) / CORPS_APP;

/** @param corps taille du corps des autres slides ; @param ecran fond de l'app ; @param encre texte de la barre d'état */
export function cssTelephone({ corps, ecran, encre, police }) {
  return `
.tel{--l:${largeurEcran(corps)}px;position:relative;flex:1 1 auto;min-height:0;align-self:center;width:${f(1.066)};
  padding:${f(0.008)} ${f(0.008)} 0;border-radius:${f(0.125)} ${f(0.125)} 0 0;
  background:linear-gradient(100deg,#aab6c2 0%,#56657a 4%,#3a4859 50%,#56657a 96%,#b9c4cf 100%);}
/* Boutons latéraux : volume à gauche, marche à droite. */
.tel::before,.tel::after{content:"";position:absolute;width:${f(0.009)};background:#4a596c;border-radius:2px;}
.tel::before{left:${f(-0.007)};top:${f(0.24)};height:${f(0.13)};box-shadow:0 ${f(0.17)} 0 #4a596c;}
.tel::after{right:${f(-0.007)};top:${f(0.3)};height:${f(0.2)};}
.tel-bord{height:100%;padding:${f(0.025)} ${f(0.025)} 0;background:#05080d;border-radius:${f(0.117)} ${f(0.117)} 0 0;}
.tel-ecran{height:100%;overflow:hidden;border-radius:${f(0.092)} ${f(0.092)} 0 0;background:${ecran};}
/* La marge du bas se fond dans l'écran : l'ombre de la dernière réponse ne s'arrête pas net. */
.tel-ecran img{display:block;width:100%;mask-image:linear-gradient(#000 calc(100% - ${margeCapture(corps)}px),transparent);}
.tel-etat{position:relative;height:${f(0.079)};display:flex;align-items:center;justify-content:space-between;
  padding:${f(0.014)} ${f(0.07)} 0;font-family:'${police}',sans-serif;font-weight:700;font-size:${corps}px;line-height:1;color:${encre};}
.tel-etat b{position:absolute;left:50%;top:${f(0.015)};transform:translateX(-50%);width:26%;height:${f(0.058)};border-radius:999px;background:#05080d;}
.tel-etat svg{display:block;height:${f(0.03)};width:auto;}`;
}

const RESEAU_ET_BATTERIE =
  '<svg viewBox="0 0 62 20" fill="currentColor"><rect y="12" width="4" height="7" rx="1"/><rect x="6" y="8" width="4" height="11" rx="1"/>' +
  '<rect x="12" y="4" width="4" height="15" rx="1"/><rect x="18" width="4" height="19" rx="1"/>' +
  '<rect x="31" y="1.5" width="26" height="16" rx="5" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.6"/>' +
  '<rect x="33.5" y="4" width="21" height="11" rx="3"/><rect x="58.6" y="6.5" width="2" height="6" rx="1" opacity=".5"/></svg>';

/** Le téléphone, avec sa capture cadrée. `url` absente : l'écran reste vide. */
export function telephone(url) {
  return `<div class="tel"><div class="tel-bord"><div class="tel-ecran">
      <div class="tel-etat"><span>9:41</span><b></b>${RESEAU_ET_BATTERIE}</div>
      ${url ? `<img src="${url}">` : ""}
    </div></div></div>`;
}

/**
 * Pixels de la capture cachés par le socle, mesurés dans la page rendue (0 si tout se voit). À passer à
 * `page.evaluate`. La capture finit par une marge vide : jusqu'à `margeCapture`, aucune réponse n'est touchée.
 */
export function captureCachee() {
  const img = document.querySelector(".tel-ecran img");
  const socle = document.querySelector(".kn-socle");
  return img && socle ? Math.max(0, Math.round(img.getBoundingClientRect().bottom - socle.getBoundingClientRect().top)) : 0;
}
