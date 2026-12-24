// Compares what is typed with what the font shows.
import { CHARS, Font } from "./font.js";
import { hiddenTexts } from "./rules.js";
import { PHRASES } from "./phrases.js";

// Characters that many honest fonts draw almost the same.
const LOOKALIKES = ["oO0QDc", "iIl1|!jtJ7/[](){}", "cCeG(", "sS5$8", "vVuUyYnN", "wWmM", "xX", "zZ27", "kK", "pP", "fFt", "gq9yQ", "B83", "b6hG", "rRn", "aAoedu4", "hnb", "a@", "&8", "E3", "l_L", "-_~", "'`\",.;:*"];
const near = new Map();
for (const group of LOOKALIKES) for (const c of group) for (const d of group) near.set(c + d, true);
const same = (a, b) => a === b || a.toLowerCase() === b.toLowerCase() || near.has(a + b);
// When a glyph is an exact copy of the font's own shape for another character, only these are excused.
const TWINS = ["oO0", "iIl1|", "-‐–—", "'’‘`", '"“”', "xX×"];
const twins = (a, b) => a === b || a.toLowerCase() === b.toLowerCase() || TWINS.some((t) => t.includes(a) && t.includes(b));
const solid = (c) => /[\p{L}\p{N}]/u.test(c);
const plain = (s) => [...s.normalize("NFD").replace(/đ/gi, "d").replace(/ø/gi, "o").replace(/ł/gi, "l").replace(/æ/gi, "ae").replace(/œ/gi, "oe")].filter(solid).join("").toLowerCase();
const WORTH = ["other", "hidden"]; // the kinds that count as a lie
const PICTURE = "\u25a1";
// Letter pairs that fonts have always drawn as one shape.
const LIGATURE = /^(f[fijlbhkt]{1,2}|tt[fi]?|t[fiy]|fft|st|ct|th|gg|gy|ij|ll|oo|ee|www)$/i;

export function sniff(bytes) {
  const head = String.fromCharCode(...bytes.slice(0, 4));
  if (["\0\x01\0\0", "OTTO", "true"].includes(head)) return "font";
  if (head === "wOF2") return "woff2";
  if (head === "wOFF") return "woff";
  if (head === "ttcf") return "collection";
  const start = bytes.slice(0, 2000);
  return start.length && start.every((b) => b > 126 ? true : b > 31 || (b > 8 && b < 14)) ? "text" : "unknown";
}

/** Letters that look like other letters even on their own. */
function alphabet(font, reader) {
  const seen = new Map(), swaps = new Map(), keys = new Map();
  let clear = 0, total = 0;
  for (const c of CHARS.filter(solid)) {
    const id = font.nominal(c);
    if (!id) continue;
    total++;
    const g = font.glyph(id);
    if (g.empty) { if (font.alone(c).every((a) => font.glyph(a.id).empty)) seen.set(c, null); continue; }
    const part = g.parts.at(-1), [[z, p], ...rest] = reader.read(font.features(part));
    const own = rest.concat([[z, p]]).reduce((s, [d, q]) => s + (same(c, d) ? q : 0), 0);
    seen.set(c, { z, p, own });
    if (own > 0.8) clear++;
    if (!keys.has(part.key)) keys.set(part.key, []);
    keys.get(part.key).push(c);
    if (own < 0.02 && p > 0.9 && solid(z)) swaps.set(c, z);
  }
  // Fonts with unusual shapes confuse the reader, so one odd letter is not enough. A swap needs a second sign:
  // two different letters with one identical shape, letters that trade places, or many clear swaps in a font that reads well.
  const sure = new Map(), chain = (c) => { const path = [c]; for (let z = swaps.get(c); z && path.length < 40; z = swaps.get(z)) { if (z === c) return true; path.push(z); } return false; };
  for (const [c, z] of swaps) {
    const twin = (keys.get(font.glyph(font.nominal(c)).parts.at(-1).key) ?? []).some((d) => d !== c && !same(c, d) && same(d, z));
    if (twin || chain(c)) sure.set(c, z);
  }
  if (swaps.size >= 8 && new Set(swaps.values()).size > swaps.size * 0.8) for (const [c, z] of swaps) sure.set(c, z);
  const hidden = [...seen].filter(([, s]) => s === null).map(([c]) => c);
  return { swaps: sure, unsure: [...swaps].filter(([c]) => !sure.has(c)), hidden: hidden.length < total / 2 ? hidden : [], clear, total };
}

export class Checker {
  constructor(bytes, reader) {
    this.font = new Font(bytes);
    this.reader = reader;
    this.base = alphabet(this.font, reader);
    this.byKey = new Map(); // shape -> the characters the font itself draws that way
    this.byGlyph = new Map();
    const all = [" ", ...CHARS, ..."áàâäãåçéèêëíìîïñóòôöõøúùûüÿýæœßşğıəšžčćđłńśźżőű€£¥•–—‘’“”…"];
    for (const c of all) {
      const id = this.font.nominal(c);
      if (!id) continue;
      if (!this.byGlyph.has(id)) this.byGlyph.set(id, c);
      const g = this.font.glyph(id);
      if (!g.empty) { const k = g.parts.at(-1).key; if (!this.byKey.has(k)) this.byKey.set(k, []); this.byKey.get(k).push(this.base.swaps.get(c) ?? c); }
    }
    this.verdicts = new Map();
  }

  /** The typed letters in a row, as the font draws them without any rules. */
  row(chars) {
    const out = [];
    let x = 0;
    for (const c of chars) for (const a of this.font.alone(c)) { for (const p of this.font.glyph(a.id).parts.slice(-1)) push(out, p.segs, x + a.x, a.y); x += a.step; }
    return out;
  }

  /** Null if the text is shown as plain letters, otherwise what changed. */
  text(text) {
    const chars = [...text], glyphs = this.font.shape(text), starts = [];
    for (let i = 0, p = 0; i < chars.length; p += chars[i++].length) starts.push(p);
    if (glyphs.length === chars.length && glyphs.every((g, i) => g.id === this.font.nominal(chars[i]))) return null;
    // Group into pieces: the characters that were turned into these glyphs together.
    const pieces = [];
    chars.forEach((c, i) => { const own = glyphs.filter((g) => g.at === starts[i]); if (own.length || !pieces.length) pieces.push({ chars: [c], glyphs: own }); else pieces.at(-1).chars.push(c); });
    const kinds = new Set();
    let shown = "";
    for (let i = 0; i < pieces.length; i++) {
      const run = [pieces[i]], results = [this.piece(pieces[i])];
      while (results.at(-1).kinds.length && i + 1 < pieces.length) { const next = this.piece(pieces[i + 1]); if (!next.kinds.length) break; run.push(pieces[++i]); results.push(next); }
      // Neighbours can share the drawing (one glyph draws "www", two draw nothing), so judge them together before calling it a lie.
      if (run.length > 1 && results.some((r) => r.kinds.some((k) => WORTH.includes(k))) && (this.likeness(run) > 0.62 || (LIGATURE.test(run.map((p) => p.chars.join("")).join("")) && this.likeness(run) > 0))) { shown += run.map((p) => p.chars.join("")).join(""); kinds.add("join"); continue; }
      for (const r of results) { r.kinds.forEach((k) => kinds.add(k)); shown += r.shown; }
    }
    if (kinds.has("other")) {
      const a = plain(text), b = plain(shown.replaceAll(PICTURE, ""));
      if (!shown.includes(PICTURE) && (a === b || (a.length === b.length && [...a].every((c, i) => twins(c, b[i]))))) kinds.delete("other");
    }
    if (kinds.has("hidden") && plain(text).length < 2) { kinds.delete("hidden"); kinds.add("picture"); } // "[x]" drawn as a checkbox hides nothing
    return { text: text.trim(), shown: shown.replace(/ +/g, " ").trim(), kinds: [...kinds] };
  }

  likeness(run) {
    const drawn = [];
    let x = 0;
    for (const g of run.flatMap((p) => p.glyphs)) { for (const p of this.font.glyph(g.id).parts) push(drawn, p.segs, x + g.x, g.y); x += g.step; }
    return this.font.compare(this.row(run.flatMap((p) => p.chars).filter((c) => c.trim())), drawn);
  }

  /** Reads a word that is drawn as a single picture. Null if some part is not a clear letter. */
  spell(part) {
    let out = "";
    for (const p of this.font.split(part)) {
      const known = this.byKey.get(p.key);
      if (known) { out += known[0]; continue; }
      const [z, q] = this.reader.read(this.font.features(p))[0];
      if (q < 0.9) return null;
      out += z;
    }
    return out;
  }

  piece({ chars, glyphs }) {
    const typed = chars.join("");
    const usual = chars.length === 1 ? this.font.alone(typed) : [];
    if (glyphs.length === usual.length && usual.every((a, i) => a.id === glyphs[i].id)) return { shown: this.base.swaps.get(typed) ?? typed, kinds: [] };
    const key = typed + "|" + glyphs.map((g) => `${g.id},${g.x},${g.y},${g.step}`).join(" ");
    if (!this.verdicts.has(key)) this.verdicts.set(key, this.judge(typed, chars, glyphs));
    return this.verdicts.get(key);
  }

  judge(typed, chars, glyphs) {
    // Glyph 0 means "no shape here": apps then borrow the letters from another font, so nothing is hidden.
    if (glyphs.some((g) => !g.id)) return { shown: typed, kinds: ["join"] };
    const kinds = new Set(), seen = glyphs.map((g) => ({ ...g, ...this.font.glyph(g.id) })).filter((g) => !g.empty);
    const letters = chars.filter(solid), marks = (c) => this.font.alone(c).filter((a) => !this.font.glyph(a.id).empty).length, visible = chars.filter((c) => c.trim() && marks(c));
    if (seen.some((g) => g.coloured)) kinds.add("colour");
    if (!seen.length) return visible.length ? { shown: "", kinds: [letters.length ? "hidden" : "mark"] } : { shown: glyphs.reduce((s, g) => s + g.step, 0) < 0.2 * this.font.glyph(this.font.nominal(chars[0])).wide ? "" : typed, kinds: [] };
    if (!visible.length) return { shown: typed, kinds: ["extra", ...kinds] };

    if (glyphs.length === 1 && LIGATURE.test(typed)) return { shown: typed, kinds: [...kinds, "join"] };

    // 1. Read each glyph: is it exactly a shape the font uses for some character?
    const exact = seen.map((g) => g.parts.map((p) => this.byKey.get(p.key)).filter(Boolean).at(-1) ?? null);
    if (exact.every(Boolean)) {
      const pick = exact.map((set, i) => (set.includes(chars[i]) ? chars[i] : set.find((c) => chars[i] && twins(c, chars[i])) ?? set[0]));
      const shown = pick.join("");
      if (shown === typed) return { shown, kinds: [...kinds, ...(kinds.size ? [] : ["same"])] };
      const a = plain(typed), b = plain(shown);
      if (a === b || (a.length === b.length && [...a].every((c, i) => twins(c, b[i])))) return { shown: typed, kinds: [...kinds, "restyle"] };
      if (!a) return { shown, kinds: [...kinds, "mark"] };
      return { shown, kinds: [...kinds, b ? "other" : "picture"] };
    }

    // 2. Does it still look like the typed letters, possibly joined or decorated?
    const want = this.row(visible);
    const drawn = []; let x = 0;
    for (const g of glyphs) { const f = this.font.glyph(g.id); for (const p of f.parts) push(drawn, p.segs, x + g.x, g.y); x += g.step; }
    let best = this.font.compare(want, drawn);
    for (const g of seen) for (const p of g.parts) best = Math.max(best, this.font.compare(want, p.segs));
    const extra = seen.length > visible.reduce((n, c) => n + marks(c), 0) || seen.some((g) => g.parts.length > 1);
    if (best > 0.62) return { shown: typed, kinds: [...kinds, extra ? "extra" : visible.length > 1 ? "join" : "restyle"] };
    if (!letters.length) return { shown: typed, kinds: [...kinds, "mark"] };

    // 3. A different picture. Call it another letter only when the reader is sure.
    if (visible.length === 1) {
      let own = 0, top = ["", 0];
      for (const g of seen) for (const p of g.parts) {
        const r = this.reader.read(this.font.features(p));
        own = Math.max(own, r.reduce((s, [d, q]) => s + (same(visible[0], d) ? q : 0), 0));
        if (r[0][1] > top[1]) top = r[0];
      }
      const z = top[0], id = z && this.font.nominal(z);
      const twin = id ? Math.max(...seen.map((g) => Math.max(...g.parts.map((p) => this.font.compare(this.row([z]), p.segs))))) : 0;
      if (own < 0.02 && top[1] > 0.95 && solid(z) && twin > 0.8 && twin > best + 0.25) return { shown: z, kinds: [...kinds, "other"] };
      return { shown: typed, kinds: [...kinds, extra ? "extra" : "restyle"] };
    }
    // One picture for several letters. Real joined letters keep some likeness and width.
    if (seen.length === 1) {
      const word = this.spell(seen[0].parts.at(-1));
      // The reader slips on a letter or two in fancy fonts, so a near miss counts as the same word.
      const a = plain(typed), b = plain(word ?? ""), slips = [...a].filter((c, i) => c !== b[i]).length;
      if (word && a.length === b.length && slips <= Math.max(1, a.length / 3)) return { shown: typed, kinds: [...kinds, "join"] };
      if (word && letters.length > 2 && plain(word).length > 1 && plain(word).length > word.length / 2 && best < 0.5) return { shown: word, kinds: [...kinds, "other"] };
    }
    if (letters.length >= 3 && best < 0.3) return { shown: PICTURE, kinds: [...kinds, "picture"] };
    return { shown: typed, kinds: [...kinds, extra ? "extra" : "join"] };
  }
}

function push(out, segs, dx, dy) { for (let i = 0; i < segs.length; i += 2) out.push(segs[i] + dx, segs[i + 1] + dy); }

// Fonts that censor words carry lists of abuse. Reports count these but don't repeat them.
const RUDE = /kill|suicid|\brape|rapist|hang (your|ur)|die\b|f+\W*u+\W*c+\W*k|s+\W*h+\W*[i1!]+\W*t|c+\W*u+\W*n+\W*t|n+\W*[i1!]+\W*g+\W*[ega]|f+\W*a+\W*g|b+\W*[i1!]+\W*t+\W*c+\W*h|wh+ore|slut|retard|tranny|spic\b|kike|chink|coon|p[e3]nis|vagin|puss|dick|cock|\bass|arse|porn|nude|sex|anal\b|anus|cum|jizz|jerk|masturb|blow ?job|boob|tits?\b|balls|naz[i1]|pedo|incest|piss|crap|damn|bastard|wank|twat|dildo|horny|orgasm|erotic|hooker|m o t h|m a s t/i;

/** Full report for one font. `words` is a list of common English words. */
export function report(bytes, reader, words, { seconds = 20 } = {}) {
  const started = Date.now(), checker = new Checker(bytes, reader), { font, base } = checker;
  const name = [4, 1].map((id) => { try { return font.face.getName(id, "en"); } catch { return ""; } }).find(Boolean) || "This font";
  const rules = hiddenTexts(font.face.referenceTable("GSUB"), (g) => checker.byGlyph.get(g));
  const tried = [...new Set([...PHRASES, ...rules, ...words])], lies = [], reacts = [], seen = new Set();
  let done = 0, joined = 0, late = false;
  for (const t of tried) {
    if (!(done & 63) && Date.now() - started > seconds * 1000) { late = true; break; }
    done++;
    if (!font.has(t)) continue;
    let r;
    try {
      r = checker.text(t);
      // A rule that needs a space around the word is shown inside a sentence, or the example would look unchanged.
      if (r && t !== t.trim() && !checker.text(t.trim())) r = checker.text((t[0] === " " ? "this" : "") + t + (t.at(-1) === " " ? "that" : ""));
    } catch { continue; }
    if (!r) continue;
    if (seen.has(r.text)) continue;
    seen.add(r.text);
    if (r.kinds.some((k) => WORTH.includes(k))) lies.push(r);
    else if (r.kinds.some((k) => ["colour", "extra", "picture"].includes(k))) reacts.push(r);
    else if (r.kinds.length) joined++;
  }
  // Sliders of variable fonts can change the letters too.
  const sliders = [];
  for (const [tag, axis] of Object.entries(font.face.getAxisInfos())) for (const value of new Set([axis.min, axis.max])) {
    if (value === axis.default) continue;
    font.setAxis(tag, value);
    const at = alphabet(font, reader);
    if (at.swaps.size > base.swaps.size) sliders.push({ tag, value, swaps: [...at.swaps] });
    font.setAxis();
  }
  const heavy = (t) => font.face.referenceTable(t)?.length ?? 0, size = heavy("GSUB") + heavy("GPOS") / 4; // large kerning tables are normal
  const own = new Set(rules.map((t) => t.trim()));
  const rude = (r) => [r.text, r.shown, r.text.replace(/\s/g, "")].some((t) => RUDE.test(t));
  const tidy = (list) => { const fine = list.filter((r) => !rude(r)); return list.length - fine.length > 20 && fine.length < list.length * 0.8 ? fine.filter((r) => !own.has(r.text)) : fine; }; // in a censoring font, misspelled abuse slips past the list, so drop all its own words
  const program = !!font.face.referenceTable("Wasm")?.length;
  const lying = base.swaps.size || base.hidden.length || lies.length || sliders.length;
  return {
    name, verdict: lying ? "lies" : reacts.length ? "reacts" : program || size > 1.5e6 ? "unknown" : "clean", program, ruleBytes: size, readable: base.clear / (base.total || 1),
    letters: [...base.swaps], hiddenLetters: base.hidden, unsure: base.unsure, sliders, lies: tidy(lies), reacts: tidy(reacts), lieCount: lies.length, reactCount: reacts.length, joined,
    tried: done, fromRules: rules.length, late, ms: Date.now() - started,
  };
}
