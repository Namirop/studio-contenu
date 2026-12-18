import assert from "node:assert/strict";
import { test } from "node:test";
import { choisirImagesB, reglagesB } from "./choix-b.mjs";
import { lireIdees, ordreIdees } from "./idees.mjs";
import { titresDuTest, verdictAveugle } from "./aveugle.mjs";
import { cadrageValide } from "./controle-rendu.mjs";

const config = { images: { noteMin: 7, premieres: { nombre: 2, candidates: 30, finalistes: 6 }, candidatesParSlide: 12, b: { tours: 2, construitesMax: 1, candidatsAveugle: 2, controles: 2 } } };
const carrousel = () => ({ sujet: "s", langue: "fr", cible: "lecteurs", slides: [
  { type: "couverture", titre: ["Pourquoi tu oublies un livre"] },
  { type: "mecanisme", numero: 1, titre: ["Tu te couches tard pour le finir."] },
  { type: "mecanisme", numero: 2, titre: ["Tu caches la colonne d'anglais."] },
  { type: "produit", titre: ["p"] },
  { type: "fin", titre: ["f"] },
] });
const photo = (d) => ({ nature: "photo", description: d, evident: "", requetes: [d], commons: [], construite: null });
const construite = (d) => ({ nature: "construite", description: d, evident: "", requetes: [], commons: [], construite: { type: "liste", titre: "t", elements: ["a"] } });

function fausses({ aveugleOk = () => true, controle = () => new Map() } = {}) {
  const appels = { aveugle: 0, controle: 0 };
  const idees = new Map([
    [0, { idees: [photo("livre"), construite("liste")], retenue: 0 }],
    [1, { idees: [photo("réveil 02:05"), photo("lampe")], retenue: 0 }],
    [2, { idees: [construite("liste masquée"), photo("cahier")], retenue: 0 }],
  ]);
  return { appels, deps: {
    idees: async () => idees,
    titresTest: (i) => ({ titres: ["a", "b"], attendu: 1 }),
    chercher: async (i, idee) => [{ id: `${idee.description}-1`, source: "pexafy" }, { id: `${idee.description}-2`, source: "pexafy" }],
    classer: async (i, cands) => ({ ordre: cands, notes: new Map(cands.map((c, k) => [c.id, { note: 8 - k, raison: "r" }])) }),
    preparerConstruite: async (i, c) => c,
    visuel: async (i, { candidate, construite: c }) => (candidate ? candidate.id : `construite-${i}`),
    aveugle: async (png) => { appels.aveugle++; return { ...verdictAveugle(aveugleOk(png) ? { titre: 1, lien: "direct", autre: null } : { titre: 2, lien: "indirect", autre: 1 }, 1) }; },
    telechargerFond: async (i, c) => {},
    rendre: async () => ["1.png", "2.png", "3.png", "4.png", "5.png"],
    controler: async () => { appels.controle++; return controle(appels.controle); },
  } };
}

test("choix b : chaque slide à image passe le test à l'aveugle ; la slide produit et la fin n'ont rien", async () => {
  const c = carrousel();
  const { deps, appels } = fausses();
  await choisirImagesB(c, { reglages: reglagesB(config), deps });
  assert.equal(c.slides[0].image.choisie, "livre-1");
  assert.equal(c.slides[2].image.construite.type, "liste");
  assert.equal(c.slides[2].image.nature, "construite");
  assert.ok(c.slides[1].image.aveugle.ok);
  assert.equal(c.slides[3].image, undefined);
  assert.equal(appels.aveugle, 3);
  assert.equal(appels.controle, 1);
});

test("choix b : une photo refusée à l'aveugle cède à la suivante, puis à l'idée suivante, puis au repli construit", async () => {
  const c = carrousel();
  const { deps } = fausses({ aveugleOk: (png) => png === "lampe-2" || png.startsWith("construite") });
  await choisirImagesB(c, { reglages: reglagesB(config), deps });
  assert.equal(c.slides[1].image.choisie, "lampe-2");
  assert.equal(c.slides[1].image.idee, "lampe");
  // Couverture : les deux photos de l'idée « livre » échouent, le second tour prend l'image construite.
  assert.equal(c.slides[0].image.nature, "construite");
});

test("choix b : rien ne passe, la slide est « à revoir » et garde la meilleure photo notée", async () => {
  const c = carrousel();
  const { deps } = fausses({ aveugleOk: () => false });
  await choisirImagesB(c, { reglages: reglagesB(config), deps });
  assert.match(c.slides[1].image.aRevoir, /test à l'aveugle/);
  assert.equal(c.slides[1].image.choisie, "réveil 02:05-1");
});

test("choix b : le contrôle du rendu recadre, remplace, puis marque « à revoir » ce qui reste mauvais", async () => {
  const c = carrousel();
  const { deps, appels } = fausses({ controle: (n) => new Map(n === 1
    ? [[0, { verdict: "recadrer", cadrage: "50% 20%", raison: "coupé" }], [1, { verdict: "remplacer", cadrage: null, raison: "confus" }]]
    : [[1, { verdict: "remplacer", cadrage: null, raison: "encore confus" }]]) });
  await choisirImagesB(c, { reglages: reglagesB(config), deps });
  assert.equal(c.slides[0].image.cadrage, "50% 20%");
  assert.equal(c.slides[1].image.choisie, "lampe-1"); // l'idée « réveil » refusée ne revient pas
  assert.match(c.slides[1].image.aRevoir, /contrôle du rendu : encore confus/);
  assert.equal(appels.controle, 2);
});

test("test à l'aveugle : seule une réponse juste, au lien direct et sans hésitation passe", () => {
  assert.ok(verdictAveugle({ titre: 2, lien: "direct", autre: null }, 2).ok);
  assert.ok(!verdictAveugle({ titre: 2, lien: "indirect", autre: null }, 2).ok);
  assert.ok(!verdictAveugle({ titre: 2, lien: "direct", autre: 3 }, 2).ok);
  assert.ok(!verdictAveugle({ titre: 1, lien: "direct", autre: null }, 2).ok);
  assert.ok(!verdictAveugle({ titre: null, lien: "aucun", autre: null }, 2).ok);
});

test("test à l'aveugle : mécanisme contre les autres mécanismes, couverture contre les couvertures d'autres cibles", () => {
  const c = carrousel();
  const m = titresDuTest(c, 1);
  assert.deepEqual([...m.titres].sort(), ["Tu caches la colonne d'anglais.", "Tu te couches tard pour le finir."]);
  assert.equal(m.titres[m.attendu - 1], "Tu te couches tard pour le finir.");
  const cv = titresDuTest(c, 0, ["4 façons d'utiliser l'IA sans rien apprendre", "Pourquoi tu oublies l'anglais"]);
  assert.equal(cv.titres.length, 3);
  assert.equal(cv.titres[cv.attendu - 1], "Pourquoi tu oublies un livre");
  assert.equal(JSON.stringify(titresDuTest(c, 1)), JSON.stringify(m), "même ordre d'un test à l'autre");
});

test("idées : natures et types vérifiés, la retenue en tête, slides sans image ignorées", () => {
  const c = carrousel();
  const r = lireIdees({ slides: [
    { slide: 2, retenue: 2, pourquoi: "", idees: [photo("a"), { ...construite("x"), construite: { type: "logo" } }, photo("b")] },
    { slide: 4, retenue: 0, pourquoi: "", idees: [photo("produit")] },
  ] }, c);
  assert.equal(r.size, 1);
  const e = r.get(1);
  assert.equal(e.idees.length, 2);
  assert.deepEqual(ordreIdees(e).map((x) => x.description), ["b", "a"]);
});

test("contrôle : un cadrage n'est accepté qu'en deux pourcentages", () => {
  assert.ok(cadrageValide("50% 20%"));
  assert.ok(!cadrageValide("top"));
  assert.ok(!cadrageValide("url(x)"));
});

test("choix b : une relance d'idées qui connaît les refus quand aucune idée ne passe", async () => {
  const c = carrousel();
  const { deps } = fausses({ aveugleOk: (png) => png.startsWith("agenda") });
  let exclues = null;
  const relancees = [];
  deps.relancerIdees = async (i, ex) => { relancees.push(i); if (i === 1) exclues = ex; return new Map([[i, { idees: [photo("agenda")], retenue: 0 }]]); };
  await choisirImagesB(c, { reglages: reglagesB(config), deps });
  assert.match(c.slides[1].image.choisie, /^agenda-/); // la couverture a pris agenda-1, exclue ensuite
  assert.ok(exclues.some((e) => /réveil 02:05/.test(e)));
  assert.deepEqual(relancees, [0, 1, 2]); // toutes les slides ont droit à la relance
});

test("idées : une image construite au texte hors registre (emoji, « truc », tiret) est écartée", async () => {
  const { defautsConstruite } = await import("./idees.mjs");
  assert.deepEqual(defautsConstruite({ type: "conversation", messages: [{ de: "toi", texte: "312 jours d'affilée" }] }), []);
  assert.ok(defautsConstruite({ type: "conversation", messages: [{ de: "autre", texte: "Dis-moi un truc en anglais" }] }).length);
  assert.ok(defautsConstruite({ type: "liste", titre: "Série 💪", elements: ["a"] }).includes("emoji"));
  assert.ok(defautsConstruite({ type: "libre", html: "<div>Avant — après</div>" }).length);
});

test("choix b : le plafond d'images construites tient aussi au repli et à la relance", async () => {
  const c = carrousel();
  c.slides.splice(3, 0, { type: "mecanisme", numero: 3, titre: ["t3"] }, { type: "mecanisme", numero: 4, titre: ["t4"] });
  const { deps } = fausses({ aveugleOk: (png) => png.startsWith("construite") });
  const idees = new Map([0, 1, 2, 3, 4].map((i) => [i, { idees: [photo(`p${i}`), construite(`c${i}`)], retenue: 0 }]));
  deps.idees = async () => idees;
  deps.relancerIdees = async (i) => new Map([[i, { idees: [construite(`r${i}`)], retenue: 0 }]]);
  await choisirImagesB(c, { reglages: { ...reglagesB(config), construitesMax: 3, memeTypeMax: 5 }, deps });
  assert.equal(c.slides.filter((s) => s.image?.construite).length, 3);
  const types = await (async () => { const c2 = carrousel(); const f = fausses({ aveugleOk: (png) => png.startsWith("construite") }); f.deps.idees = async () => new Map([0, 1, 2].map((i) => [i, { idees: [construite(`c${i}`)], retenue: 0 }])); await choisirImagesB(c2, { reglages: { ...reglagesB(config), construitesMax: 3, memeTypeMax: 2 }, deps: f.deps }); return c2.slides.filter((s) => s.image?.construite).length; })();
  assert.equal(types, 2, "pas plus de deux listes");
});

test("choix b : jamais deux images construites de suite", async () => {
  const c = carrousel();
  const { deps } = fausses();
  deps.idees = async () => new Map([0, 1, 2].map((i) => [i, { idees: [construite(`c${i}`), photo(`p${i}`)], retenue: 0 }]));
  await choisirImagesB(c, { reglages: { ...reglagesB(config), construitesMax: 3, memeTypeMax: 3 }, deps });
  assert.deepEqual(c.slides.slice(0, 3).map((s) => s.image.nature), ["construite", "photo", "construite"]);
});
