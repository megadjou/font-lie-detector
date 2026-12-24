// Opens .ttf, .otf, .woff and .woff2 files. Returns { bytes } or { problem }.
import { sniff } from "./check.js";

export async function load(bytes) {
  const kind = sniff(bytes);
  if (kind === "font") return { bytes };
  if (kind === "woff2") {
    const { default: decompress } = await import("../vendor/woff2.js");
    try { return { bytes: await decompress(bytes) }; } catch { return { problem: "broken" }; }
  }
  if (kind === "woff") { try { return { bytes: await unpackWoff(bytes) }; } catch { return { problem: "broken" }; } }
  return { problem: kind };
}

async function unpackWoff(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = v.getUint16(12), tables = [];
  for (let i = 0, p = 44; i < n; i++, p += 20) {
    const [tag, offset, packed, size, sum] = [0, 4, 8, 12, 16].map((k) => v.getUint32(p + k));
    let data = bytes.slice(offset, offset + packed);
    if (packed < size) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    if (data.length !== size) throw new Error("size");
    tables.push({ tag, data, sum });
  }
  const head = 12 + 16 * n, total = tables.reduce((s, t) => s + ((t.data.length + 3) & ~3), head), out = new Uint8Array(total), w = new DataView(out.buffer);
  w.setUint32(0, v.getUint32(4)); w.setUint16(4, n);
  const power = Math.floor(Math.log2(n)); w.setUint16(6, 16 << power); w.setUint16(8, power); w.setUint16(10, n * 16 - (16 << power));
  let at = head;
  tables.forEach((t, i) => { const p = 12 + 16 * i; w.setUint32(p, t.tag); w.setUint32(p + 4, t.sum); w.setUint32(p + 8, at); w.setUint32(p + 12, t.data.length); out.set(t.data, at); at += (t.data.length + 3) & ~3; });
  return out;
}
