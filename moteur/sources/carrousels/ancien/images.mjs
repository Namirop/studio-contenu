// Télécharge les slides (et la couverture des vidéos) de posts.json → images/<compte>/<postId>/NN.jpg
import { existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { lireJson, join, ICI } from "./commun.mjs";
const posts = lireJson(join(ICI, "posts.json"), []);
const taches = [];
for (const p of posts) {
  const dir = join(ICI, "images", p.authorMeta.name, p.id);
  const liens = p.isSlideshow ? (p.slideshowImageLinks ?? []).map((l) => l.downloadLink ?? l.tiktokLink) : [];
  liens.forEach((u, i) => taches.push({ u, f: join(dir, `${String(i + 1).padStart(2, "0")}.jpg`) }));
  const cover = p.videoMeta?.coverUrl ?? p.videoMeta?.originalCoverUrl;
  if (cover) taches.push({ u: cover, f: join(dir, "cover.jpg") });
}
let ok = 0, ko = 0, deja = 0;
const file = taches.filter((t) => { if (existsSync(t.f) && statSync(t.f).size > 1000) { deja++; return false; } return true; });
await Promise.all(Array.from({ length: 8 }, async () => {
  while (file.length) {
    const t = file.shift();
    try {
      const r = await fetch(t.u, { headers: { "User-Agent": "Mozilla/5.0", Referer: "https://www.tiktok.com/" } });
      if (!r.ok) throw new Error(r.status);
      mkdirSync(join(t.f, ".."), { recursive: true });
      writeFileSync(t.f, Buffer.from(await r.arrayBuffer()));
      ok++;
    } catch (e) { ko++; console.error("échec", t.f, e.message); }
  }
}));
console.log({ total: taches.length, ok, ko, deja });
