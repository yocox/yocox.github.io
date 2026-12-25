// Cliff walking (R5): SARSA and Q-learning on the same 4 x 12 board. The two differ in one word: "next" or "max".
function Cliff(rng) {
  const W = 12, H = 4, MV = [[-1, 0], [1, 0], [0, -1], [0, 1]], START = 36, GOAL = 47;   // up, down, left, right
  function step(s, a) {
    const r = Math.min(H - 1, Math.max(0, (s / W | 0) + MV[a][0])), c = Math.min(W - 1, Math.max(0, s % W + MV[a][1]));
    return r === 3 && c > 0 && c < 11 ? [START, -100] : [r * W + c, -1];
  }
  class Walker {
    constructor(method, eps, seed, alpha = 0.5) { Object.assign(this, { method, eps, alpha, R: rng(seed) }); this.Q = new Float64Array(W * H * 4); }
    max(s) { const q = this.Q, o = s * 4; return Math.max(q[o], q[o + 1], q[o + 2], q[o + 3]); }
    pick(s) {
      if (this.R() < this.eps) return Math.floor(this.R() * 4);
      const m = this.max(s); let a = 0, n = 0; for (let k = 0; k < 4; k++) if (this.Q[s * 4 + k] === m && this.R() * ++n < 1) a = k; return a;
    }
    game(path) {                                        // one game from start to goal; path collects every square, a fall is the cliff square
      let s = START, a = this.pick(s), sum = 0, falls = 0; if (path) path.push(s);
      while (s !== GOAL) {
        const [s2, r] = step(s, a), a2 = this.pick(s2), i = s * 4 + a;
        const next = s2 === GOAL ? 0 : this.method === "q" ? this.max(s2) : this.Q[s2 * 4 + a2];
        this.Q[i] += this.alpha * (r + next - this.Q[i]);   // new = old + step * (target - old)
        if (path) { if (r === -100) path.push((s / W | 0) * W + s % W + MV[a][0] * W + MV[a][1]); path.push(s2); }
        sum += r; falls += r === -100; s = s2; a = a2;
      }
      return [sum, falls];
    }
  }
  function best(Q) {                                    // walk without exploring; null if it goes round in circles
    let s = START; const p = [s];
    while (s !== GOAL) { let a = 0; for (let k = 1; k < 4; k++) if (Q[s * 4 + k] > Q[s * 4 + a]) a = k;
      [s] = step(s, a); p.push(s); if (p.length > 60) return null; }
    return p;
  }
  return { W, H, MV, START, GOAL, step, Walker, best };
}
if (typeof module !== "undefined") module.exports = Cliff;
