// Choix des posts dont on collecte les commentaires (gagnants, pertinents, moyens, faibles) → selection-commentaires.json
import { lireJson, ecrireJson, join, ICI } from "./commun.mjs";
const S = {
  mentalapp: "919047 901832 389889 027474 658951 896904 623186 088328 799048 474568",
  slowinternetclub: "752799 762526 425375 679326 635022 364895 925407 705502 716447 750110 494942 427359 484959 156894 861471",
  amayareading: "564576 604064 607382 092705 346774 398275 252758 090401 513686",
  "dorian.frog": "012628 852821 118485 398548 016660 447956 121492 205076",
  uselockedinapp: "438369 461664 947104 987617 767649 370913 905185 112224",
  "veydra.cs": "038806 181910 157654 907222 622870 454550 236310 523222 691414",
  "bdnf.milly": "931358 019486 919390 953823 053471 930718 930398 155870 330782 508958",
  polytay: "573407 230366 015583 595487 890719 445599 987359 474910 113823",
};
const stats = lireJson(join(ICI, "stats.json"));
const choix = [];
for (const [c, l] of Object.entries(S)) for (const suf of l.split(" ")) {
  const p = stats.posts.find((x) => x.compte === c && x.id.endsWith(suf));
  if (!p) { console.error("introuvable", c, suf); continue; }
  const cat = p.gagnant ? "gagnant" : p.ratioMed >= 0.7 ? "moyen" : "faible";
  choix.push({ compte: c, id: p.id, url: p.url, comms: p.comms, categorie: cat });
}
const est = choix.reduce((s, p) => s + Math.min(30, p.comms) * 0.0005, 0);
ecrireJson(join(ICI, "selection-commentaires.json"), choix);
console.log(choix.length, "posts", choix.filter((p) => p.categorie === "gagnant").length, "gagnants", "estimation", est.toFixed(3), "$");
