import assert from "node:assert/strict";
import { test } from "node:test";

import { estDue } from "./historique.mjs";
import { verifierCitations } from "./paroles.mjs";
import { cleGroupe, filtrerAnnonceurs, regrouper } from "./pubs.mjs";
import { classerParLikes, depuisCommentaire, depuisTiktok, mediane, passeFiltreGrossier } from "./sources/tiktok.mjs";

const AUJOURDHUI = new Date("2026-09-24T12:00:00Z");
const S = {
  vuesParAbonne: 3, petitCompteAbonnes: 5000, vuesPetitCompte: 50000,
  ratioLikesGagnant: 10, ratioLikesEcarte: 3, multiplicateurMediane: 5,
};

const item = (champs = {}) => ({
  id: "7680554040870194464",
  text: "Ma méthode de révision pour avoir 18 de moyenne",
  createTimeISO: "2026-09-01T10:00:00.000Z",
  webVideoUrl: "https://www.tiktok.com/@farida_autrice/video/7680554040870194464",
  playCount: 31900, diggCount: 3723, collectCount: 2674, shareCount: 400, commentCount: 90,
  authorMeta: { id: "42", name: "farida_autrice", fans: 1320, heart: 19232, video: 38 },
  videoMeta: { duration: 134.4, coverUrl: "https://c/cover.jpg" },
  isSlideshow: false,
  ...champs,
});

test("vidéo TikTok → format commun, avec ses métriques", () => {
  const c = depuisTiktok(item(), "FR", AUJOURDHUI);
  assert.equal(c.source, "tiktok_organique");
  assert.equal(c.annonceur, "@farida_autrice");
  assert.equal(c.format, "video");
  assert.equal(c.jours, 23);
  assert.equal(c.metriques.enregistrements, 2674);
  assert.equal(c.metriques.likesCreateur, 19232);
});

test("carrousel TikTok : format et liens des images", () => {
  const c = depuisTiktok(
    item({ isSlideshow: true, slideshowImageLinks: [{ tiktokLink: "t1", downloadLink: "d1" }, { tiktokLink: "t2", downloadLink: "" }] }),
    "FR",
    AUJOURDHUI,
  );
  assert.equal(c.format, "carrousel");
  assert.deepEqual(c.images, ["d1", "t2"]);
});

test("filtre grossier : vues face aux abonnés, ou petit compte très vu", () => {
  assert.equal(passeFiltreGrossier({ vues: 31900, abonnes: 1320 }, S), true);
  assert.equal(passeFiltreGrossier({ vues: 10_917_746, abonnes: 4_500_000 }, S), false);
  assert.equal(passeFiltreGrossier({ vues: 60000, abonnes: 30000 }, S), false);
  assert.equal(passeFiltreGrossier({ vues: 60000, abonnes: 4000 }, S), true);
});

test("likes face à la moyenne du créateur : gagnante, écartée, ou médiane nécessaire", () => {
  // 3 723 likes pour une moyenne de 506 : 7,4 fois, entre les deux seuils.
  assert.equal(classerParLikes({ likes: 3723, likesCreateur: 19232, videosCreateur: 38 }, S).verdict, "mediane");
  assert.equal(classerParLikes({ likes: 19018, likesCreateur: 56500, videosCreateur: 38 }, S).verdict, "gagnante");
  assert.equal(classerParLikes({ likes: 1197, likesCreateur: 19000, videosCreateur: 38 }, S).verdict, "ecartee");
  // Sans stats du créateur, on ne peut pas trancher sans médiane.
  assert.equal(classerParLikes({ likes: 100, likesCreateur: 0, videosCreateur: 0 }, S).verdict, "mediane");
});

test("médiane des vues", () => {
  assert.equal(mediane([723, 761, 833, 1035, 1056, 1535, 1581, 3123, 27700]), 1056);
  assert.equal(mediane([10, 20, 30, 40]), 25);
  assert.equal(mediane([]), null);
});

test("deux vidéos d'un créateur à la même légende restent deux gagnantes possibles", () => {
  const a = depuisTiktok(item({ id: "1", text: "#revision #bac" }), "FR", AUJOURDHUI);
  const b = depuisTiktok(item({ id: "2", text: "#revision #bac" }), "FR", AUJOURDHUI);
  assert.notEqual(cleGroupe(a), cleGroupe(b));
  assert.equal(regrouper([a, b]).length, 2);
});

test("les contenus trouvés par hashtag ne sont pas filtrés comme des annonceurs", () => {
  const c = { ...depuisTiktok(item(), "FR", AUJOURDHUI), origine: "hashtag" };
  assert.equal(filtrerAnnonceurs([c], [{ nom: "Speechify", pageId: "1" }]).length, 1);
});

test("commentaire → forme commune, quel que soit l'actor (scrapeforge ou clockworks)", () => {
  const sf = depuisCommentaire({
    commentId: "111", text: "je retiens rien", diggCount: 42, replyCount: 3, replies: [{ commentId: "999" }],
    createTime: 1785823313, videoId: "7653062748493925665",
    videoUrl: "https://www.tiktok.com/@robin.stud/video/7653062748493925665",
  });
  assert.equal(sf.cid, "111");
  assert.equal(sf.diggCount, 42);
  assert.equal(sf.videoId, "7653062748493925665");
  assert.equal(sf.createTimeISO, "2026-08-04T06:01:53.000Z");
  assert.equal(sf.replyCount, 3);

  // clockworks : cid + URL du post (l'id se déduit de l'URL), déjà en ISO.
  const cw = depuisCommentaire({
    cid: "222", text: "c'est quoi l'appli ?", diggCount: 7,
    createTimeISO: "2026-09-01T10:00:00.000Z",
    videoWebUrl: "https://www.tiktok.com/@robin.stud/video/7653062748493925665",
  });
  assert.equal(cw.cid, "222");
  assert.equal(cw.videoId, "7653062748493925665");
  assert.equal(cw.replyCount, 0);
  assert.deepEqual(cw.replies, []);
});

test("paroles : seules les citations mot pour mot survivent", () => {
  const commentaires = [
    { text: "J'ai tout révisé la veille et le jour J j'avais tout oublié 😭" },
    { text: "c'est quoi l'appli que tu utilises ?" },
  ];
  const r = verifierCitations(
    {
      douleurs: [{ citation: "le jour J j'avais tout oublié" }, { citation: "j'oublie toujours tout" }],
      abandons: [{ citation: "J'ai tout révisé la veille", solution: "bachotage", raison: "oubli" }],
      questions: [{ citation: "c'est quoi l'appli que tu utilises ?" }],
    },
    commentaires,
  );
  assert.deepEqual(r.douleurs.map((d) => d.citation), ["le jour J j'avais tout oublié"]);
  assert.equal(r.abandons.length, 1);
  assert.equal(r.questions.length, 1);
});

test("fréquence : une source se collecte à son rythme, à un jour près", () => {
  assert.equal(estDue(null, 7, "2026-10-01"), true);
  assert.equal(estDue("2026-09-24", 14, "2026-10-01"), false);
  assert.equal(estDue("2026-09-24", 14, "2026-10-07"), true);
  assert.equal(estDue("2026-09-24", 7, "2026-09-30"), true);
  assert.equal(estDue("2026-09-24", 7, "2026-09-29"), false);
});

test("classement : la marge au-dessus du seuil de chaque base, pas le chiffre brut", async () => {
  const { margeAuSeuil } = await import("./sources/tiktok.mjs");
  const likes = { base: "likes", multiplicateur: 12 };
  const vues = { base: "mediane", multiplicateur: 7 };
  // ×12 likes (seuil 10) est à peine gagnante ; ×7 vues (seuil 5) l'est plus nettement.
  assert.ok(margeAuSeuil(vues, S) > margeAuSeuil(likes, S));
  assert.equal(margeAuSeuil({ base: "likes", multiplicateur: 20 }, S), margeAuSeuil({ base: "mediane", multiplicateur: 10 }, S));
});

test("planifier : un compte suivi est relevé sur le nombre que donne le registre des vus", async () => {
  const { tiktok: source } = await import("./sources/tiktok.mjs");
  const config = {
    tiktok: { pays: "FR", motsCles: [], hashtags: [], comptes: ["neuf", "connu"], videosParHashtag: 5, videosParCompte: 10, videosParMotCle: 5, videosParMotCleSpecifique: {}, budgetSondeUsd: 0, sondeVideos: 10 },
    exploration: {}, couts: { apifyTiktok: { clockworks: { parVideo: 0.0037, parRun: 0.001 } } },
  };
  const motsCles = { planifier: () => ({ sondes: [], normaux: [] }) };
  const [plan] = source.planifier({ config, motsCles, nombreCompte: (c) => (c === "neuf" ? 30 : 10) });
  assert.deepEqual(plan.recherches.map((r) => [r.valeur, r.limite]), [["neuf", 30], ["connu", 10]]);
  const [sansRegistre] = source.planifier({ config, motsCles });
  assert.deepEqual(sansRegistre.recherches.map((r) => r.limite), [10, 10]);
});
