// Lecture des scènes d'un script.md au format « tableau » (vidéo 2 et suivantes) : blocs communs P / N /
// suffixe, tableau | # | Type | Phrase | Scène |, et texte de la voix. Fonctions pures (scenes.test.mjs).

const section = (md, titre) => {
  const parts = md.split(/^## /m);
  const s = parts.find((p) => p.toLowerCase().startsWith(titre.toLowerCase()));
  return s ? s.slice(s.indexOf("\n") + 1) : null;
};

/** Blocs communs : premier bloc de code qui suit chaque libellé en gras (« P = », « N = », « Suffixe »). */
export function lireBlocs(md) {
  const s = section(md, "Blocs communs");
  if (!s) throw new Error("script.md : section « ## Blocs communs » introuvable");
  const bloc = (libelle) => {
    const i = s.search(libelle);
    if (i < 0) throw new Error(`script.md : bloc « ${libelle.source} » introuvable`);
    const m = s.slice(i).match(/```[a-z]*\r?\n([\s\S]*?)\r?\n```/);
    if (!m) throw new Error(`script.md : bloc de code manquant après « ${libelle.source} »`);
    return m[1].trim();
  };
  const facultatif = (libelle) => (s.search(libelle) < 0 ? null : bloc(libelle));
  const blocs = { P: bloc(/\*\*P = /), N: bloc(/\*\*N = /), suffixe: bloc(/\*\*Suffixe/) };
  // Blocs v2 (atelier pie, 06/10/2026), facultatifs : fonds [DÉCOR] / [FOND UNI] et cadrage séparé du suffixe
  Object.assign(blocs, { decor: facultatif(/\*\*Décor\*\*/), decorJour: facultatif(/\*\*Décor jour\*\*/),fondUni: facultatif(/\*\*Fond uni\*\*/), cadrage: facultatif(/\*\*Cadrage\*\* /), cadrageSerre: facultatif(/\*\*Cadrage serré\*\*/) });
  for (const k of ["P", "N"]) if (!blocs[k].includes("{SCENE}")) throw new Error(`script.md : le bloc ${k} ne contient pas {SCENE}`);
  return blocs;
}

/** Balises en tête de scène : « waist-up » (cadrage serré) et mode de fond « [DÉCOR] » / « [FOND UNI] ». Pur. */
export function analyserScene(scene) {
  let texte = scene.trim();
  let fond = null;
  let serre = false;
  for (;;) {
    const w = texte.match(/^waist-up\b[\s,:;.-]*/i);
    const f = texte.match(/^\[(DÉCOR JOUR|DECOR JOUR|DÉCOR|DECOR|FOND UNI)\]\s*/i);
    if (w) (serre = true), (texte = texte.slice(w[0].length));
    else if (f) (fond = /UNI/i.test(f[1]) ? "fond-uni" : /JOUR/i.test(f[1]) ? "decor-jour" : "decor"), (texte = texte.slice(f[0].length));
    else break;
  }
  return { fond, serre, texte: texte.charAt(0).toUpperCase() + texte.slice(1) };
}

/** Tableau des scènes : | 01 | P | Phrase | Scène |, dans l'ordre, numéros contigus. */
export function lireScenes(md) {
  const scenes = [];
  for (const ligne of md.split(/\r?\n/)) {
    const m = ligne.match(/^\|\s*(\d+)\s*\|\s*([PN])\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*$/);
    if (m) scenes.push({ numero: Number(m[1]), type: m[2], phrase: m[3], scene: m[4] });
  }
  if (!scenes.length) throw new Error("script.md : aucune ligne de scène | # | P/N | Phrase | Scène |");
  scenes.forEach((s, i) => {
    if (s.numero !== i + 1) throw new Error(`script.md : scène ${s.numero} à la place ${i + 1}`);
  });
  // Section facultative « ## Cadrages particuliers » : | 25 | Framing: … | remplace la phrase Framing du suffixe
  const cadrages = section(md, "Cadrages particuliers");
  for (const l of (cadrages ?? "").split(/\r?\n/)) {
    const m = l.match(/^\|\s*(\d+)\s*\|\s*(Framing:.+?)\s*\|\s*$/);
    if (!m) continue;
    const sc = scenes.find((x) => x.numero === Number(m[1]));
    if (!sc) throw new Error(`script.md : cadrage pour une scène inconnue (${m[1]})`);
    sc.cadrage = m[2];
  }
  return scenes;
}

/** Prompt complet : bloc P ou N avec la scène à la place de {SCENE}, puis le suffixe commun (sa phrase
 * « Framing: … » remplacée par le cadrage particulier de la scène s'il y en a un). */
export function prompt(s, blocs) {
  // Blocs v2 : bloc P/N, fond de la scène, cadrage (particulier, serré ou par défaut), suffixe
  if (blocs.cadrage) {
    const { fond, serre, texte } = analyserScene(s.scene);
    const blocFond = fond === "decor" ? blocs.decor : fond === "decor-jour" ? (blocs.decorJour ?? blocs.decor) : fond === "fond-uni" ? blocs.fondUni : null;
    // « waist-up » sans bloc « Cadrage serré » (supprimé depuis l'atelier pie) : cadrage par défaut
    const cadrage = s.cadrage ?? ((serre && blocs.cadrageSerre) || blocs.cadrage);
    return [blocs[s.type].replace("{SCENE}", () => texte), blocFond, cadrage, blocs.suffixe].filter(Boolean).join("\n\n");
  }
  let suffixe = blocs.suffixe;
  if (s.cadrage) {
    if (!/Framing:[^.]*\./.test(suffixe)) throw new Error("suffixe sans phrase « Framing: … » à remplacer");
    suffixe = suffixe.replace(/Framing:[^.]*\./, () => s.cadrage);
  }
  return `${blocs[s.type].replace("{SCENE}", () => s.scene)}\n\n${suffixe}`;
}

/** Texte de la voix : lignes de la section « Script », un paragraphe par ligne non vide (citations « > » acceptées). */
export function lireTexteVoix(md) {
  const s = section(md, "Script");
  if (!s) throw new Error("script.md : section « ## Script » introuvable");
  const paragraphes = [];
  let courant = [];
  for (const brute of s.split(/\r?\n/)) {
    const cite = brute.startsWith(">");
    const l = brute.replace(/^>\s?/, "").trim();
    if (!l || /^\*\*/.test(l)) {
      if (courant.length) paragraphes.push(courant.join(" "));
      courant = [];
      if (/^\*\*/.test(l) && paragraphes.length) break; // « **Légende** » etc. après le texte
      continue;
    }
    if (!cite && /^(Environ|Angle)/.test(l)) continue; // notes d'intro, pas du texte dit
    courant.push(l);
    if (!cite) (paragraphes.push(courant.join(" ")), (courant = []));
  }
  if (courant.length) paragraphes.push(courant.join(" "));
  return paragraphes.join("\n\n");
}
