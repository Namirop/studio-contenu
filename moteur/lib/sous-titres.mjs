// moteur/lib/sous-titres.mjs
// Sous-titres automatiques de TikTok : la parole d'une vidéo, gratuite, dans la langue parlée. Leur lien
// (`sousTitres`, lib/sources/tiktok.mjs) expire au bout d'environ deux jours : on les lit dès la collecte.

const enSecondes = (t) => t.split(":").reduce((s, x) => s * 60 + Number(x.replace(",", ".")), 0);

/** Segments { start, end, text } d'un fichier WebVTT. Pur. */
export function lireVtt(texte) {
  const out = [];
  for (const bloc of texte.replace(/\r/g, "").split(/\n{2,}/)) {
    const lignes = bloc.split("\n").filter((l) => l.trim());
    const i = lignes.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [debut, fin] = lignes[i].split("-->").map((x) => x.trim().split(/\s+/)[0]);
    const dit = lignes.slice(i + 1).join(" ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (dit) out.push({ start: enSecondes(debut), end: enSecondes(fin), text: dit });
  }
  return out;
}

/** Transcription d'un contenu par ses sous-titres automatiques ; null s'il n'en a pas ou si le lien a expiré. */
export async function lireSousTitres(contenu, lire = fetch) {
  if (!contenu.sousTitres) return null;
  try {
    const r = await lire(contenu.sousTitres);
    if (!r.ok) return null;
    const segments = lireVtt(await r.text());
    return segments.length ? segments : null;
  } catch { return null; }
}

/** Pose `transcription` sur chaque contenu qui n'en a pas encore (null s'il n'y en a pas), huit lectures à la fois. */
export async function lireParoles(contenus, lire = lireSousTitres) {
  const file = contenus.filter((c) => c.transcription === undefined);
  await Promise.all(Array.from({ length: 8 }, async () => { while (file.length) { const c = file.pop(); c.transcription = await lire(c); } }));
  return contenus;
}
