import React, { createContext, useContext } from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { couleurs, courbe, FPS, polices } from "../da";
import { estMotOutil, grouper } from "../lib/groupes";
import { largeurTexte } from "../lib/mesure";
import type { Mot } from "../timeline";

/**
 * Sous-titres par groupes de sens (lib/groupes.ts) calés sur la voix. Trois styles candidats :
 *  - "v1" : casse mixte, Satoshi 700 ; tout le groupe est posé, les mots pas encore dits en retrait ; mot-clé souligné
 *    en accent (réf. V1) ;
 *  - "v4" : casse mixte, Satoshi 700 nettement plus grand ; les mots apparaissent au fil de la voix ; mot-clé en accent (réf. V4/V5) ;
 *  - "v2" : capitales larges (Unbounded) ; petite ligne d'amorce blanche + mot fort en grand, en accent (réf. V2) ;
 *  - "ligne" (retenu) : le principe de v1 (groupe entier posé, mots à venir en retrait, ils blanchissent quand ils sont
 *    dits) avec la police de v2 (Unbounded en capitales), toujours sur UNE ligne (taille ajustée à la largeur, groupes
 *    courts) ; le mot-clé est surligné : un bloc accent clair se glisse derrière lui quand il est dit (200 ms), le mot
 *    passe en bleu nuit.
 * Ombre douce partout, pas de contour. `y` = centre vertical, fixe ou fonction du temps de la composition.
 * `decalage` = temps monté du début de la composition.
 */
export type StyleSousTitre = "v1" | "v4" | "v2" | "ligne";

/** Style par défaut de toute une vidéo (sinon C, « v2 ») ; une prop `style` explicite reste prioritaire. */
export const StyleSousTitres = createContext<StyleSousTitre>("v2");

export const SousTitre: React.FC<{
  mots: Mot[];
  y: number | ((s: number) => number);
  decalage?: number;
  motCle?: string;
  style?: StyleSousTitre;
  /** Style « ligne » : largeur utile (px), taille la plus grande, longueur des groupes. */
  largeur?: number;
  tailleMax?: number;
  maxMots?: number;
  maxCar?: number;
}> = ({ mots, y, decalage = 0, motCle, style: styleProp, largeur = 900, tailleMax = 74, maxMots = 4, maxCar = 20 }) => {
  const styleVideo = useContext(StyleSousTitres);
  const style = styleProp ?? styleVideo;
  const s = useCurrentFrame() / FPS + decalage;
  const groupes = style === "ligne" ? decouper(mots, { maxMots, maxCar }) : decouper(mots);
  const i = groupes.reduce((acc, g, j) => (s >= g[0].debut - 0.05 ? j : acc), -1);
  if (i < 0) return null;
  const g = groupes[i];
  if (i === groupes.length - 1 && s > g[g.length - 1].fin + 0.4) return null;
  const top = typeof y === "function" ? y(s - decalage) : y;
  const cle = (m: Mot) => !!motCle && nu(m.mot) === nu(motCle);
  const dit = (m: Mot) => s >= m.debut - 0.03;

  const boite: React.CSSProperties = { position: "absolute", left: 70, right: 70, top, transform: "translateY(-50%)", textAlign: "center" };
  const ombre = "0 3px 16px rgba(0,0,0,0.5), 0 1px 3px rgba(0,0,0,0.45)";

  if (style === "v1") {
    return (
      <div style={boite}>
        <span style={{ fontFamily: polices.texte, fontWeight: 700, fontSize: 76, letterSpacing: "-0.025em", lineHeight: 1.2, color: couleurs.encre, textShadow: ombre }}>
          {g.map((m, j) => (
            <React.Fragment key={j}>
              {j > 0 && " "}
              <span
                style={{
                  opacity: dit(m) ? 1 : 0.38,
                  ...(cle(m) ? { textDecoration: `underline ${couleurs.accentSurVideo}`, textDecorationThickness: 7, textUnderlineOffset: 12, textDecorationSkipInk: "none" } : {}),
                }}
              >
                {m.mot}
              </span>
            </React.Fragment>
          ))}
        </span>
      </div>
    );
  }

  if (style === "ligne") {
    const visibles = g.filter((m) => !/^[:;]$/.test(m.mot)).map((m) => ({ ...m, mot: m.mot.replace(/\s*:$/, "") }));
    const texte = visibles.map((m) => m.mot).join(" ").toUpperCase();
    const taille = Math.min(tailleMax, Math.floor((largeur / largeurTexte(texte, `800 100px ${polices.titre}`)) * 100));
    return (
      <div style={{ ...boite, whiteSpace: "nowrap" }}>
        <span style={{ fontFamily: polices.titre, fontWeight: 800, fontSize: taille, lineHeight: 1.2, textTransform: "uppercase", color: couleurs.encre }}>
          {visibles.map((m, j) => {
            const [, coeur, ponct] = /^(.*?)([.,!?;:]*)$/.exec(m.mot) ?? [m.mot, m.mot, ""];
            const surligne = cle(m) ? interpolate(s, [m.debut - 0.03, m.debut + 0.17], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe }) : 0;
            return (
              <React.Fragment key={j}>
                {j > 0 && " "}
                <span
                  style={{
                    position: "relative",
                    display: "inline-block",
                    opacity: dit(m) ? 1 : 0.4,
                    color: surligne > 0.5 ? couleurs.nuit : couleurs.encre,
                    textShadow: surligne > 0.5 ? "none" : ombre,
                  }}
                >
                  {surligne > 0 && (
                    <span
                      style={{
                        position: "absolute",
                        left: "-0.14em",
                        right: "-0.14em",
                        top: "0.04em",
                        bottom: "0.02em",
                        borderRadius: "0.16em",
                        background: couleurs.accentSurVideo,
                        transform: `scaleX(${surligne})`,
                        transformOrigin: "left center",
                        zIndex: -1,
                      }}
                    />
                  )}
                  <span style={{ position: "relative" }}>{coeur}</span>
                </span>
                {ponct && <span style={{ opacity: dit(m) ? 1 : 0.4, textShadow: ombre }}>{ponct}</span>}
              </React.Fragment>
            );
          })}
        </span>
      </div>
    );
  }

  if (style === "v4") {
    const visibles = g.filter(dit);
    return (
      <div style={boite}>
        <span style={{ fontFamily: polices.texte, fontWeight: 700, fontSize: 112, letterSpacing: "-0.02em", lineHeight: 1.08, color: couleurs.encre, textShadow: ombre }}>
          {visibles.map((m, j) => (
            <React.Fragment key={j}>
              {j > 0 && " "}
              <span style={cle(m) ? { color: couleurs.accentSurVideo } : undefined}>{m.mot}</span>
            </React.Fragment>
          ))}
        </span>
      </div>
    );
  }

  // v2 : le mot fort = le mot-clé s'il est dans le groupe, sinon le dernier mot plein du groupe
  const k = g.findIndex(cle) >= 0 ? g.findIndex(cle) : dernierMotPlein(g);
  const amorce = g.slice(0, k).map((m) => m.mot).join(" ");
  const suite = g.slice(k + 1).map((m) => m.mot).join(" ").replace(/^[\s:;,.!?]+$/, "");
  const fort = g[k].mot.replace(/[.,:;]$/, "");
  // Le mot fort tient toujours sur une ligne : Unbounded 900 en capitales ≈ 0,8 em par caractère, 940 px utiles
  const tailleFort = Math.min(98, Math.floor(940 / (fort.length * 0.8)));
  const petit: React.CSSProperties = { fontFamily: polices.titre, fontWeight: 800, fontSize: 46, letterSpacing: "0.01em", color: couleurs.encre, textShadow: ombre, textTransform: "uppercase", lineHeight: 1.25 };
  return (
    <div style={boite}>
      {amorce && <div style={petit}>{amorce}</div>}
      <div style={{ ...petit, fontWeight: 900, fontSize: tailleFort, whiteSpace: "nowrap", color: couleurs.accentSurVideo, lineHeight: 1.1, opacity: dit(g[k]) ? 1 : 0 }}>{fort}</div>
      {suite && <div style={petit}>{suite}</div>}
    </div>
  );
};

const nu = (m: string) => m.toLowerCase().replace(/[.,!?;:«»]/g, "");

function dernierMotPlein(g: Mot[]): number {
  for (let k = g.length - 1; k >= 0; k -= 1) if (!estMotOutil(g[k].mot) && !/^t'as$/.test(nu(g[k].mot))) return k;
  return g.length - 1;
}

/** Groupes de sens sur les mots datés. */
export function decouper(mots: Mot[], options?: Parameters<typeof grouper>[1]): Mot[][] {
  const r: Mot[][] = [];
  let k = 0;
  for (const g of grouper(mots.map((m) => m.mot), options)) {
    r.push(mots.slice(k, k + g.length));
    k += g.length;
  }
  return r;
}
