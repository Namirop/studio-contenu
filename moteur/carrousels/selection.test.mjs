import assert from "node:assert/strict";
import { test } from "node:test";
import { choisirImageSlide, estPremiere, orientationPour } from "./selection.mjs";
import { chercherCandidates } from "./images.mjs";
import { adresseApercu } from "./classement.mjs";

const config = {
  images: {
    candidatesParSlide: 12, candidatesMin: 6, sources: ["unsplash", "pexels", "openverse"], resultatsParSourceParRequete: 6,
    orientation: { memo: { defaut: "portrait" }, science: { defaut: "carre", couverture: "paysage" } },
    premieres: { nombre: 2, candidates: 30, finalistes: 6 }, noteMin: 7, toursMax: 2,
  },
};
const cles = { unsplash: "u", pexels: "p" };
const lot = (source, requete, n) => Array.from({ length: n }, (_, k) => ({ id: `${source}:${requete}:${k}`, source }));

test("recherche : avec un plafond large, chaque recherche donne plusieurs images, pas seulement la première", async () => {
  const demandes = [];
  const rechercher = async (source, requete, o) => (demandes.push({ source, ...o }), lot(source, requete, 30));
  const requetes = ["a", "b", "c", "d"];
  const larges = await chercherCandidates(requetes, { cles, config, plafond: 30, orientation: "carre", rechercher });
  assert.equal(larges.length, 30);
  const parRecherche = new Map();
  for (const c of larges) { const k = c.id.split(":").slice(0, 2).join(":"); parRecherche.set(k, (parRecherche.get(k) || 0) + 1); }
  assert.ok([...parRecherche.values()].every((n) => n >= 2), "au moins deux images par recherche");
  assert.ok(demandes.every((d) => d.orientation === "carre"));
  // Plafond par défaut (autres slides) : candidatesParSlide.
  assert.equal((await chercherCandidates(requetes, { cles, config, rechercher })).length, 12);
});

test("orientation : celle de la place de l'image, par gabarit et par type de slide", () => {
  assert.equal(orientationPour(config, "science", { type: "mecanisme" }), "carre");
  assert.equal(orientationPour(config, "science", { type: "couverture" }), "paysage");
  assert.equal(orientationPour(config, "memo", { type: "technique" }), "portrait");
  assert.equal(orientationPour({ images: { orientation: "portrait" } }, "science", { type: "mecanisme" }), "portrait");
  assert.deepEqual([0, 1, 2].map((i) => estPremiere(i, config)), [true, true, false]);
});

test("aperçu grand pour le choix final : taille connue seulement, jamais un original de taille inconnue", () => {
  assert.equal(adresseApercu({ source: "unsplash", apercu: "s", rendu: "r" }, true), "r");
  assert.equal(adresseApercu({ source: "unsplash", apercu: "s", rendu: "r" }), "s");
  assert.equal(adresseApercu({ source: "wellcome", apercu: "https://iiif.x/image/V1/full/400,/0/default.jpg" }, true), "https://iiif.x/image/V1/full/1000,/0/default.jpg");
  assert.equal(adresseApercu({ source: "openverse", apercu: "t", rendu: "original" }, true), "t");
});

// Classement simulé : la note de chaque candidate est lue dans `notes` (id → note).
const classeur = (notes, appels) => async (cands, { etape }) => {
  appels.push({ etape, n: cands.length });
  const ordre = [...cands].sort((a, b) => (notes[b.id] ?? 0) - (notes[a.id] ?? 0));
  return { ordre, notes: new Map(cands.map((c) => [c.id, { note: notes[c.id] ?? 0, raison: `r${c.id}` }])) };
};

test("couverture et slide 2 : une trentaine de candidates, un tri, puis le choix final sur les finalistes", async () => {
  const appels = [];
  const pool = lot("unsplash", "q", 30);
  const notes = Object.fromEntries(pool.map((c, k) => [c.id, k === 17 ? 9 : 4]));
  const r = await choisirImageSlide({ slide: { type: "couverture" }, index: 0, gabarit: "science", config, recherche: { requetes: ["q"] } }, {
    chercher: async (_, o) => (assert.equal(o.plafond, 30), pool),
    classer: classeur(notes, appels),
    relancer: async () => assert.fail("pas de nouveau tour au-dessus du seuil"),
  });
  assert.deepEqual(appels, [{ etape: "tri", n: 30 }, { etape: "final", n: 6 }]);
  assert.equal(r.choisie, "unsplash:q:17");
  assert.equal(r.note, 9);
  assert.equal(r.aRevoir, null);
  assert.equal(r.candidates.length, 30);
});

test("autres slides : un seul classement, plus léger", async () => {
  const appels = [];
  const r = await choisirImageSlide({ slide: { type: "mecanisme" }, index: 3, gabarit: "science", config, recherche: { requetes: ["q"] } }, {
    chercher: async (_, o) => (assert.equal(o.plafond, 12), lot("pexels", "q", 12)),
    classer: classeur({ "pexels:q:3": 8 }, appels),
    relancer: async () => assert.fail("pas de nouveau tour"),
  });
  assert.deepEqual(appels, [{ etape: "simple", n: 12 }]);
  assert.equal(r.choisie, "pexels:q:3");
});

test("sous le seuil : nouvelles requêtes, deux tours de plus au plus, puis « à revoir », jamais accepté en silence", async () => {
  const recherches = [];
  let tour = 0;
  const r = await choisirImageSlide({ slide: { type: "mecanisme" }, index: 2, gabarit: "science", config, recherche: { requetes: ["a"] } }, {
    chercher: async (q) => (recherches.push(q.requetes[0]), lot("unsplash", q.requetes[0], 3)),
    classer: classeur({ "unsplash:a:0": 4, "unsplash:b:1": 6, "unsplash:c:2": 5 }, []),
    relancer: async (essais) => ({ requetes: [["b", "c"][tour++]], commons: [], vu: essais.length }),
  });
  assert.deepEqual(recherches, ["a", "b", "c"]);
  assert.equal(r.tours, 3);
  assert.equal(r.choisie, "unsplash:b:1", "la meilleure de tous les tours reste proposée");
  assert.match(r.aRevoir, /meilleure note 6\/10 après 3 tour\(s\), sous le seuil de 7/);
});

test("un nouveau tour qui trouve une bonne image arrête la recherche", async () => {
  const recherches = [];
  const r = await choisirImageSlide({ slide: { type: "mecanisme" }, index: 2, gabarit: "science", config, recherche: { requetes: ["a"] } }, {
    chercher: async (q) => (recherches.push(q.requetes[0]), lot("unsplash", q.requetes[0], 2)),
    classer: classeur({ "unsplash:b:0": 8 }, []),
    relancer: async () => ({ requetes: ["b"], commons: [] }),
  });
  assert.deepEqual(recherches, ["a", "b"]);
  assert.equal(r.choisie, "unsplash:b:0");
  assert.equal(r.aRevoir, null);
});

test("aucune image : « à revoir », et pas de nouveau tour quand le modèle ne propose rien", async () => {
  const r = await choisirImageSlide({ slide: { type: "mecanisme" }, index: 2, gabarit: "science", config, recherche: { requetes: ["a"] } }, {
    chercher: async () => [], classer: async () => assert.fail("rien à classer"), relancer: async () => ({ requetes: [], commons: [] }),
  });
  assert.equal(r.choisie, null);
  assert.equal(r.aRevoir, "aucune image trouvée");
  assert.equal(r.tours, 1);
});

test("cascade : une source après l'autre, arrêt dès qu'une image passe, les planches avec la première seulement", async () => {
  const appels = [];
  const r = await choisirImageSlide({ slide: { type: "mecanisme" }, index: 2, gabarit: "science", config, recherche: { requetes: ["q"] } }, {
    sources: ["pixabay", "openverse", "unsplash"],
    chercher: async (_, o) => (appels.push([o.source, o.premiereSource]), lot(o.source, "q", 3)),
    classer: classeur({ "openverse:q:1": 8 }, []),
    relancer: async () => assert.fail("pas de nouvelles requêtes : la 2e source a suffi"),
  });
  assert.deepEqual(appels, [["pixabay", true], ["openverse", false]]);
  assert.equal(r.choisie, "openverse:q:1");
  assert.equal(r.aRevoir, null);
});

test("cascade épuisée : nouvelles requêtes, puis toutes les sources à nouveau", async () => {
  const appels = [];
  const r = await choisirImageSlide({ slide: { type: "mecanisme" }, index: 2, gabarit: "science", config: { images: { ...config.images, toursMax: 1 } }, recherche: { requetes: ["a"] } }, {
    sources: ["pixabay", "openverse"],
    chercher: async (q, o) => (appels.push(`${o.source}:${q.requetes[0]}`), lot(o.source, q.requetes[0], 2)),
    classer: classeur({}, []),
    relancer: async () => ({ requetes: ["b"], commons: [] }),
  });
  assert.deepEqual(appels, ["pixabay:a", "openverse:a", "pixabay:b", "openverse:b"]);
  assert.match(r.aRevoir, /sous le seuil/);
});
