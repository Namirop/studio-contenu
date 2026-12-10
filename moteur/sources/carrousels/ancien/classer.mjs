// Classement des commentaires par post (OpenRouter, gemini-flash) → commentaires/<id>.json
import { readdirSync } from "node:fs";
import { z } from "zod";
import { appelerModele } from "../../moteur/lib/openrouter.mjs";
import { CLE_OR, PLAFOND_OR, lireOR, ajouterOR, lireJson, ecrireJson, join, existsSync, ICI } from "./commun.mjs";
const MODELE = process.argv[2] ?? "google/gemini-3.7-flash";
const CATS = ["question_contenu", "demande_source", "desaccord", "temoignage_perso", "tag_ami", "demande_suite", "reponse_legende", "question_app", "reponse_mot_cle", "ajout_info", "blague", "compliment", "spam_promo", "autre"];
const Schema = z.object({ commentaires: z.array(z.object({ i: z.number().int(), categorie: z.enum(CATS) })) });
const consigne = `Tu classes des commentaires TikTok d'un carrousel. Pour chaque commentaire (identifié par i), une seule catégorie :
- question_contenu : question sur le contenu (comment faire, pourquoi, précision demandée)
- demande_source : demande de source, d'étude, de preuve, ou de lien vers une ressource citée
- desaccord : conteste, corrige ou nuance le contenu
- temoignage_perso : raconte son expérience, se reconnaît ("this is me", "I do this")
- tag_ami : mentionne un ami (@quelqu'un) pour lui montrer
- demande_suite : demande une partie 2 / plus de contenu
- reponse_legende : répond à la question posée dans la légende ou sur une slide (ex. "lequel tu commences ?" → "number 3")
- question_app : demande quelle app / quel outil / le nom d'un produit, ou demande le lien
- reponse_mot_cle : commente le mot-clé demandé par le créateur (ex. "comment GUIDE")
- ajout_info : ajoute une ressource, un conseil ou une recommandation (sans contester)
- blague : humour, meme, ironie
- compliment : merci, "so good", "saving this"
- spam_promo : autopromo, spam, sans rapport
- autre
Le contexte du post t'aide à juger. Réponds en JSON.`;
const posts = lireJson(join(ICI, "posts.json"));
const choix = lireJson(join(ICI, "selection-commentaires.json"));
const brut = readdirSync(join(ICI, "brut")).filter((f) => f.startsWith("commentaires-")).flatMap((f) => lireJson(join(ICI, "brut", f)));
const parPost = {};
for (const c of brut) (parPost[String(c.videoId)] ??= new Map()).set(c.commentId, c);
let fait = 0;
const file = choix.filter((p) => parPost[p.id]?.size && !existsSync(join(ICI, "commentaires", `${p.id}.json`)));
console.error(`${file.length} posts à classer`);
await Promise.all(Array.from({ length: 4 }, async () => {
  while (file.length) {
    const p = file.shift();
    if (lireOR().total > PLAFOND_OR - 0.05) { console.error("plafond OpenRouter proche"); file.length = 0; return; }
    const post = posts.find((x) => x.id === p.id);
    const vis = lireJson(join(ICI, "vision", "lecture", `${p.id}.json`), null);
    const coms = [...parPost[p.id].values()].sort((a, b) => b.diggCount - a.diggCount).slice(0, 30);
    const ctx = `Compte : ${p.compte}. Légende : ${post.text.slice(0, 300)}\nTexte des slides : ${vis ? vis.slides.map((s) => `[${s.n}] ${s.texte}`).join(" | ").slice(0, 2500) : "(non lu)"}`;
    const liste = coms.map((c, i) => `${i}. ${c.text.replace(/\s+/g, " ").slice(0, 300)}`).join("\n");
    try {
      const r = await appelerModele({ cle: CLE_OR, modele: MODELE, flex: true, messages: [{ role: "user", content: `${consigne}\n\n${ctx}\n\nCommentaires :\n${liste}` }], schema: Schema, maxSortie: 12000, retryFormat: 1, reasoning: MODELE.startsWith("google/") });
      ajouterOR(r.coutUsd);
      const cat = new Map(r.valeur.commentaires.map((x) => [x.i, x.categorie]));
      const sortie = coms.map((c, i) => {
        const repCreateur = (c.replies ?? []).filter((x) => x.user?.uniqueId === p.compte).map((x) => x.text);
        return {
          texte: c.text.replace(/@[\w.]+/g, "@…"), likes: c.diggCount, reponses: c.replyCount ?? 0,
          categorie: cat.get(i) ?? "autre", parCreateur: c.user?.uniqueId === p.compte,
          reponseCreateur: repCreateur.map((t) => t.replace(/@[\w.]+/g, "@…")), date: c.createTimeISO,
        };
      });
      ecrireJson(join(ICI, "commentaires", `${p.id}.json`), { compte: p.compte, id: p.id, categorieSelection: p.categorie, coutUsd: r.coutUsd, commentaires: sortie });
      fait++;
    } catch (e) { ajouterOR(e.coutUsd ?? 0); console.error("échec", p.id, e.message.slice(0, 200)); }
  }
}));
console.error(`fini ${fait}, OpenRouter ${lireOR().total.toFixed(4)} $`);
