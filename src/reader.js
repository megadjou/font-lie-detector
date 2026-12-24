// The letter reader: a small neural network that says which character a shape looks like.
export class Reader {
  constructor(buffer) {
    const [n, h, o] = new Uint32Array(buffer, 0, 3);
    let at = 12;
    this.labels = [...new Uint8Array(buffer, at, o)].map((c) => String.fromCharCode(c));
    at += o; at += -at & 3;
    this.layers = [[n, h], [h, o]].map(([a, b]) => {
      const scale = new Float32Array(buffer, at, b); at += b * 4;
      const bias = new Float32Array(buffer, at, b); at += b * 4;
      const weights = new Int8Array(buffer, at, a * b); at += a * b; at += -at & 3;
      return { a, b, scale, bias, weights };
    });
  }
  /** Returns [[character, probability], ...], likeliest first. */
  read(input) {
    let x = input;
    this.layers.forEach(({ a, b, scale, bias, weights }, i) => {
      const y = new Float32Array(b);
      for (let r = 0; r < a; r++) { const v = x[r]; if (v) for (let c = 0, k = r * b; c < b; c++, k++) y[c] += v * weights[k]; }
      for (let c = 0; c < b; c++) { y[c] = y[c] * scale[c] + bias[c]; if (!i && y[c] < 0) y[c] = 0; }
      x = y;
    });
    const top = Math.max(...x);
    let sum = 0;
    const p = Array.from(x, (v) => { const e = Math.exp(v - top); sum += e; return e; });
    return p.map((v, i) => [this.labels[i], v / sum]).sort((m, n) => n[1] - m[1]);
  }
}
