// GRPO (R13) on a tiny network that learns one-digit addition. It writes the answer one digit at a time, and the only
// thing it is ever told is "right" or "wrong" for the whole answer. No library.
function Grpo(rng) {
  const IN = 31;                                        // first number (10) + second number (10) + the digit just written (10, or "nothing yet")
  class Net {                                           // one hidden layer, softmax over ten digits
    constructor(hidden, R) {
      this.h = hidden; const n = (IN + 1) * hidden + (hidden + 1) * 10; this.p = new Float64Array(n); this.g = new Float64Array(n);
      this.m = new Float64Array(n); this.v = new Float64Array(n); this.t = 0; this.z = new Float64Array(hidden); this.o = new Float64Array(10); this.off = (IN + 1) * hidden;
      for (let j = 0; j < hidden; j++) for (let i = 0; i < IN; i++) this.p[j * (IN + 1) + i] = (R() * 2 - 1) * 0.6;
      for (let k = 0; k < 10; k++) for (let j = 0; j < hidden; j++) this.p[this.off + k * (hidden + 1) + j] = (R() * 2 - 1) * 0.1;
    }
    forward(a, b, d) {                                  // d: digit already written, 10 = nothing yet
      const { p, z, o, h, off } = this, S = IN + 1; const x = this.x = [a, 10 + b, 20 + d];
      for (let j = 0; j < h; j++) { let s = p[j * S + IN]; for (const i of x) s += p[j * S + i]; z[j] = Math.tanh(s); }
      let mx = -Infinity; for (let k = 0; k < 10; k++) { let s = p[off + k * (h + 1) + h]; for (let j = 0; j < h; j++) s += p[off + k * (h + 1) + j] * z[j]; o[k] = s; if (s > mx) mx = s; }
      let q = 0; for (let k = 0; k < 10; k++) q += o[k] = Math.exp(o[k] - mx); for (let k = 0; k < 10; k++) o[k] /= q; return o;
    }
    backward(e) {                                       // e: gradient at the ten outputs, right after forward
      const { p, g, z, h, off, x } = this, S = IN + 1;
      for (let k = 0; k < 10; k++) { const r = off + k * (h + 1); for (let j = 0; j < h; j++) g[r + j] += e[k] * z[j]; g[r + h] += e[k]; }
      for (let j = 0; j < h; j++) { let d = 0; for (let k = 0; k < 10; k++) d += e[k] * p[off + k * (h + 1) + j]; d *= 1 - z[j] * z[j];
        for (const i of x) g[j * S + i] += d; g[j * S + IN] += d; }
    }
    adam(lr) { const { p, g, m, v } = this; this.t++; const A = lr * Math.sqrt(1 - 0.999 ** this.t) / (1 - 0.9 ** this.t);
      for (let i = 0; i < p.length; i++) { m[i] += 0.1 * (g[i] - m[i]); v[i] += 0.001 * (g[i] * g[i] - v[i]); p[i] -= A * m[i] / (Math.sqrt(v[i]) + 1e-8); g[i] = 0; } }
  }
  const draw = (p, R) => { let u = R(); for (let k = 0; k < 9; k++) if ((u -= p[k]) < 0) return k; return 9; };
  function advantages(r) {                              // compare with the group's own average: this replaces PPO's critic
    const m = r.reduce((a, b) => a + b, 0) / r.length, s = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / r.length); return r.map(x => s ? (x - m) / s : 0);
  }
  class Trainer {
    constructor(seed, o = {}) {
      Object.assign(this, { hidden: 64, lr: 0.02, group: 8, asks: 32, epochs: 3, clip: 0.2, hold: 0, beta: 0.05, budget: 1000 }, o); this.R = rng(seed); this.net = new Net(this.hidden, this.R); this.rounds = 0;
      const all = Array.from({ length: 100 }, (_, i) => [i / 10 | 0, i % 10]);
      for (let i = 99; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
      this.test = all.slice(0, this.hold); this.train = all.slice(this.hold);     // the test questions are never used for training
    }
    ask(a, b) {                                         // one question, a group of answers, a mark for each
      const G = Array.from({ length: this.group }, () => { const p = this.net.forward(a, b, 10), t = draw(p, this.R), pt = p[t], q = this.net.forward(a, b, t), u = draw(q, this.R);
        return { t, u, pt, pu: q[u], r: t * 10 + u === a + b ? 1 : 0 }; });
      const A = advantages(G.map(x => x.r)); G.forEach((x, i) => { x.adv = A[i]; }); return G;
    }
    tick() {                                            // one round: ask many questions, then a few small clipped steps
      const batch = Array.from({ length: this.asks }, () => { const [a, b] = this.train[Math.floor(this.R() * this.train.length)]; return { a, b, G: this.ask(a, b) }; });
      const e = new Float64Array(10), n = this.asks * this.group;
      const left = this.budget ? Math.max(0.05, 1 - this.rounds / this.budget) : 1, beta = this.beta * (this.budget ? Math.min(1, 2.5 * (1 - this.rounds / this.budget)) : 1);
      const push = (a, b, d, k, old, A) => { const p = this.net.forward(a, b, d), ratio = p[k] / old, cut = A > 0 ? ratio > 1 + this.clip : ratio < 1 - this.clip;
        for (let i = 0; i < 10; i++) e[i] = ((cut ? 0 : A * ratio * (p[i] - (i === k ? 1 : 0))) + beta * (p[i] - 0.1)) / n;   // PPO's clip, and the KL rope, measured from the starting model (every digit 1/10): it still pulls when p is stuck at 0 or 1
        this.net.backward(e); };
      for (let i = 0; i < this.epochs; i++) { for (const { a, b, G } of batch) for (const x of G) { push(a, b, 10, x.t, x.pt, x.adv); push(a, b, x.t, x.u, x.pu, x.adv); } this.net.adam(this.lr * left); }
      this.rounds++; return batch;
    }
    right(a, b, net = this.net) { const s = a + b, t = s / 10 | 0; return net.forward(a, b, 10)[t] * net.forward(a, b, t)[s % 10]; }   // chance of answering right
    score(Q = this.train) { return Q.reduce((x, [a, b]) => x + this.right(a, b), 0) / Math.max(1, Q.length); }
  }
  return { Net, Trainer, advantages, draw };
}
if (typeof module !== "undefined") module.exports = Grpo;
