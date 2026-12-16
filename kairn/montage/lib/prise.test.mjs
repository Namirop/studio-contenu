import assert from "node:assert/strict";
import { test } from "node:test";
import { assemblerVoix, natureDuRush } from "./prise.mjs";

const sonde = (v) => ({ streams: [{ codec_type: "video", width: 1080, height: 1920, color_transfer: "bt709", ...v }, { codec_type: "audio" }] });

test("natureDuRush : téléphone tenu droit malgré une image stockée couchée, HDR converti, horizontal signalé", () => {
  assert.deepEqual(natureDuRush(sonde({})).reserves, []);
  const tel = natureDuRush(sonde({ width: 3840, height: 2160, side_data_list: [{ rotation: -90 }], color_transfer: "arib-std-b67" }));
  assert.deepEqual([tel.largeur, tel.hauteur, tel.hdr], [2160, 3840, true]);
  assert.match(tel.filtre, /tonemap/);
  assert.match(natureDuRush(sonde({ width: 1920, height: 1080 })).reserves[0], /horizontal/);
  assert.equal(natureDuRush({ streams: [{ codec_type: "video", width: 1080, height: 1920 }] }).son, false);
});

test("assemblerVoix : chaque segment occupe exactement ses images, même trop court ou trop long", () => {
  const plein = (n) => { const b = Buffer.alloc(n * 2); for (let i = 0; i < n; i += 1) b.writeInt16LE(1000, i * 2); return b; };
  const wav = assemblerVoix([plein(1000), plein(9000)], [1, 2]);
  assert.equal(wav.length, 44 + 3 * 1600 * 2);
  const a = (i) => wav.readInt16LE(44 + i * 2);
  assert.equal(a(500), 1000);
  assert.equal(a(1300), 0); // son plus court que l'image : silence
  assert.equal(a(1600), 0); // fondu à la coupe
  assert.equal(a(3000), 1000);
});
