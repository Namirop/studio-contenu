import assert from "node:assert/strict";
import { test } from "node:test";

import { creerBudget } from "./budget-veille.mjs";
import { tiktok } from "./sources/tiktok.mjs";

const config = { tiktok: { commentairesParVideo: 15 }, couts: { apifyTiktok: { commentaire: 0.0005, commentaireSecours: 0.00125 } } };
const gagnants = ["1", "2", "3"].map((id) => ({ representante: { id, lien: `https://www.tiktok.com/@a/video/${id}` } }));
const item = (id, n) => ({ cid: `${id}-${n}`, text: `bien ${n}`, videoWebUrl: `https://www.tiktok.com/@a/video/${id}`, diggCount: n });

/** Apify simulé : `runs(actor, entree)` rend { statut, items, lent } ; un run lent ne finit que si on l'arrête. */
function simuler(runs) {
  const vus = { lances: [], arretes: [] };
  const par = {};
  const avant = globalThis.fetch;
  globalThis.fetch = async (url, o = {}) => {
    const rep = (data) => ({ ok: true, status: 200, json: async () => data });
    const lance = String(url).match(/\/acts\/([^/]+)\/runs/);
    if (lance) {
      const entree = JSON.parse(o.body);
      const id = `r${vus.lances.length}`;
      par[id] = { ...runs(lance[1], entree) };
      vus.lances.push({ actor: lance[1], urls: entree.postURLs.length, parPost: entree.commentsPerPost, plafond: Number(new URL(url).searchParams.get("maxTotalChargeUsd")) });
      return rep({ data: { id, defaultDatasetId: id, status: par[id].lent ? "RUNNING" : "SUCCEEDED" } });
    }
    const id = String(url).match(/\/(?:actor-runs|datasets)\/(r\d+)/)[1];
    if (/\/abort$/.test(url)) { vus.arretes.push(id); par[id].lent = false; par[id].statut = "ABORTED"; return rep({}); }
    if (/datasets/.test(url)) return rep(par[id].items);
    return rep({ data: { id, defaultDatasetId: id, status: par[id].lent ? "RUNNING" : par[id].statut ?? "SUCCEEDED" } });
  };
  return { vus, rendre: () => { globalThis.fetch = avant; } };
}

const collecter = (budget, o) => tiktok.commentaires({ gagnants, config, cles: { apify: "x" }, budget, ...o });

test("commentaires : le premier actor est coupé au délai, ce qu'il a rendu est gardé, le reste passe au secours", async () => {
  const s = simuler((actor, { postURLs }) => (actor.startsWith("scrapeforge") ? { lent: true, items: [item("1", 1)] } : { items: postURLs.map((u) => item(u.match(/\d+$/)[0], 2)) }));
  try {
    const budget = creerBudget(1);
    const r = await collecter(budget, { delaiPremierMs: 200 });
    assert.deepEqual([...r].map(([id, l]) => [id, l.length]), [["1", 1], ["2", 1], ["3", 1]]);
    assert.deepEqual(s.vus.arretes, ["r0"]);
    assert.deepEqual(s.vus.lances.map((l) => [l.actor.split("~")[0], l.urls]), [["scrapeforge", 3], ["clockworks", 2]]);
    assert.ok(Math.abs(budget.total() - (0.0005 + 2 * 0.00125)) < 1e-9);
  } finally { s.rendre(); }
});

test("commentaires : ordre réglable, et un budget court donne moins de commentaires par post plutôt qu'aucun", async () => {
  const s = simuler((_actor, { postURLs }) => ({ items: postURLs.map((u) => item(u.match(/\d+$/)[0], 1)) }));
  try {
    await collecter(creerBudget(0.02), { ordre: ["clockworks", "scrapeforge"], delaiPremierMs: 60_000 });
    assert.deepEqual(s.vus.lances, [{ actor: "clockworks~tiktok-comments-scraper", urls: 3, parPost: 5, plafond: 0.5 }]);
    const rien = await collecter(creerBudget(0.001), {});
    assert.deepEqual([...rien.values()], [[], [], []]);
    assert.equal(s.vus.lances.length, 1);
  } finally { s.rendre(); }
});
