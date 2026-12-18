// carrousels/choix-b.mjs
// Choix des images d'un carrousel en DA b, sans relecture humaine (règle : docs/regles/images.md).
//
// 1. Idées (Opus, idees.mjs) : trois idées par slide, de natures différentes ; la plus évidente est retenue.
// 2. Pour chaque slide, deux tours au plus, une idée par tour (la retenue, puis la suivante) :
//    - photo, archive ou cerveau : recherche (Pexafy par la phrase de l'idée, Unsplash en plus pour les slides 1 et 2 ;
//      Wellcome et Commons pour les planches), premier tri (Haiku) puis choix final (Opus) contre le TITRE de la slide ;
//    - image construite (deux ou trois par carrousel au plus) : dessinée dans la DA.
//    L'image retenue passe le test à l'aveugle (Sonnet, aveugle.mjs) ; refusée, on essaie la suivante.
// 3. Repli : rien de bon après deux tours, l'image construite de la slide ; puis trois nouvelles idées (qui
//    connaissent les refus) et un nouvel essai. Toujours rien : « à revoir ».
// 4. Contrôle du rendu (Opus, controle-rendu.mjs) : chaque slide finie est regardée ; recadrage ou remplacement, puis
//    un second regard. Ce qui reste mauvais est marqué « à revoir », en tête de la planche.
//
// Les dépendances (modèles, banques, rendu) sont injectées : `choisirImagesB(carrousel, deps)` se teste sans réseau.

import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright";
import { sansImage } from "./gabarit.mjs";
import { ordreIdees, proposerIdees } from "./idees.mjs";
import { testerAveugle, titresDuTest, melanger } from "./aveugle.mjs";
import { controlerRendu } from "./controle-rendu.mjs";
import { classerCandidates } from "./classement.mjs";
import { chercherCandidates, exclue, noterTelechargement, rechercherSource, telechargerImage } from "./images.mjs";
import { chercherCommons, telechargerCommons } from "./commons.mjs";
import { htmlSlideB } from "./rendu-science-b.mjs";
import { ajusterConstruites } from "./construites.mjs";
import { rendreCarrousel } from "./rendu.mjs";
import { lireCycle, lireSujet } from "./plan.mjs";

const lignes = (v) => (Array.isArray(v) ? v.join(" ") : String(v ?? ""));
const decrire = (c) => [c.alt, c.raison].filter(Boolean).join(" — ").slice(0, 200);

/** Réglages du choix (config.json, images.b), avec leurs défauts. */
export function reglagesB(config) {
  const b = config.images.b ?? {};
  return {
    tours: b.tours ?? 2,
    construitesMax: b.construitesMax ?? 3,
    memeTypeMax: b.memeTypeMax ?? 2,
    candidatsAveugle: b.candidatsAveugle ?? 2,
    controles: b.controles ?? 2,
    premieres: config.images.premieres?.nombre ?? 2,
    noteMin: config.images.noteMin,
    finalistes: config.images.premieres?.finalistes ?? 6,
  };
}

/**
 * Choisit l'image d'une slide. Rend { choix: { nature, idee, candidate?, construite?, aveugle } | null, candidates,
 * essais, aRevoir }. `etat` est partagé entre les slides : { construites, exclues:Set, retenues:[] }.
 */
export async function choisirSlide(i, entree, { carrousel, reglages, etat, deps, raisonRefus = null }) {
  const R = reglages;
  const slide = carrousel.slides[i];
  const test = deps.titresTest(i);
  const essais = [];
  const notees = [];
  const ordre = ordreIdees(entree).filter((x) => !etat.ideesRefusees.has(`${i}|${x.description}`));
  const tenter = async (idee, { repli = false } = {}) => {
    if (idee.nature === "construite") {
      const construite = await deps.preparerConstruite(i, idee.construite);
      const png = await deps.visuel(i, { construite });
      const v = await deps.aveugle(png, test);
      essais.push({ idee: idee.description, nature: idee.nature, repli, aveugle: v });
      return v.ok ? { nature: "construite", idee, construite, aveugle: v } : null;
    }
    const pool = (await deps.chercher(i, idee)).filter((c) => !etat.exclues.has(c.id));
    if (!pool.length) { essais.push({ idee: idee.description, nature: idee.nature, trouvees: 0 }); return null; }
    let finalistes = pool;
    if (pool.length > R.finalistes) {
      const tri = await deps.classer(i, pool, idee, "tri");
      finalistes = tri.ordre.slice(0, R.finalistes);
    }
    const final = await deps.classer(i, finalistes, idee, "final");
    const classees = final.ordre.map((c) => ({ ...c, note: final.notes.get(c.id)?.note ?? null, raison: final.notes.get(c.id)?.raison || "", idee: idee.description }));
    notees.push(...classees);
    const bonnes = classees.filter((c) => c.note != null && c.note >= R.noteMin).slice(0, R.candidatsAveugle);
    if (!bonnes.length) essais.push({ idee: idee.description, nature: idee.nature, trouvees: pool.length, meilleure: classees[0] ? { note: classees[0].note, raison: classees[0].raison } : null });
    for (const c of bonnes) {
      const png = await deps.visuel(i, { candidate: c });
      const v = await deps.aveugle(png, test);
      essais.push({ idee: idee.description, nature: idee.nature, candidate: c.id, note: c.note, aveugle: v });
      if (v.ok) return { nature: idee.nature, idee, candidate: c, aveugle: v };
    }
    return null;
  };

  // Plafond des images construites du carrousel, et pas plus de `memeTypeMax` du même type : y compris au repli.
  // Jamais deux images construites de suite : la slide à image d'avant doit être une photo (choix de Romain, 18/12).
  const avant = carrousel.slides.slice(0, i).filter((x) => !sansImage(x)).at(-1);
  const apresConstruite = Boolean(avant?.image?.construite);
  const admise = (idee) => idee.nature !== "construite" || (!apresConstruite && etat.construites < R.construitesMax && (etat.types[idee.construite.type] ?? 0) < R.memeTypeMax);
  let choix = null;
  let tours = 0;
  for (const idee of ordre) {
    if (tours >= R.tours) break;
    if (!admise(idee)) continue;
    tours++;
    choix = await tenter(idee);
    if (choix) break;
  }
  if (!choix) {
    // Repli : l'image construite de la slide, si elle n'a pas déjà été essayée.
    const construite = ordre.find((x) => x.nature === "construite" && admise(x) && !essais.some((e) => e.idee === x.description));
    if (construite) choix = await tenter(construite, { repli: true });
  }
  if (choix?.nature === "construite") { etat.construites++; etat.types[choix.construite.type] = (etat.types[choix.construite.type] ?? 0) + 1; }
  const candidates = [...new Map(notees.map((c) => [c.id, c])).values()].sort((a, b) => (b.note ?? -1) - (a.note ?? -1));
  const aRevoir = choix ? null : `aucune image n'a passé le test à l'aveugle après ${tours} tour(s) et le repli${raisonRefus ? ` (refus au contrôle : ${raisonRefus})` : ""}`;
  return { choix, candidates, essais, aRevoir };
}

/** Pose le choix sur la slide (slides.json). Sans choix : la meilleure photo notée reste, marquée « à revoir ». */
export function poserChoix(slide, r, entree) {
  const img = { ...(slide.image ?? {}) };
  for (const k of ["construite", "chemin", "telechargee", "cadrage", "aRevoir", "choisie", "note", "aveugle", "idee", "nature"]) delete img[k];
  img.idees = entree.idees.map((x) => ({ nature: x.nature, description: x.description }));
  img.essais = r.essais;
  img.candidates = r.candidates;
  if (r.choix) {
    img.idee = r.choix.idee.description;
    img.nature = r.choix.nature;
    img.aveugle = r.choix.aveugle;
    if (r.choix.construite) img.construite = r.choix.construite;
    else { img.choisie = r.choix.candidate.id; img.note = r.choix.candidate.note; }
  } else {
    img.aRevoir = r.aRevoir;
    const meilleure = r.candidates[0];
    if (meilleure) { img.choisie = meilleure.id; img.note = meilleure.note; img.idee = meilleure.idee; }
  }
  slide.image = img;
  return slide;
}

/**
 * Choisit les images de toutes les slides, puis contrôle le rendu. Mute et rend le carrousel.
 * deps : idees, relancerIdees (facultatif), titresTest, chercher, classer, preparerConstruite, visuel, aveugle, telechargerFond, rendre, controler.
 */
export async function choisirImagesB(carrousel, { reglages, deps, journal = () => {} }) {
  const etat = { construites: 0, types: {}, exclues: new Set(), ideesRefusees: new Set(), retenues: [] };
  const idees = await deps.idees();
  const index = [...idees.keys()].sort((a, b) => a - b);
  const choisir = async (i, raisonRefus = null) => {
    let r = await choisirSlide(i, idees.get(i), { carrousel, reglages, etat, deps, raisonRefus });
    // Si aucune idée ne passe : trois nouvelles idées, qui connaissent les refus, puis un nouvel essai.
    if (!r.choix && deps.relancerIdees) {
      const exclues = r.essais.map((e) => `« ${e.idee} » (${e.aveugle ? `test à l'aveugle : ${e.aveugle.pourquoi}` : e.meilleure ? `meilleure photo ${e.meilleure.note}/10 : ${e.meilleure.raison}` : "aucune photo trouvée"})`);
      const restantes = reglages.construitesMax - etat.construites;
      const budget = `Images construites encore possibles dans ce carrousel : ${restantes}${Object.entries(etat.types).filter(([, n]) => n >= reglages.memeTypeMax).map(([t]) => ` ; plus aucune de type ${t}`).join("")}.`;
      const neuves = (await deps.relancerIdees(i, [...new Set(exclues)], budget)).get(i);
      if (neuves?.idees.length) {
        const r2 = await choisirSlide(i, neuves, { carrousel, reglages, etat, deps, raisonRefus });
        r2.essais = [...r.essais, ...r2.essais];
        r2.candidates = [...r2.candidates, ...r.candidates.filter((c) => !r2.candidates.some((x) => x.id === c.id))];
        idees.set(i, { ...neuves, idees: [...neuves.idees, ...idees.get(i).idees] });
        r = r2;
      }
    }
    poserChoix(carrousel.slides[i], r, idees.get(i));
    if (r.choix?.candidate) { etat.exclues.add(r.choix.candidate.id); etat.retenues.push(`slide ${i + 1} : ${decrire(r.choix.candidate)}`); await deps.telechargerFond(i, r.choix.candidate); }
    else if (r.choix) etat.retenues.push(`slide ${i + 1} : image construite (${r.choix.idee.description})`);
    else if (r.candidates[0]) await deps.telechargerFond(i, r.candidates[0]);
    journal(i, r);
    return r;
  };
  for (const i of index) await choisir(i);

  // Contrôle du rendu : un regard, les corrections, un second regard.
  for (let passe = 1; passe <= reglages.controles; passe++) {
    const pngs = await deps.rendre();
    const verdicts = await deps.controler(pngs, carrousel.slides.map((s) => lignes(s.titre)));
    const aCorriger = [...verdicts].filter(([i, v]) => v.verdict !== "ok" && idees.has(i));
    for (const [i, v] of carrousel.slides.map((_, k) => [k, verdicts.get(k)]).filter(([k, v]) => v && idees.has(k))) carrousel.slides[i].image.controle = v;
    if (!aCorriger.length) break;
    for (const [i, v] of aCorriger) {
      const img = carrousel.slides[i].image;
      // Un recadrage s'applique même au dernier regard : l'image est la bonne, seul le cadre change.
      if (v.verdict === "recadrer" && img.choisie && !img.construite) { img.cadrage = v.cadrage; continue; }
      if (passe === reglages.controles) { img.aRevoir = `contrôle du rendu : ${v.raison}`; continue; }
      // Remplacer : l'idée et l'image refusées ne reviennent pas.
      if (img.idee) etat.ideesRefusees.add(`${i}|${img.idee}`);
      if (img.choisie) etat.exclues.add(img.choisie);
      if (img.construite) { etat.construites--; etat.types[img.construite.type]--; }
      await choisir(i, v.raison);
    }
  }
  return carrousel;
}

// --- Dépendances réelles --------------------------------------------------------------------------

/** Couvertures des autres cibles du plan, dans la langue du carrousel (pour le test à l'aveugle de la couverture). */
export function couverturesDesAutres(carrousel) {
  try {
    const cal = lireCycle("1");
    const ids = [...new Set((cal.jours ?? []).flatMap((j) => j.posts ?? []).map((p) => p.sujet))];
    const sujets = ids.map((id) => { try { return lireSujet(id); } catch { return null; } }).filter(Boolean);
    // Le témoin « étudiants » parle de réviser en général : il ne sert de leurre qu'à un carrousel étudiants.
    const leurres = sujets.filter((s) => s.cible !== carrousel.cible && (s.cible !== "etudiants" || carrousel.cible === "etudiants"));
    const autres = leurres.map((s) => s.couvertures[carrousel.langue]?.texte).filter(Boolean);
    // Une couverture par cible d'abord, pour que chaque autre sujet soit représenté.
    const parCible = new Map();
    for (const s of melanger(leurres, carrousel.sujet)) if (!parCible.has(s.cible)) parCible.set(s.cible, s.couvertures[carrousel.langue]?.texte);
    return [...new Set([...parCible.values(), ...melanger(autres, carrousel.sujet)])].filter(Boolean).slice(0, 5);
  } catch {
    return [];
  }
}

const dataUrl = (chemin) => `data:image/${/\.png$/i.test(chemin) ? "png" : "jpeg"};base64,${readFileSync(chemin).toString("base64")}`;

/** Télécharge une candidate dans `chemin` (sans extension) ; rend le fichier écrit. */
async function telecharger(c, base) {
  if (c.source === "perso") { const d = `${base}${extname(c.rendu) || ".jpg"}`; copyFileSync(c.rendu, d); return d; }
  if (c.source === "commons") {
    const ext = (c.rendu.match(/\.(png|jpe?g)(?:$|\?)/i)?.[1] || "jpg").toLowerCase().replace("jpeg", "jpg");
    return telechargerCommons(c.rendu, `${base}.${ext}`);
  }
  return telechargerImage(c.rendu, `${base}.jpg`);
}

/**
 * Dépendances réelles du choix : banques, modèles (modeles.json), rendu Playwright. `fermer()` libère le navigateur.
 * @param o { dossier, ctx: { config, cles, budget }, langue, eviter, dejaVues, couverturesPrecedentes }
 */
export async function depsReelles(carrousel, { dossier, ctx, langue, eviter = [], dejaVues = new Set(), couverturesPrecedentes = [] }) {
  const { config, cles } = ctx;
  const R = reglagesB(config);
  const essais = join(dossier, "fonds", "essais");
  mkdirSync(essais, { recursive: true });
  const navigateur = await chromium.launch();
  const page = await navigateur.newPage({ viewport: { width: 1080, height: 1440 } });
  const fichiers = new Map(); // id de candidate → fichier téléchargé
  const autres = couverturesDesAutres(carrousel);
  let n = 0;
  const retenues = () => carrousel.slides.flatMap((s, k) => (s.image?.idee && (s.image.choisie || s.image.construite) ? [`slide ${k + 1} : ${s.image.idee}`] : []));

  const telechargee = async (c) => {
    if (!fichiers.has(c.id)) fichiers.set(c.id, await telecharger(c, join(essais, `${c.id.replace(/[^a-z0-9]+/gi, "-")}`)));
    return fichiers.get(c.id);
  };

  return {
    idees: () => proposerIdees(carrousel, { eviter }),
    relancerIdees: (i, exclues, budget) => proposerIdees(carrousel, { eviter, exclues, seule: i, budget }),
    titresTest: (i) => titresDuTest(carrousel, i, autres),
    async chercher(i, idee) {
      const premiere = i < R.premieres;
      const plafond = premiere ? config.images.premieres.candidates : config.images.candidatesParSlide;
      const vues = new Set([...dejaVues]);
      const lots = [];
      if (idee.nature !== "photo" && idee.commons.length) {
        for (const q of idee.commons) lots.push(...(await rechercherSource("wellcome", q, { cles }).catch(() => [])).slice(0, 4));
        lots.push(...(await chercherCommons(idee.commons, { dejaVues: vues, plafond: 8 })));
      }
      // Pexafy : neuf banques, recherche par le sens de la phrase de l'idée (à défaut, ses requêtes).
      if (cles.pexafy && (idee.phrase || idee.requetes.length)) {
        const phrase = idee.phrase || idee.requetes.join(", ");
        lots.push(...(await rechercherSource("pexafy", phrase, { cles, perPage: 30 }).catch((e) => (console.warn(`  ! pexafy : ${e.message}`), []))));
      }
      // Unsplash en plus pour les slides 1 et 2, trois requêtes au plus (quota horaire, attente gérée).
      if (premiere && cles.unsplash && idee.requetes.length) lots.push(...(await chercherCandidates(idee.requetes.slice(0, 3), { cles, config: { ...config, images: { ...config.images, sources: ["unsplash"] } }, dejaVues: vues, plafond, orientation: "carre" })));
      // Wikimedia Commons en complément quand le reste ne suffit pas.
      if (idee.nature === "photo" && lots.length < plafond && idee.requetes.length) lots.push(...(await chercherCommons(idee.requetes.slice(0, 3), { dejaVues: vues, plafond: 8 })));
      return [...new Map(lots.filter((c) => !vues.has(c.id) && !exclue(c)).map((c) => [c.id, c])).values()].slice(0, plafond);
    },
    async classer(i, candidates, idee, etape) {
      const slide = { ...carrousel.slides[i], daB: true };
      const contexte = [
        ...(retenues().length ? [`IMAGES DÉJÀ RETENUES POUR CE CARROUSEL : ${retenues().join(" ; ")}`] : []),
        ...(i === 0 && couverturesPrecedentes.length ? [`COUVERTURES PRÉCÉDENTES DU COMPTE (à ne pas répéter) : ${couverturesPrecedentes.join(" ; ")}`] : []),
      ];
      return classerCandidates(slide, candidates, idee.description, { ...ctx, gabarit: "science-b", eviter, contexte, etape });
    },
    async preparerConstruite(i, construite) {
      if (construite.type !== "vocabulaire" || !construite.requete || (construite.photo && existsSync(construite.photo))) return construite;
      // La photo de la carte montre l'objet du mot, seul et net : Opus la choisit parmi les premières trouvées.
      const photos = (await rechercherSource("pexafy", construite.requete, { cles, perPage: 10 }).catch(() => [])).filter((c) => !exclue(c)).slice(0, 6);
      if (!photos.length) return construite;
      const slide = { type: "mecanisme", titre: [construite.mot ?? construite.requete], daB: true };
      const { ordre, notes } = await classerCandidates(slide, photos, `une photo de « ${construite.mot ?? construite.requete} » seul, net, qui ne peut pas être pris pour un autre objet (${construite.requete})`, { ...ctx, gabarit: "science-b", eviter, etape: "final" });
      const meilleure = ordre.find((c) => (notes.get(c.id)?.note ?? 0) >= R.noteMin);
      return meilleure ? { ...construite, photo: await telechargee(meilleure) } : construite;
    },
    async visuel(i, { candidate = null, construite = null }) {
      const slide = { ...carrousel.slides[i], image: { ...(carrousel.slides[i].image ?? {}), construite, cadrage: null } };
      if (!construite) delete slide.image.construite;
      const plate = candidate ? dataUrl(await telechargee(candidate)) : null;
      await page.setContent(htmlSlideB(slide, "tiktok", { plateUrl: plate, langue, variante: carrousel.couverture || "titre" }), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      if (construite) await page.evaluate(ajusterConstruites);
      const png = join(essais, `aveugle-${String(i + 1).padStart(2, "0")}-${++n}.png`);
      await page.locator(".visuel > *").first().screenshot({ path: png });
      return png;
    },
    aveugle: (png, test) => testerAveugle(png, test),
    async telechargerFond(i, c) {
      const img = carrousel.slides[i].image;
      const source = await telechargee(c);
      const dest = join(dossier, "fonds", `${String(i + 1).padStart(2, "0")}${extname(source) || ".jpg"}`);
      copyFileSync(source, dest);
      img.chemin = dest;
      img.telechargee = c.id;
      noterTelechargement(c);
    },
    async rendre() {
      await rendreCarrousel(carrousel, { formats: ["tiktok"], dossier });
      return carrousel.slides.map((_, k) => join(dossier, "tiktok", `${String(k + 1).padStart(2, "0")}.png`));
    },
    controler: (pngs, titres) => controlerRendu(pngs, titres),
    fermer: () => navigateur.close(),
  };
}

/** Une slide à image du carrousel ? (couverture et mécanismes ; ni la slide produit ni la fin) */
export const aImage = (s) => !sansImage(s);
