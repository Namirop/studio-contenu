// lib/sources/meta-ads.mjs
// Source « meta_ads » : publicités de la bibliothèque publicitaire de Meta.
//
// Contrat d'une source (tiktok.mjs le suit aussi ; demain les avis App Store / Play Store) :
//   id, libelle, critere   identifiant stocké dans chaque contenu, nom lisible, règle « gagnant »
//   planifier(ctx)         recherches de l'exécution, par pays, avec les sondes de mots-clés
//   cleRecherche(r)        identifiant stable d'une recherche (cache et journal)
//   coutMax(r, config)     coût maximal d'une recherche, pour le dry-run et le plafond
//   chercher(ctx)          lance des recherches, rend des contenus au format commun (lib/pubs.mjs)
//   selectionner(ctx)      gagnants parmi les messages utiles (pertinents, dans la bonne langue)
//   completer(ctx)         facultatif : récupère les médias des seuls gagnants à analyser
// Une recherche : { pays, type: "annonceur" | "motcle" | "sonde", pageId?, motCle?, nom?, limite }.

import { collecterApify, coutMaxRecherche, urlBibliotheque } from "../apify.mjs";
import { PAYS_UE } from "../config-veille.mjs";
import { chercherMeta } from "../meta.mjs";
import { classer, depuisApify, depuisMeta, estGagnante, estSignalFaible, fusionnerCreations } from "../pubs.mjs";

const passeParApi = (pays, config, cles) => {
  const { sourceUE } = config.collecte;
  if (!PAYS_UE.has(pays) || sourceUE === "apify") return false;
  return sourceUE === "meta" || Boolean(cles.meta);
};

export const metaAds = {
  id: "meta_ads",
  libelle: "Publicités Meta",
  critere: "durée de diffusion",

  cleRecherche: (r) => urlBibliotheque(r),

  /** Recherches par pays : annonceurs suivis, mots-clés actifs, puis sondes dans leur plafond. */
  planifier({ config, motsCles, cles, listePays = config.pays }) {
    let sondeRestante = config.exploration.budgetSondeUsd;
    return listePays.map((pays) => {
      const plan = motsCles.planifier(pays, config.motsCles[pays] ?? [], config.exploration);
      const sondes = [];
      let sondeCoupee = null;
      for (const motCle of plan.sondes) {
        const r = { pays, type: "sonde", motCle, limite: config.exploration.sondePubs };
        const cout = this.coutMax(r, config, cles);
        if (cout > sondeRestante + 1e-9) {
          sondeCoupee = `plafond de sonde atteint, reportés : ${plan.sondes.slice(sondes.length).join(", ")}`;
          break;
        }
        sondeRestante -= cout;
        sondes.push(r);
      }
      const annonceurs = config.annonceurs.filter(
        (a) => (!a.pays || a.pays.includes(pays)) && (a.pageId || !config.collecte.pageIdObligatoire.includes(pays)),
      );
      const recherches = [
        ...annonceurs.map((a) => ({ pays, type: "annonceur", pageId: a.pageId, motCle: a.nom, nom: a.nom, limite: config.collecte.pubsParAnnonceur[pays] })),
        ...plan.normaux.map((motCle) => ({ pays, type: "motcle", motCle, limite: config.collecte.pubsParMotCle })),
        ...sondes,
      ];
      // La clé d'état des mots-clés Meta reste le seul code pays (historique existant).
      return { pays, cleEtat: pays, libelle: `Meta ${pays}`, recherches, plan, sondes, sondeCoupee };
    });
  },

  /** Gagnants : durée de diffusion (et variantes), après regroupement des traductions. */
  async selectionner({ groupes, config }) {
    const gagnants = classer(
      fusionnerCreations(groupes).filter((g) => estGagnante(g, config.selection)),
      config.selection,
    );
    for (const g of gagnants) g.signalFaible = estSignalFaible(g, config.selection);
    return { gagnants, notes: null };
  },

  coutMax(r, config, cles) {
    if (passeParApi(r.pays, config, cles)) return 0;
    return coutMaxRecherche(config.collecte.actor, r.limite, config.couts.apify);
  },

  /**
   * Lance les recherches d'un pays. Rend `{ parRecherche: Map(cle → contenus), cout, journal }` ;
   * une pub trouvée par deux recherches figure dans les deux (c'est ce qu'on a payé).
   */
  async chercher({ pays, recherches, config, cles, plafondUsd, dejaFructueuses, aujourdhui }) {
    const parRecherche = new Map(recherches.map((r) => [urlBibliotheque(r), []]));

    if (passeParApi(pays, config, cles)) {
      if (!cles.meta) throw new Error("META_ACCESS_TOKEN absent du .env");
      const dateMin = new Date(aujourdhui);
      dateMin.setMonth(dateMin.getMonth() - config.collecte.fenetreMois);
      for (const r of recherches) {
        const brutes = await chercherMeta({
          token: cles.meta,
          version: config.collecte.metaVersion,
          pays,
          recherche: r.pageId ? { pageIds: [r.pageId] } : { motCle: r.motCle },
          max: r.limite,
          dateMin: dateMin.toISOString().slice(0, 10),
        });
        parRecherche.get(urlBibliotheque(r)).push(...brutes.map((p) => depuisMeta(p, pays, aujourdhui)));
      }
      return { parRecherche, cout: 0, journal: [], collecteur: "meta_api" };
    }

    if (!cles.apify) throw new Error("APIFY_TOKEN absent du .env : collecte impossible");
    const { items, cout, journal } = await collecterApify({
      token: cles.apify,
      actor: config.collecte.actor,
      recherches,
      filtres: config.collecte,
      prix: config.couts.apify,
      plafondUsd,
      dejaFructueuses,
    });
    for (const item of items) parRecherche.get(item.inputUrl)?.push(depuisApify(item, pays, aujourdhui));
    return { parRecherche, cout, journal, collecteur: `apify:${config.collecte.actor}` };
  },

  /** Médias des gagnants venus de l'API officielle (qui n'en donne pas), par identifiant. */
  async completer({ gagnants, config, cles, budget, aujourdhui }) {
    const sansMedia = gagnants.filter((g) => g.representante.collecteur === "meta_api");
    if (!sansMedia.length || !cles.apify) return;
    const cout = sansMedia.length * config.couts.apify.officiel.parPub;
    if (!budget.peut(cout)) return;
    console.log(`\nMédias de ${sansMedia.length} gagnants via Apify…`);
    // Seul l'actor officiel retrouve une pub par son identifiant.
    const { items, cout: paye } = await collecterApify({
      token: cles.apify,
      actor: "officiel",
      recherches: sansMedia.map((g) => ({ adId: g.representante.id, limite: 1 })),
      filtres: { tri: "", fenetreMois: 0, ancienneteMinJours: 0 },
      prix: config.couts.apify,
      plafondUsd: cout,
    });
    budget.ajouter("apify", paye);
    const parId = new Map(items.map((i) => [String(i.adArchiveID), depuisApify(i, "", aujourdhui)]));
    for (const g of sansMedia) {
      const media = parId.get(g.representante.id);
      if (!media) continue;
      Object.assign(g.representante, {
        format: media.format,
        videoUrl: media.videoUrl,
        imageUrl: media.imageUrl,
        cta: media.cta || g.representante.cta,
      });
    }
  },
};
