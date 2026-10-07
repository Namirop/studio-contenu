// Page d'écoute du casting (casting/voix.html) : locale, sans dépendance. Structure reprise de
// voix-off-bd/tools/voices/html.mjs (carte par voix, extrait, aperçu gratuit, id copiable).

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const AGE = { young: "jeune", middle_aged: "adulte", old: "âgée" };
const ACCENT = { standard: "accent standard", parisian: "accent parisien" };
const nombre = (n) => n.toLocaleString("fr-FR");

const debitClasse = (mps, vise) => (Math.abs(mps - vise) <= 0.3 ? "ok" : mps < vise ? "lent" : "vif");

const carte = (c, config) => {
  const e = c.extrait;
  const tags = [
    "français",
    ACCENT[c.accent] ?? (c.accent ? `accent ${c.accent}` : null),
    AGE[c.age] ?? c.age,
    c.style,
    c.categorie === "professional" ? "studio (pro)" : null,
  ].filter(Boolean);
  return `
  <article class="carte">
    <header>
      <h3>${esc(c.nom)}</h3>
      <span class="registre">${esc(c.registre)}</span>
    </header>
    <p class="tags">${tags.map((t) => `<span>${esc(t)}</span>`).join("")}</p>
    <p class="desc">${esc(c.description.length > 180 ? c.description.slice(0, 177) + "…" : c.description) || "<em>Pas de description.</em>"}</p>
    ${
      e
        ? `<p class="label">Extrait de la pie <span class="mesure ${debitClasse(e.motsParSeconde, config.debitVise)}">${String(e.duree).replace(".", ",")} s · ${String(e.motsParSeconde).replace(".", ",")} mots/s</span></p>
    <audio controls preload="none" src="${esc(e.fichier)}"></audio>`
        : `<p class="label">Extrait de la pie</p><p class="manque">Pas encore généré.</p>`
    }
    <details>
      <summary>Aperçu de présentation (gratuit, texte de l'auteur)</summary>
      <audio controls preload="none" src="${esc(c.apercu)}"></audio>
    </details>
    <footer>
      <code>${esc(c.voiceId)}</code>
      <button type="button" data-copie="${esc(c.voiceId)}">Copier l'ID</button>
    </footer>
  </article>`;
};

export function pageCasting(donnees, config) {
  const f = donnees.candidats.filter((c) => c.genre === "female");
  const m = donnees.candidats.filter((c) => c.genre !== "female");
  const cout = donnees.cout;
  const reglages = Object.entries(config.reglages).map(([k, v]) => `${k} ${v}`).join(" · ");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Casting de la pie</title>
<style>
  :root {
    --fond: #f4f1ea; --carte: #fffdf8; --encre: #1c1a17; --doux: #6a645a; --trait: #ddd5c4;
    --or: #b8861f; --ok: #2f7a4b; --alerte: #a8552a;
  }
  @media (prefers-color-scheme: dark) {
    :root { --fond: #131211; --carte: #1d1b19; --encre: #ece6da; --doux: #9d968a; --trait: #36322d;
      --or: #e8b84a; --ok: #6cc08b; --alerte: #e09a6a; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--fond); color: var(--encre);
    font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1180px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: 30px; margin: 0 0 8px; letter-spacing: -.01em; }
  .intro { color: var(--doux); margin: 0 0 20px; max-width: 72ch; }
  blockquote { margin: 0 0 20px; padding: 12px 16px; border-left: 3px solid var(--or);
    background: var(--carte); max-width: 72ch; font-style: italic; }
  .bilan { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0 0 36px; font-size: 14px; color: var(--doux); }
  .bilan b { color: var(--encre); }
  h2 { font-size: 20px; margin: 0 0 14px; padding-bottom: 6px; border-bottom: 1px solid var(--trait); }
  h2 small { font-weight: 400; color: var(--doux); font-size: 14px; margin-left: 6px; }
  section { margin-bottom: 40px; }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
  .carte { background: var(--carte); border: 1px solid var(--trait); border-radius: 10px;
    padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .carte header { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  h3 { margin: 0; font-size: 16px; overflow-wrap: anywhere; }
  .registre { font-size: 12px; color: var(--or); white-space: nowrap; font-weight: 600; }
  .tags { margin: 0; display: flex; flex-wrap: wrap; gap: 4px; }
  .tags span { font-size: 12px; border: 1px solid var(--trait); border-radius: 99px; padding: 0 8px; color: var(--doux); }
  .desc { margin: 2px 0; font-size: 13px; color: var(--doux); }
  .label { margin: 6px 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: .05em;
    color: var(--doux); display: flex; justify-content: space-between; gap: 8px; }
  .mesure { text-transform: none; letter-spacing: 0; font-variant-numeric: tabular-nums; }
  .mesure.ok { color: var(--ok); } .mesure.lent, .mesure.vif { color: var(--alerte); }
  .manque { margin: 0; font-size: 13px; color: var(--alerte); }
  audio { width: 100%; height: 36px; }
  details { font-size: 13px; color: var(--doux); }
  summary { cursor: pointer; margin: 4px 0; }
  footer { display: flex; gap: 8px; align-items: center; margin-top: auto; padding-top: 8px; }
  code { font-size: 12px; background: var(--fond); padding: 2px 6px; border-radius: 6px;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  button { font: inherit; font-size: 13px; border: 1px solid var(--encre); background: transparent; color: var(--encre);
    border-radius: 6px; padding: 2px 10px; cursor: pointer; white-space: nowrap; }
  button:hover { background: var(--or); border-color: var(--or); color: #1c1a17; }
</style>
</head>
<body>
<main>
  <h1>Casting : la voix de la pie</h1>
  <p class="intro">Une détective maline, sûre d'elle, un peu complice, avec une touche de film noir,
  mais claire et dynamique pour TikTok (débit visé : environ ${String(config.debitVise).replace(".", ",")} mots/s).
  Même extrait pour chaque voix, modèle <b>${esc(config.modele)}</b> (${esc(reglages)}). Le débit mesuré est en vert à ±0,3 mot/s de la cible :
  la vitesse se règle ensuite avec le paramètre <code>speed</code>, donc une voix trop lente ou trop rapide n'est pas éliminée pour ça.</p>
  <blockquote>${esc(config.extrait)}</blockquote>
  ${
    cout
      ? `<p class="bilan"><span>Casting : <b>${nombre(cout.caracteresConsommes)} caractères</b></span>
  <span>Solde : <b>${nombre(cout.restants)} / ${nombre(cout.limite)}</b></span>
  <span>Remise à zéro : ${esc(new Date(cout.remise).toLocaleDateString("fr-FR"))}</span></p>`
      : ""
  }
  <section>
    <h2>Voix féminines <small>${f.length}</small></h2>
    <div class="grille">${f.map((c) => carte(c, config)).join("")}</div>
  </section>
  <section>
    <h2>Voix masculines, pour comparer <small>${m.length}</small></h2>
    <div class="grille">${m.map((c) => carte(c, config)).join("")}</div>
  </section>
</main>
<script>
  document.querySelectorAll("[data-copie]").forEach((b) => b.addEventListener("click", () =>
    navigator.clipboard.writeText(b.dataset.copie).then(() => {
      const t = b.textContent; b.textContent = "Copié"; setTimeout(() => (b.textContent = t), 1200);
    })));
  // Un seul lecteur à la fois
  document.addEventListener("play", (e) => document.querySelectorAll("audio")
    .forEach((a) => a !== e.target && a.pause()), true);
</script>
</body>
</html>
`;
}
