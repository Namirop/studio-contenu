// Dump compact pour lecture humaine : node resume.mjs <compte> [gagnants]
import { lireJson, join, ICI, existsSync } from "./commun.mjs";
const [compte, filtre] = process.argv.slice(2);
const stats = lireJson(join(ICI, "stats.json"));
const ps = stats.posts.filter((p) => p.compte === compte && (filtre !== "gagnants" || p.gagnant)).sort((a, b) => b.vues - a.vues);
for (const p of ps) {
  const v = lireJson(join(ICI, "vision", "lecture", `${p.id}.json`), null);
  console.log(`\n### ${p.id} ${p.carrousel ? "C" + p.nSlides : "V"} vues ${p.vues} x${p.ratioMed?.toFixed(1)} c${p.comms} cpv ${(p.cpv * 100).toFixed(3)}% spv ${(p.spv * 100).toFixed(2)}% ppv ${(p.ppv * 100).toFixed(2)}% ${p.gagnant ? "G[" + p.raisons.join(",") + "]" : ""} ${p.date.slice(0, 10)}`);
  console.log(`légende: ${p.legende.replace(/\s+/g, " ").slice(0, 160)}`);
  if (!v) continue;
  console.log(`format: ${v.format} | ${v.format_detail.slice(0, 200)}`);
  console.log(`visuel: ${v.style_visuel.slice(0, 150)} | CTA fin: ${v.derniere_slide_cta ? v.cta_detail.slice(0, 120) : "non"} | app: ${v.app_mentionnee}`);
  for (const s of v.slides) console.log(`  ${s.n} [${s.role}] ${s.texte.slice(0, 260)}`);
}
