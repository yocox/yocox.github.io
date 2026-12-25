// A table-sized AlphaZero for tic-tac-toe (R10): search with PUCT, play itself, learn from the search and the result.
// Same algorithm and settings as the video's program (videos/2026-12-23_rl-alphazero/zero.py).
function Zero(rng) {
  const LN = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const EMPTY = ".........";
  const count = b => { let n = 0; for (let i = 0; i < 9; i++) if (b[i] !== ".") n++; return n; };
  const mover = b => count(b) % 2 ? "O" : "X";
  const play = (b, m) => b.slice(0, m) + mover(b) + b.slice(m + 1);
  const line = b => LN.find(([i, j, k]) => b[i] !== "." && b[i] === b[j] && b[i] === b[k]);
  // Everything about a board that never changes, worked out once: legal moves, next boards, who won ("=" is a draw).
  const seen = new Map();
  function info(b) {
    let x = seen.get(b); if (x) return x;
    const l = line(b), win = l ? b[l[0]] : b.includes(".") ? null : "=";
    x = { b, win, L: [], next: new Array(9).fill(null), exact: null }; seen.set(b, x);
    if (!win) for (let i = 0; i < 9; i++) if (b[i] === ".") { x.L.push(i); x.next[i] = info(play(b, i)); }
    return x;
  }
  function solve(x) {                                   // exact value for the player to move; only the examiner uses this
    if (x.exact === null) x.exact = x.win ? (x.win === "=" ? 0 : -1) : Math.max(...x.L.map(m => -solve(x.next[m])));
    return x.exact;
  }
  class Net {                                           // the "network" is a table: a guess of good moves and of who wins
    constructor() { this.t = new Map(); }
    get(x) { let e = this.t.get(x.b); if (!e) { e = { p: new Float64Array(9), v: 0 }; for (const m of x.L) e.p[m] = 1 / x.L.length; } return e; }
    learn(x, pi, z, lr = 0.2) { const e = this.get(x); for (let i = 0; i < 9; i++) e.p[i] += lr * (pi[i] - e.p[i]); e.v += lr * (z - e.v); this.t.set(x.b, e); }
    copy() { const n = new Net(); for (const [k, e] of this.t) n.t.set(k, { p: e.p.slice(), v: e.v }); return n; }
  }
  function search(x0, net, sims, R, noise = 0, c = 1.5) {   // PUCT: try argmax Q + c P sqrt(N) / (1 + n)
    const T = new Map(), grow = x => { const e = net.get(x), n = { x, P: e.p, V: e.v, N: new Float64Array(9), W: new Float64Array(9), sum: 0 }; T.set(x.b, n); return n; };
    const root = grow(x0);
    if (noise) { const d = x0.L.map(() => -Math.log(1 - R())), s = d.reduce((a, b) => a + b, 0); root.P = root.P.slice(); // Dirichlet(1)
      x0.L.forEach((m, i) => { root.P[m] = (1 - noise) * root.P[m] + noise * d[i] / s; }); }
    for (let i = 0; i < sims; i++) {
      const path = []; let x = x0, v;
      for (;;) {
        if (x.win) { v = x.win === "=" ? 0 : -1; break; }
        const n = T.get(x.b); if (!n) { v = grow(x).V; break; }
        const k = c * Math.sqrt(n.sum + 1); let m = -1, u = -Infinity;
        for (const j of x.L) { const w = (n.N[j] ? n.W[j] / n.N[j] : 0) + k * n.P[j] / (1 + n.N[j]); if (w > u) { u = w; m = j; } }
        path.push(n, m); x = x.next[m];
      }
      for (let j = path.length - 2; j >= 0; j -= 2) { v = -v; const n = path[j], m = path[j + 1]; n.N[m]++; n.W[m] += v; n.sum++; }
    }
    return root.N;
  }
  function draw(p, R) { let u = R() * p.reduce((a, b) => a + b, 0); for (let i = 0; i < 9; i++) if (p[i] && (u -= p[i]) <= 0) return i; return p.findLastIndex(q => q > 0); }
  function selfPlay(net, R, sims = 30) {                // returns the moves, so the page can show the game
    let x = info(EMPTY); const H = [], moves = [];
    while (!x.win) { const pi = search(x, net, sims, R, 0.25).map(n => n / sims), m = draw(pi, R); H.push([x, pi]); moves.push(m); x = x.next[m]; }
    H.forEach(([y, pi], i) => net.learn(y, pi, x.win === "=" ? 0 : x.win === "XO"[i % 2] ? 1 : -1));
    return moves;
  }
  const guess = (x, net, sims) => sims ? search(x, net, sims).map(n => n / sims) : net.get(x).p;
  function choose(x, net, sims, R) { const g = guess(x, net, sims); let b = -1, u = -1; for (const m of x.L) { const v = g[m] + 1e-6 * R(); if (v > u) { u = v; b = m; } } return b; }
  function exam(net, sims, R, games = 200) {            // share of games lost against a perfect player
    let lost = 0;
    for (let g = 0; g < games; g++) { let x = info(EMPTY); const me = g % 2;
      for (let t = 0; !x.win; t++) {
        if (t % 2 === me) x = x.next[choose(x, net, sims, R)];
        else { const best = x.L.filter(m => -solve(x.next[m]) === solve(x)); x = x.next[best[Math.floor(R() * best.length)]]; } }
      lost += x.win !== "=" && x.win !== "XO"[me]; }
    return lost / games;
  }
  const boards = () => { info(EMPTY); return [...seen.values()].filter(x => !x.win); };   // the 4,520 boards where someone still has to move
  return { EMPTY, boards, info, line, solve, Net, search, selfPlay, guess, choose, exam, seen };
}
if (typeof module !== "undefined") module.exports = Zero;
