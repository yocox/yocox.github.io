// Ten slot machines (R1). Many groups at once; each group has its own ten machines and its own estimates.
function Bandit(rng) {
  const K = 10;
  const gauss = R => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  const machines = (R, groups = 1) => Float64Array.from({ length: groups * K }, () => gauss(R));   // true average pay of each machine
  class Player {                                        // greedy is just eps = 0
    constructor(q, eps, seed) {
      this.q = q; this.eps = eps; this.R = rng(seed); this.groups = q.length / K;
      this.Q = new Float64Array(q.length); this.N = new Float64Array(q.length); this.t = 0;
      this.last = new Int32Array(this.groups); this.pay = new Float64Array(this.groups); this.random = new Uint8Array(this.groups);
      this.best = Int32Array.from({ length: this.groups }, (_, g) => { let b = 0; for (let k = 1; k < K; k++) if (q[g * K + k] > q[g * K + b]) b = k; return b; });
    }
    pull() {                                            // every group pulls once; returns [share on the best machine, average pay]
      const { q, Q, N, R } = this; let hit = 0, sum = 0; this.t++;
      for (let g = 0; g < this.groups; g++) {
        const o = g * K; let a = 0; this.random[g] = 0;
        if (R() < this.eps) { a = Math.floor(R() * K); this.random[g] = 1; }
        else { let m = -Infinity, ties = 0; for (let k = 0; k < K; k++) { const v = Q[o + k];
          if (v > m) { m = v; a = k; ties = 1; } else if (v === m && R() * ++ties < 1) a = k; } }
        const r = q[o + a] + gauss(R); N[o + a]++; Q[o + a] += (r - Q[o + a]) / N[o + a];   // new = old + step * (target - old)
        this.last[g] = a; this.pay[g] = r; hit += a === this.best[g]; sum += r;
      }
      return [hit / this.groups, sum / this.groups];
    }
  }
  return { K, gauss, machines, Player };
}
if (typeof module !== "undefined") module.exports = Bandit;
