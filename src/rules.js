// Reads a font's substitution rules (GSUB) and lists the texts they wait for, so words hidden in a font are found
// without guessing them. It reads what the rules look for, not everything they do.

export function hiddenTexts(gsub, charOf, limit = 6000) {
  const found = new Set();
  if (!gsub || gsub.length < 10) return [];
  const v = new DataView(gsub.buffer, gsub.byteOffset, gsub.byteLength), u16 = (p) => v.getUint16(p);
  const coverage = (p) => {
    const out = [], n = u16(p + 2);
    if (u16(p) === 1) for (let i = 0; i < n; i++) out.push(u16(p + 4 + 2 * i));
    else for (let i = 0; i < n; i++) for (let g = u16(p + 4 + 6 * i), e = u16(p + 6 + 6 * i); g <= e && out.length < 3000; g++) out.push(g);
    return out;
  };
  const classes = (p) => {
    const of = new Map(), add = (c, g) => of.has(c) ? of.get(c).push(g) : of.set(c, [g]);
    if (u16(p) === 1) for (let i = 0, g = u16(p + 2), n = u16(p + 4); i < n; i++) add(u16(p + 6 + 2 * i), g + i);
    else for (let i = 0, n = u16(p + 2); i < n; i++) for (let g = u16(p + 4 + 6 * i), e = u16(p + 6 + 6 * i), k = 0; g <= e && k < 3000; g++, k++) add(u16(p + 8 + 6 * i), g);
    return of;
  };
  // One character that stands for a set of glyphs: lower case if it can, a space if the set is broad.
  const pick = (glyphs) => {
    const chars = [];
    for (const g of glyphs ?? []) { const c = charOf(g); if (c) chars.push(c); }
    if (!chars.length) return null;
    if (chars.includes(" ")) return " ";
    return chars.find((c) => c !== c.toUpperCase()) ?? chars[0];
  };
  const keep = (sets) => {
    const chars = sets.map(pick);
    if (chars.length < 2 || chars.length > 64 || chars.includes(null)) return;
    const text = chars.join("").replace(/\s+/g, " "); // keep outer spaces: the rule may need them
    if (text.trim().length > 1) found.add(text);
  };
  const lookups = u16(8), count = u16(lookups), end = Date.now() + 4000;
  for (let i = 0; i < count && found.size < limit && Date.now() < end; i++) {
    const base = lookups + u16(lookups + 2 + 2 * i), kind0 = u16(base);
    for (let s = 0, n = u16(base + 4); s < n && found.size < limit; s++) try {
      let t = base + u16(base + 6 + 2 * s), kind = kind0;
      if (kind === 7) { kind = u16(t + 2); t += v.getUint32(t + 4); }
      const format = u16(t);
      if (kind === 4) {
        const first = coverage(t + u16(t + 2));
        first.forEach((g, k) => {
          const set = t + u16(t + 6 + 2 * k);
          for (let l = 0; l < u16(set); l++) { const lig = set + u16(set + 2 + 2 * l), m = u16(lig + 2); keep([[g], ...Array.from({ length: m - 1 }, (_, c) => [u16(lig + 4 + 2 * c)])]); }
        });
      } else if (kind === 5 || kind === 6) {
        const chain = kind === 6;
        const list = (p, map) => { const m = u16(p); return [Array.from({ length: m }, (_, k) => map(u16(p + 2 + 2 * k))), p + 2 + 2 * m]; };
        if (format === 3) {
          const cov = (o) => coverage(t + o);
          if (chain) {
            const [back, a] = list(t + 2, cov), [input, b] = list(a, cov), [ahead, c] = list(b, cov);
            if (u16(c)) keep([...back.reverse(), ...input, ...ahead]);
          } else if (u16(t + 4)) keep(Array.from({ length: u16(t + 2) }, (_, k) => cov(u16(t + 6 + 2 * k))));
        } else {
          const first = coverage(t + u16(t + 2));
          let maps = [(g) => [g], (g) => [g], (g) => [g]], at = t + 4;
          if (format === 2) { const defs = chain ? [0, 1, 2].map((k) => classes(t + u16(t + 4 + 2 * k))) : Array(3).fill(classes(t + u16(t + 4))); maps = defs.map((d) => (c) => d.get(c) ?? []); at = t + (chain ? 10 : 6); }
          for (let k = 0; k < u16(at); k++) {
            const off = u16(at + 2 + 2 * k); if (!off) continue;
            const start = format === 1 ? [first[k]] : maps[1](k), set = t + off;
            for (let r = 0; r < u16(set) && found.size < limit; r++) {
              let p = set + u16(set + 2 + 2 * r), back = [], ahead = [];
              const m = chain ? ([back, p] = list(p, maps[0]), u16(p)) : u16(p), records = chain ? 0 : u16(p + 2);
              if (!chain) p += 2;
              const rest = Array.from({ length: m - 1 }, (_, c) => maps[1](u16(p + 2 + 2 * c))); p += 2 + 2 * (m - 1);
              if (chain) [ahead, p] = list(p, maps[2]);
              if (chain ? u16(p) : records) keep([...back.reverse(), start, ...rest, ...ahead]);
            }
          }
        }
      }
    } catch { /* a broken or unusual rule: skip it */ }
  }
  return [...found];
}
