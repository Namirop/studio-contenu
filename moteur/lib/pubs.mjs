// lib/pubs.mjs
// Forme commune d'un contenu, quelle que soit sa source, puis regroupement par message et par
// création, et sélection des gagnants.
//
// Un contenu :
//   id, source ("meta_ads" aujourd'hui ; plus tard "tiktok", "avis_app"…), collecteur (outil qui
//   l'a ramené), pays, annonceur, pageId, debut, fin, actif, jours, plateformes, texte, titre, cta,
//   format ("video" | "image" | "carrousel" | "texte" | "inconnu"), videoUrl, imageUrl, creation
//   (empreinte du média, pour reconnaître une même vidéo sous plusieurs textes), collation,
//   portee, lien, recherche, origine ("annonceur" | "motcle").
// Seule la collecte connaît la source ; le tri, l'analyse et le rapport ne lisent que ces champs.

import { createHash } from "node:crypto";

const JOUR_MS = 86_400_000;
const jourIso = (date) => date.toISOString().slice(0, 10);

/** Casse, accents gardés ; ponctuation, emojis et espaces multiples retirés. */
export function normaliserTexte(texte) {
  return (texte ?? "")
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function joursDeDiffusion(debut, fin, aujourdhui) {
  const bout = fin ? new Date(fin) : aujourdhui;
  return Math.max(0, Math.round((bout - new Date(debut)) / JOUR_MS));
}

const lienPub = (id) => `https://www.facebook.com/ads/library/?id=${id}`;
const estGabarit = (t) => !t || /\{\{[^}]+\}\}/.test(t);

/**
 * Empreinte d'un média Meta, stable d'une pub à l'autre alors que l'URL signée change :
 * l'identifiant d'asset caché dans le paramètre `efg` pour une vidéo, le nom du fichier sinon.
 */
export function empreinteMedia(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const efg = u.searchParams.get("efg");
    if (efg) {
      const asset = JSON.parse(Buffer.from(efg, "base64").toString("utf8")).xpv_asset_id;
      if (asset) return `asset:${asset}`;
    }
    return `fichier:${u.pathname.split("/").pop()}`;
  } catch {
    return null;
  }
}

/** Pub rendue par un actor Apify (format de l'officiel) → contenu. */
export function depuisApify(item, pays, aujourdhui) {
  const s = item.snapshot ?? {};
  const cartes = s.cards ?? [];
  // Pubs dynamiques (DCO) : le corps est un gabarit « {{product.brand}} », le vrai texte est
  // dans les cartes.
  const texte = [s.body?.text, ...cartes.map((c) => c.body)].find((t) => !estGabarit(t)) ?? "";
  const titre = [s.title, ...cartes.map((c) => c.title)].find((t) => !estGabarit(t)) ?? "";
  const video =
    (s.videos ?? []).find((v) => v.videoHdUrl || v.videoSdUrl) ??
    cartes.find((c) => c.videoHdUrl || c.videoSdUrl);
  const image =
    (s.images ?? []).find((i) => i.originalImageUrl || i.resizedImageUrl) ??
    cartes.find((c) => c.originalImageUrl || c.resizedImageUrl);

  const debut = item.startDate ? new Date(item.startDate * 1000) : new Date(item.startDateFormatted);
  const actif = Boolean(item.isActive);
  const fin = actif ? null : item.endDate ? new Date(item.endDate * 1000) : null;

  let format = "texte";
  if (video) format = "video";
  else if (cartes.length > 1) format = "carrousel";
  else if (image) format = "image";

  const videoUrl = video ? video.videoHdUrl || video.videoSdUrl : null;
  const imageUrl = image
    ? image.originalImageUrl || image.resizedImageUrl
    : (video?.videoPreviewImageUrl ?? null);
  // L'actor officiel écrit `adArchiveID`, l'économique (converti) `adArchiveId`.
  const id = String(item.adArchiveID ?? item.adArchiveId);
  return {
    id,
    source: "meta_ads",
    collecteur: "apify",
    pays,
    annonceur: item.pageName ?? s.pageName ?? "",
    pageId: String(item.pageID ?? item.pageId ?? s.pageId ?? ""),
    debut: jourIso(debut),
    fin: fin ? jourIso(fin) : null,
    actif,
    jours: joursDeDiffusion(debut, fin, aujourdhui),
    plateformes: item.publisherPlatform ?? [],
    texte,
    titre,
    cta: s.ctaText ?? cartes[0]?.ctaText ?? "",
    format,
    videoUrl,
    imageUrl,
    creation: empreinteMedia(videoUrl) ?? empreinteMedia(image ? imageUrl : null),
    collation: item.collationCount ?? 1,
    portee: item.reachEstimate ?? null,
    lien: lienPub(id),
    recherche: item.inputUrl ?? "",
  };
}

/** Pub rendue par l'API officielle Ad Library → contenu (sans média). */
export function depuisMeta(pub, pays, aujourdhui) {
  const fin = pub.ad_delivery_stop_time ?? null;
  return {
    id: String(pub.id),
    source: "meta_ads",
    collecteur: "meta_api",
    pays,
    annonceur: pub.page_name ?? "",
    pageId: String(pub.page_id ?? ""),
    debut: pub.ad_delivery_start_time.slice(0, 10),
    fin: fin ? fin.slice(0, 10) : null,
    actif: !fin,
    jours: joursDeDiffusion(pub.ad_delivery_start_time, fin, aujourdhui),
    plateformes: (pub.publisher_platforms ?? []).map((p) => p.toUpperCase()),
    texte: pub.ad_creative_bodies?.[0] ?? "",
    titre: pub.ad_creative_link_titles?.[0] ?? "",
    cta: "",
    format: "inconnu",
    videoUrl: null,
    imageUrl: null,
    creation: null,
    collation: 1,
    portee: pub.eu_total_reach ?? null,
    lien: lienPub(pub.id),
    recherche: "",
  };
}

export function cleGroupe(pub) {
  // Une vidéo organique est un message à elle seule : deux vidéos d'un créateur peuvent porter la
  // même légende (des hashtags seuls) sans être le même contenu.
  if (pub.source === "tiktok_organique") return `${pub.source}|${pub.pays}|${pub.id}`;
  // Pas de préfixe pour meta_ads : les clés de l'historique existant restent valables.
  const prefixe = pub.source && pub.source !== "meta_ads" ? `${pub.source}|` : "";
  const texte = normaliserTexte(pub.texte);
  if (!texte) return `${prefixe}${pub.pays}|${pub.pageId}|pub-${pub.id}`;
  const empreinte = createHash("sha1").update(texte).digest("hex").slice(0, 12);
  return `${prefixe}${pub.pays}|${pub.pageId}|${empreinte}`;
}

/** Portée en nombre : l'API officielle donne un nombre, la bibliothèque une fourchette (">1M"). */
export function valeurPortee(p) {
  if (p == null) return 0;
  if (typeof p === "number") return p;
  const m = String(p).match(/([\d.]+)\s*([KM]?)/i);
  if (!m) return 0;
  return Number(m[1]) * ({ K: 1e3, M: 1e6 }[m[2].toUpperCase()] ?? 1);
}

/**
 * Regroupe les contenus d'une même page dont le texte principal normalisé est identique.
 * Variantes = toutes les pubs du message, ou le nombre de pubs que Meta rassemble sous la même
 * création (collation) si c'est plus, qu'elles soient encore actives ou non : une campagne
 * terminée garde ses variantes.
 */
export function regrouper(pubs) {
  const groupes = new Map();
  for (const pub of pubs) {
    const cle = cleGroupe(pub);
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(pub);
  }
  return [...groupes].map(([cle, membres]) => resumer(cle, membres));
}

function resumer(cle, membres, cles = [cle]) {
  // Représentante : une vidéo de préférence (c'est elle qu'on analyse), puis la plus longue.
  const representante = [...membres].sort(
    (a, b) => (b.format === "video") - (a.format === "video") || b.jours - a.jours,
  )[0];
  return {
    cle,
    cles,
    source: representante.source,
    annonceur: representante.annonceur,
    pageId: representante.pageId,
    pays: representante.pays,
    jours: Math.max(...membres.map((p) => p.jours)),
    actif: membres.some((p) => p.actif),
    variantes: Math.max(membres.length, ...membres.map((p) => p.collation)),
    plateformes: [...new Set(membres.flatMap((p) => p.plateformes))].sort(),
    portee: membres.reduce((acc, p) => (valeurPortee(p.portee) > valeurPortee(acc) ? p.portee : acc), null),
    debut: membres.map((p) => p.debut).sort()[0],
    pubIds: membres.map((p) => p.id),
    membres,
    representante,
  };
}

/**
 * Fusionne les groupes d'une même page qui partagent une création (même vidéo ou même image
 * sous des textes différents, typiquement des traductions). La clé du groupe le plus long est
 * gardée, pour que l'historique continue de la reconnaître.
 */
export function fusionnerCreations(groupes) {
  const parent = groupes.map((_, i) => i);
  const racine = (i) => (parent[i] === i ? i : (parent[i] = racine(parent[i])));
  const vus = new Map();
  groupes.forEach((g, i) => {
    for (const p of g.membres) {
      if (!p.creation) continue;
      const cle = `${g.pays}|${g.pageId}|${p.creation}`;
      if (vus.has(cle)) parent[racine(i)] = racine(vus.get(cle));
      else vus.set(cle, i);
    }
  });
  const ensembles = Map.groupBy(groupes, (_, i) => racine(i));
  return [...ensembles.values()].map((lot) => {
    if (lot.length === 1) return lot[0];
    const principal = [...lot].sort((a, b) => b.jours - a.jours)[0];
    return {
      ...resumer(principal.cle, lot.flatMap((g) => g.membres), lot.map((g) => g.cle)),
      doublons: lot.filter((g) => g !== principal).map((g) => ({ pubIds: g.pubIds, raison: "même vidéo ou même image" })),
    };
  });
}

export function estGagnante(groupe, s) {
  if (s.exigerActive && !groupe.actif) return false;
  return (
    groupe.jours >= s.joursMin ||
    (groupe.jours >= s.joursMinAvecVariantes && groupe.variantes >= s.variantesMin)
  );
}

/** Au-delà d'un an, sans variantes ni forte portée : une pub qui tourne sur un budget d'entretien. */
export function estSignalFaible(groupe, s) {
  return (
    groupe.jours > s.joursPermanente &&
    groupe.variantes < s.variantesMin &&
    valeurPortee(groupe.portee) < s.porteeForte
  );
}

/** Classement : d'abord les signaux forts (30 à 365 jours, ou permanents appuyés), par durée. */
export function classer(groupes, s) {
  return [...groupes].sort(
    (a, b) => estSignalFaible(a, s) - estSignalFaible(b, s) || b.jours - a.jours,
  );
}

/** L'annonceur suivi dont le nom correspond à la page (recherche par mot-clé sans pageId). */
export function correspondAnnonceur(pub, annonceur) {
  if (annonceur.pageId) return pub.pageId === annonceur.pageId;
  return normaliserTexte(pub.annonceur).includes(normaliserTexte(annonceur.nom));
}

/** « annonceur » si le contenu vient de la recherche d'un annonceur suivi, « motcle » sinon. */
export function origine(pub, annonceurs) {
  if (pub.origine) return pub.origine;
  const url = new URL(pub.recherche || "https://x/");
  if (url.searchParams.has("view_all_page_id")) return "annonceur";
  const q = url.searchParams.get("q");
  return annonceurs.some((a) => a.nom === q) ? "annonceur" : "motcle";
}

export const estSuivie = (pub, annonceurs) => annonceurs.some((a) => correspondAnnonceur(pub, a));

/**
 * Écarte les contenus ramenés par la recherche d'un annonceur mais publiés par une autre page
 * (homonymes, pages qui citent la marque). Appliqué à la sélection, pas à la collecte : corriger
 * un pageId dans la config ne demande pas de repayer la collecte.
 */
export function filtrerAnnonceurs(pubs, annonceurs) {
  return pubs.filter((p) => origine(p, annonceurs) !== "annonceur" || estSuivie(p, annonceurs));
}

const distanceHamming = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      n += x & 1;
      x >>= 1;
    }
  }
  return n;
};

/**
 * Regroupement de secours, après la mesure des vidéos : deux gagnants d'une même page dont la
 * vidéo a la même durée (à 0,5 s près) et la même première image (empreinte à 12 bits près sur
 * 256) sont une seule création. Le plus long garde la ligne, les autres passent en `doublons`.
 */
export function fusionnerParEmpreinte(lignes) {
  const gardees = [];
  for (const l of lignes) {
    const m = l.mesures;
    const jumeau =
      m?.empreinte &&
      gardees.find(
        (g) =>
          g.pays === l.pays &&
          g.pageId === l.pageId &&
          g.mesures?.empreinte &&
          Math.abs(g.mesures.duree_s - m.duree_s) <= 0.5 &&
          distanceHamming(g.mesures.empreinte, m.empreinte) <= 12,
      );
    if (!jumeau) {
      gardees.push(l);
      continue;
    }
    jumeau.doublons = [...(jumeau.doublons ?? []), { pubIds: l.pubIds, raison: "même durée et même première image" }];
    jumeau.jours = Math.max(jumeau.jours, l.jours);
    jumeau.variantes = Math.max(jumeau.variantes, l.variantes);
  }
  return gardees;
}
