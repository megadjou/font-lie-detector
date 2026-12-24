// Draws glyph outlines into small grey pictures. Plain JavaScript, so the page and the command line get identical results.

/** Turns outline commands into straight line segments [x0, y0, x1, y1]. `starts` lists where each closed shape begins. */
export function segments(commands, dx = 0, dy = 0) {
  const out = [];
  out.starts = [];
  let x = 0, y = 0, sx = 0, sy = 0;
  const line = (nx, ny) => { if (ny !== y) out.push(x + dx, y + dy, nx + dx, ny + dy); x = nx; y = ny; };
  for (const { type, values: v } of commands) {
    if (type === "M") { if (x !== sx || y !== sy) line(sx, sy); [x, y] = v; sx = x; sy = y; out.starts.push(out.length); }
    else if (type === "L") line(v[0], v[1]);
    else if (type === "Q") {
      const [x0, y0] = [x, y];
      for (let i = 1; i <= 6; i++) { const t = i / 6, u = 1 - t; line(u * u * x0 + 2 * u * t * v[0] + t * t * v[2], u * u * y0 + 2 * u * t * v[1] + t * t * v[3]); }
    } else if (type === "C") {
      const [x0, y0] = [x, y];
      for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; line(u ** 3 * x0 + 3 * u * u * t * v[0] + 3 * u * t * t * v[2] + t ** 3 * v[4], u ** 3 * y0 + 3 * u * u * t * v[1] + 3 * u * t * t * v[3] + t ** 3 * v[5]); }
    } else if (type === "Z") line(sx, sy);
  }
  if (x !== sx || y !== sy) line(sx, sy);
  return out;
}

export function bounds(segs) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < segs.length; i += 2) {
    if (segs[i] < x0) x0 = segs[i]; if (segs[i] > x1) x1 = segs[i];
    if (segs[i + 1] < y0) y0 = segs[i + 1]; if (segs[i + 1] > y1) y1 = segs[i + 1];
  }
  return x1 >= x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

const SUB = 4; // scan lines per pixel row

/** Fills the outline (non-zero winding) into a w by h picture. The box maps to the picture; y goes up in fonts and down here. */
export function fill(segs, box, w, h) {
  const out = new Float32Array(w * h), kx = w / (box.x1 - box.x0 || 1), ky = h / (box.y1 - box.y0 || 1);
  const rows = Array.from({ length: h * SUB }, () => []);
  for (let i = 0; i < segs.length; i += 4) {
    let ax = (segs[i] - box.x0) * kx, ay = (box.y1 - segs[i + 1]) * ky * SUB, bx = (segs[i + 2] - box.x0) * kx, by = (box.y1 - segs[i + 3]) * ky * SUB, dir = 1;
    if (ay > by) { [ax, ay, bx, by] = [bx, by, ax, ay]; dir = -1; }
    for (let r = Math.max(0, Math.ceil(ay - 0.5)); r + 0.5 < by && r < rows.length; r++) rows[r].push([ax + ((r + 0.5 - ay) / (by - ay)) * (bx - ax), dir]);
  }
  rows.forEach((hits, r) => {
    if (hits.length < 2) return;
    hits.sort((a, b) => a[0] - b[0]);
    const line = Math.floor(r / SUB) * w;
    for (let i = 0, wind = 0; i < hits.length - 1; i++) {
      wind += hits[i][1];
      if (!wind) continue;
      const a = Math.max(0, hits[i][0]), b = Math.min(w, hits[i + 1][0]);
      for (let x = Math.floor(a); x < b; x++) out[line + x] += (Math.min(b, x + 1) - Math.max(a, x)) / SUB;
    }
  });
  return out;
}

/** How alike two pictures of the same size are: 1 is identical, 0 is unrelated. */
export function alike(a, b) {
  let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; }
  ma /= a.length; mb /= b.length;
  for (let i = 0; i < a.length; i++) { const p = a[i] - ma, q = b[i] - mb; ab += p * q; aa += p * p; bb += q * q; }
  return aa && bb ? Math.max(0, ab / Math.sqrt(aa * bb)) : 0;
}
