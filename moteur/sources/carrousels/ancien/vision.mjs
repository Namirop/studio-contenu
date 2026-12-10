// Lecture des slides par vision (OpenRouter). node vision.mjs <modele> [--ids id1,id2] [--max N]
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { z } from "zod";
import { appelerModele } from "../../moteur/lib/openrouter.mjs";
import { CLE_OR, PLAFOND_OR, lireOR, ajouterOR, lireJson, ecrireJson, join, existsSync, ICI } from "./commun.mjs";

const args = process.argv.slice(2);
const modele = args[0];
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const ids = opt("--ids")?.split(",");
const max = Number(opt("--max") ?? 1e9);
const sortieDir = join(ICI, "vision", opt("--dossier") ?? "lecture");

const ROLES = ["hook", "promesse_suite", "liste_item", "explication", "exemple", "histoire", "transition", "recap", "question_lecteur", "cta_commentaire", "cta_app", "cta_suivre_sauver", "conclusion", "autre"];
const FORMATS = ["liste_conseils", "habitudes", "tier_list", "mythes_vs_realite", "pov", "avant_apres", "choses_que_personne_ne_dit", "recit_personnel", "explication_science", "comparaison", "quiz_test", "citation_reflexion", "guide_etapes", "classement_top", "signes_que", "promo_app", "meme_humour", "autre"];
const Schema = z.object({
  langue: z.string(),
  sujet: z.string(),
  format: z.enum(FORMATS),
  format_detail: z.string(),
  style_visuel: z.string(),
  slides: z.array(z.object({
    n: z.number().int(),
    texte: z.string(),
    role: z.enum(ROLES),
    visuel: z.string(),
  })),
  derniere_slide_cta: z.boolean(),
  cta_detail: z.string(),
  app_mentionnee: z.string(),
});

const consigne = `Tu lis un carrousel TikTok (photo mode), slides fournies dans l'ordre. Réponds en JSON.
- slides : une entrée par image, dans l'ordre (n = 1, 2, …). "texte" = le texte écrit sur la slide, recopié mot pour mot dans sa langue d'origine (retours à la ligne remplacés par " / "), sans rien inventer ; "" si aucun texte. "role" = rôle de la slide. "visuel" = 3 à 10 mots en français (ex. "photo plein cadre + texte blanc", "page blanche, titre rouge, gravure", "capture d'app", "tableau tier list").
- sujet : le sujet du carrousel en une phrase courte en français.
- format : la mécanique du carrousel ; format_detail : 1 phrase en français qui précise (ex. "liste de 5 habitudes, une par slide, chaque slide = titre + explication").
- style_visuel : 1 phrase en français sur la direction artistique d'ensemble.
- derniere_slide_cta : true si la dernière slide contient une question au lecteur ou un appel à l'action (commenter, suivre, sauver, télécharger une app, lien en bio…). cta_detail : ce CTA recopié ou résumé, "" sinon.
- app_mentionnee : nom de toute app/produit mis en avant dans les slides, "" sinon.
N'invente rien qui n'est pas visible.`;

const ffmpeg = (f) => execFileSync("ffmpeg", ["-v", "error", "-i", f, "-vf", "scale='min(720,iw)':-2", "-q:v", "5", "-f", "image2pipe", "-vcodec", "mjpeg", "-"], { maxBuffer: 20e6 });

const stats = lireJson(join(ICI, "stats.json"));
let cibles = stats.posts.filter((p) => p.carrousel && p.nSlides > 0);
if (ids) cibles = cibles.filter((p) => ids.includes(p.id));
cibles = cibles.filter((p) => !existsSync(join(sortieDir, `${p.id}.json`))).slice(0, max);
console.error(`${cibles.length} carrousels à lire avec ${modele}, OpenRouter déjà ${lireOR().total.toFixed(4)} $`);

let fait = 0;
const file = [...cibles];
await Promise.all(Array.from({ length: Number(process.env.CONC ?? 4) }, async () => {
  while (file.length) {
    const p = file.shift();
    if (lireOR().total > PLAFOND_OR - 0.05) { console.error("plafond OpenRouter proche, arrêt"); file.length = 0; return; }
    const dir = join(ICI, "images", p.compte, p.id);
    const imgs = readdirSync(dir).filter((f) => /^\d+\.jpg$/.test(f)).sort().slice(0, 20);
    const contenu = [{ type: "text", text: consigne + `\nLégende du post : ${p.legende.slice(0, 400)}` }];
    for (const f of imgs) contenu.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${ffmpeg(join(dir, f)).toString("base64")}` } });
    try {
      const r = await appelerModele({ cle: CLE_OR, modele, messages: [{ role: "user", content: contenu }], schema: Schema, maxSortie: 4000, retryFormat: 1, flex: modele.startsWith("google/") });
      const total = ajouterOR(r.coutUsd);
      ecrireJson(join(sortieDir, `${p.id}.json`), { compte: p.compte, id: p.id, modele: r.modele, coutUsd: r.coutUsd, ...r.valeur });
      fait++;
      if (fait % 10 === 0 || cibles.length < 10) console.error(`${fait}/${cibles.length} ${p.compte}/${p.id} ${r.coutUsd?.toFixed(5)} $ (cumul ${total.toFixed(4)} $)`);
    } catch (e) {
      ajouterOR(e.coutUsd ?? 0);
      console.error(`échec ${p.compte}/${p.id} : ${e.message.slice(0, 200)}`);
    }
  }
}));
console.error(`fini : ${fait} lus, OpenRouter ${lireOR().total.toFixed(4)} $`);
