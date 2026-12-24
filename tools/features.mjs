// Pictures of the letters of many fonts, for training. node tools/features.mjs OUT.bin font.ttf ...
import fs from "node:fs";
import { CHARS, Font, SIZE } from "../src/font.js";
const [out, ...files] = process.argv.slice(2), N = SIZE * SIZE + 4, rows = [], labels = [];
files.forEach((file, f) => {
  try {
    const font = new Font(new Uint8Array(fs.readFileSync(file)));
    const have = CHARS.filter((c) => font.nominal(c));
    if (have.length < 80) return;
    for (const c of have) { const g = font.glyph(font.nominal(c)); if (!g.empty) { rows.push(font.features(g.parts.at(-1))); labels.push([f, c.charCodeAt(0)]); } }
  } catch (e) { console.error(file, e.message); }
});
const all = new Float32Array(rows.length * N); rows.forEach((r, i) => all.set(r, i * N));
fs.writeFileSync(out, Buffer.from(all.buffer)); fs.writeFileSync(out + ".json", JSON.stringify({ N, labels, files }));
console.log(rows.length, "letters from", files.length, "fonts");
