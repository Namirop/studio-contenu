import assert from "node:assert/strict";
import { test } from "node:test";
import { lignesCredits, poserCredits } from "./credits.mjs";
import { lireLangue } from "./langue.mjs";

const fr = lireLangue(null, "fr");
const en = lireLangue(null, "en");
const photo = (id, source, auteur, licence) => ({ image: { choisie: id, candidates: [{ id, source, auteur, licence }] } });
const carrousel = { slides: [
  photo("u1", "unsplash", "Annie Spratt"),
  photo("u2", "unsplash", "Carl Beech"),
  { image: { construite: { type: "liste" }, choisie: "u3", candidates: [{ id: "u3", source: "unsplash", auteur: "Caché" }] } },
  photo("c1", "commons", "Jean Dupont", "CC BY 4.0"),
  photo("u4", "unsplash", "Annie Spratt"),
] };

test("crédits : seules les images CC BY sont créditées, ni les photos Unsplash ni les images construites", () => {
  assert.deepEqual(lignesCredits(carrousel, fr), ["Illustrations : Jean Dupont (CC BY 4.0), via Wikimedia Commons."]);
  assert.deepEqual(lignesCredits({ slides: [carrousel.slides[0]] }, en), []);
});

test("crédits : posés avant les hashtags, remplacés au rendu suivant ; une ancienne ligne Unsplash est retirée", () => {
  const d1 = poserCredits("Question ?\n\nMoi, une réponse.\n\nPhotos : Annie Spratt sur Unsplash.\n\n#lecture #livres", lignesCredits(carrousel, fr), fr);
  assert.match(d1, /Moi, une réponse\.\n\nIllustrations : .*\n\n#lecture #livres$/);
  assert.doesNotMatch(d1, /Unsplash/);
  assert.doesNotMatch(poserCredits(d1, [], fr), /Illustrations/);
});
