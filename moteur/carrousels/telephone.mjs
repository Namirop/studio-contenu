// moteur/carrousels/telephone.mjs
// Le téléphone de la slide produit : châssis, bord noir, îlot, barre d'état, et la capture entière de l'app.
// Toutes les cotes sont des fractions de la largeur de l'écran (--l), elle-même tirée de la place disponible :
// l'écran garde toujours la proportion exacte de la capture, sans vide ni rognage.

/** Proportions, en fraction de la largeur de l'écran. La capture est un viewport mobile de 390 × 844. */
const CAPTURE = 844 / 390;
const ETAT = 0.108; // barre d'état au-dessus de la capture
const BORD = 0.025; // bord noir autour de l'écran
const CHASSIS = 0.008; // liseré métallique
const LARGEUR = 1 + 2 * (BORD + CHASSIS);
const HAUTEUR = CAPTURE + ETAT + 2 * (BORD + CHASSIS);

const f = (part) => `calc(var(--l)*${part})`;

/** @param encre couleur du texte de la barre d'état sur un écran clair ; `clair`, sur un écran sombre. */
export function cssTelephone({ encre, clair, police }) {
  return `
/* La boîte prend la place libre ; le téléphone y entre en entier, par la hauteur ou par la largeur. */
.tel-boite{flex:1 1 auto;min-height:0;min-width:0;container-type:size;display:flex;}
.tel{--l:min(calc(100cqh/${HAUTEUR.toFixed(4)}),calc(100cqw/${LARGEUR.toFixed(4)}));position:relative;flex:0 0 auto;align-self:flex-start;
  padding:${f(CHASSIS)};border-radius:${f(0.173)};
  background:linear-gradient(100deg,#aab6c2 0%,#56657a 6%,#3a4859 50%,#56657a 94%,#b9c4cf 100%);
  box-shadow:0 2px 4px rgba(4,12,26,0.25),0 ${f(0.09)} ${f(0.15)} ${f(-0.05)} rgba(4,12,26,0.5);}
/* Boutons latéraux : volume à gauche, marche à droite. */
.tel::before,.tel::after{content:"";position:absolute;width:${f(0.011)};background:#4a596c;border-radius:2px;}
.tel::before{left:${f(-0.009)};top:21%;height:7.5%;box-shadow:0 ${f(0.2)} 0 #4a596c;}
.tel::after{right:${f(-0.009)};top:25%;height:11%;}
.tel-bord{padding:${f(BORD)};background:#05080d;border-radius:${f(0.165)};}
.tel-ecran{width:var(--l);border-radius:${f(0.14)};overflow:hidden;}
.tel-ecran img{display:block;width:100%;aspect-ratio:390/844;}
.tel-etat{position:relative;z-index:0;height:${f(ETAT)};display:flex;align-items:center;justify-content:space-between;
  padding:${f(0.012)} ${f(0.075)} 0;font-family:'${police}',sans-serif;font-weight:700;font-size:${f(0.039)};color:${encre};}
.tel-etat.sombre{color:${clair};}
/* La barre d'état prolonge le haut de l'écran : la première rangée de pixels de la capture, étirée. */
.tel-etat i{position:absolute;inset:0;z-index:-1;background-position:top;background-repeat:no-repeat;background-size:100% 400000px;}
.tel-etat b{position:absolute;left:50%;top:26%;transform:translateX(-50%);width:25%;height:58%;border-radius:999px;background:#05080d;}
.tel-etat svg{display:block;height:${f(0.03)};width:auto;}`;
}

const RESEAU_ET_BATTERIE =
  '<svg viewBox="0 0 62 20" fill="currentColor"><rect y="12" width="4" height="7" rx="1"/><rect x="6" y="8" width="4" height="11" rx="1"/>' +
  '<rect x="12" y="4" width="4" height="15" rx="1"/><rect x="18" width="4" height="19" rx="1"/>' +
  '<rect x="31" y="1.5" width="26" height="16" rx="5" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.6"/>' +
  '<rect x="33.5" y="4" width="21" height="11" rx="3"/><rect x="58.6" y="6.5" width="2" height="6" rx="1" opacity=".5"/></svg>';

/** Un téléphone dans sa boîte. `url` : la capture ; absente, l'écran reste vide. */
export function telephone(url) {
  return `<div class="tel-boite"><div class="tel"><div class="tel-bord"><div class="tel-ecran">
      <div class="tel-etat"><i${url ? ` style="background-image:url('${url}')"` : ""}></i><span>9:41</span><b></b>${RESEAU_ET_BATTERIE}</div>
      ${url ? `<img src="${url}">` : ""}
    </div></div></div></div>`;
}

/** Au rendu : texte clair dans la barre d'état quand le haut de la capture est sombre. */
export const SCRIPT_TELEPHONE = `<script>
    for (const ecran of document.querySelectorAll(".tel-ecran")) {
      const img = ecran.querySelector("img");
      if (!img) continue;
      img.decode().then(() => {
        const toile = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
        const ctx = toile.getContext("2d");
        ctx.drawImage(img, 0, 0, img.naturalWidth, 4, 0, 0, 1, 1);
        const [r, v, b] = ctx.getImageData(0, 0, 1, 1).data;
        ecran.querySelector(".tel-etat").classList.toggle("sombre", 0.299 * r + 0.587 * v + 0.114 * b < 128);
      });
    }
  </script>`;
