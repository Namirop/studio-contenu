import { continueRender, delayRender, staticFile } from "remotion";

const FICHIERS: { famille: string; fichier: string; graisse: string }[] = [
  { famille: "Satoshi", fichier: "polices/Satoshi-500.woff2", graisse: "500" },
  { famille: "Satoshi", fichier: "polices/Satoshi-700.woff2", graisse: "700" },
  { famille: "Satoshi", fichier: "polices/Satoshi-900.woff2", graisse: "900" },
  { famille: "Bricolage Grotesque", fichier: "polices/BricolageGrotesque.ttf", graisse: "200 800" },
  { famille: "Geist Mono", fichier: "polices/GeistMono.ttf", graisse: "100 900" },
  { famille: "Unbounded", fichier: "polices/Unbounded.ttf", graisse: "200 900" },
];

let charge = false;

/** Charge les polices locales une fois, en bloquant le rendu jusqu'à ce qu'elles soient prêtes. */
export function chargerPolices(): void {
  if (charge || typeof document === "undefined") return;
  charge = true;
  const attente = delayRender("polices");
  Promise.all(
    FICHIERS.map(async ({ famille, fichier, graisse }) => {
      const f = new FontFace(famille, `url(${staticFile(fichier)})`, { weight: graisse });
      await f.load();
      document.fonts.add(f);
    }),
  ).then(() => continueRender(attente), (e) => { console.error(e); continueRender(attente); });
}
