// One font under test: letters to glyphs, glyphs to pictures.
import * as hb from "../vendor/index.mjs";
import { alike, bounds, fill, segments } from "./raster.js";

export const CHARS = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i));
export const SIZE = 28;

export class Font {
  constructor(bytes) {
    this.face = new hb.Face(new hb.Blob(bytes));
    this.font = new hb.Font(this.face);
    this.em = this.face.upem;
    this.layers = this.face.hasColorLayers();
    this.cache = new Map();
    this.nominals = new Map();
    this.made = new Map();
  }
  setAxis(tag, value) {
    this.font.setVariations(tag ? [new hb.Variation(tag, value)] : []);
    this.cache.clear();
  }
  nominal(char) {
    if (!this.nominals.has(char)) {
      let id = this.font.nominalGlyph(char.codePointAt(0)) ?? 0;
      if (id && char.trim() && this.glyph(id).empty) { const alone = this.shape(char); if (alone.length === 1) id = alone[0].id; } // some fonts start from an empty shape
      this.nominals.set(char, id);
    }
    return this.nominals.get(char);
  }
  /** The glyphs a character is normally made of. Some fonts build a letter from parts, such as a dotless i and a dot. */
  alone(char) {
    if (!this.made.has(char)) {
      const id = this.nominal(char);
      this.made.set(char, id && char.trim() && this.glyph(id).empty ? this.shape(char) : [{ id, x: 0, y: 0, step: this.glyph(id).wide }]);
    }
    return this.made.get(char);
  }
  has(text) { return [...text].every((c) => this.nominal(c)); }
  shape(text) {
    const buffer = new hb.Buffer();
    buffer.addText(text);
    buffer.guessSegmentProperties();
    hb.shape(this.font, buffer);
    const at = buffer.getGlyphPositions();
    return buffer.getGlyphInfos().map((g, i) => ({ id: g.codepoint, at: g.cluster, x: at[i].xOffset, y: at[i].yOffset, step: at[i].xAdvance }));
  }
  /** Outline and picture of one glyph. `parts` has one entry per colour layer. */
  glyph(id) {
    let g = this.cache.get(id);
    if (g) return g;
    let ids = [id];
    if (this.layers) { const l = this.face.getGlyphColorLayers(id); if (l.length) ids = l.map((x) => x.glyph); }
    const parts = ids.map((i) => this.outline(i)).filter((p) => p.box);
    g = { id, parts, coloured: ids.length > 1 || ids[0] !== id, empty: !parts.length, wide: this.font.glyphHAdvance(id) };
    this.cache.set(id, g);
    return g;
  }
  outline(id) {
    return this.part(segments(this.font.glyphToJson(id)));
  }
  part(segs) {
    const box = bounds(segs), part = { segs, box, key: "" };
    if (box) { // the key ignores where the shape sits from left to right
      let a = 7, b = 11;
      for (let i = 0; i < segs.length; i++) { const n = Math.round(i & 1 ? segs[i] : segs[i] - box.x0); a = (Math.imul(a, 31) + n) | 0; b = (Math.imul(b, 131) ^ n) | 0; }
      part.key = segs.length + ":" + a + ":" + b;
    }
    return part;
  }
  /** Splits a picture of a whole word into its letters: shapes that share the same columns belong together. */
  split(part) {
    const { segs } = part, starts = [...new Set(segs.starts ?? [])].filter((i) => i < segs.length), pieces = [];
    starts.forEach((from, i) => { const s = segs.slice(from, starts[i + 1]), b = bounds(s); if (b) pieces.push({ s, ...b }); });
    pieces.sort((a, b) => a.x0 - b.x0);
    const groups = [];
    for (const p of pieces) {
      const g = groups.at(-1), shared = g ? Math.min(g.x1, p.x1) - p.x0 : 0;
      if (g && shared > 0.35 * Math.min(p.x1 - p.x0, g.x1 - g.x0)) { g.s.push(...p.s); g.x1 = Math.max(g.x1, p.x1); } else groups.push({ s: [...p.s], x1: p.x1, x0: p.x0 });
    }
    return groups.map((g) => this.part(g.s));
  }
  /** What the letter reader looks at: the shape, centred, plus its height and position on the line. */
  features(part) {
    const { box, segs } = part, w = box.x1 - box.x0, h = box.y1 - box.y0, side = Math.max(w, h) * (SIZE / 24);
    const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
    const picture = fill(segs, { x0: cx - side / 2, x1: cx + side / 2, y0: cy - side / 2, y1: cy + side / 2 }, SIZE, SIZE);
    const out = new Float32Array(SIZE * SIZE + 4);
    out.set(picture);
    out.set([box.y1 / this.em, box.y0 / this.em, h / this.em, w / this.em], SIZE * SIZE);
    return out;
  }
  /** How alike two rows of placed outlines look. */
  compare(a, b, w = 96, h = 32) {
    const ba = bounds(a), bb = bounds(b);
    if (!ba || !bb) return 0;
    const y0 = Math.min(ba.y0, bb.y0), y1 = Math.max(ba.y1, bb.y1);
    return alike(fill(a, { ...ba, y0, y1 }, w, h), fill(b, { ...bb, y0, y1 }, w, h));
  }
}
