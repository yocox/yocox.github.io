// Shared by the demo pages: random numbers, canvas, the curve on the right, the top bar, and workers. No library.
function rng(seed) {                                    // mulberry32: same seed, same run
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const Demo = {
  $: id => document.getElementById(id),
  css: n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(),
  font: (px, bold) => `${bold ? "600 " : ""}${px}px "Segoe UI", "Microsoft JhengHei", sans-serif`,
  fit(c) {                                              // sharp canvas on any screen, cleared, in CSS pixels
    const r = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight, W = Math.round(w * r), H = Math.round(h * r);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h];
  },
  // lines: [{ color, pts: [[x, y], ...], dash }]. o: { y0, y1, ticks, fmt, x1, unit, mark, refs: [[y, text]] }.
  // Returns pixel -> x value, so a click on the curve can pick a moment.
  plot(c, lines, o) {
    const [g, w, h] = Demo.fit(c), L = o.left || 46, B = 26, T = 14, W = w - L - 14, H = h - B - T;
    const X = x => L + W * x / o.x1, Y = y => T + H * (1 - (y - o.y0) / (o.y1 - o.y0));
    g.font = Demo.font(13); g.lineWidth = 1; g.strokeStyle = Demo.css("--line"); g.fillStyle = Demo.css("--sub");
    for (const v of o.ticks) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(L + W, Y(v)); g.stroke(); const t = o.fmt(v); g.fillText(t, L - 8 - g.measureText(t).width, Y(v) + 4); }
    g.fillText(`0 ${o.unit}`, L, h - 6); const e = `${o.x1.toLocaleString()} ${o.unit}`; g.fillText(e, L + W - g.measureText(e).width, h - 6);
    g.save(); g.beginPath(); g.rect(L, T - 4, W + 14, H + 8); g.clip();
    for (const l of lines) { g.strokeStyle = l.color; g.lineWidth = 2.5; g.setLineDash(l.dash || []); g.lineJoin = "round"; g.beginPath();
      l.pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke(); }
    g.restore(); g.setLineDash([]);
    if (o.mark != null) { g.strokeStyle = Demo.css("--ink"); g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(o.mark), T); g.lineTo(X(o.mark), T + H); g.stroke(); g.setLineDash([]); }
    return px => Math.max(0, Math.min(o.x1, (px - L) / W * o.x1));
  },
  // Run code in the background. parts: functions the worker needs; main: its body, uses postMessage and onmessage.
  worker(parts, main) {
    const url = URL.createObjectURL(new Blob([parts.join("\n") + `\n(${main})();`], { type: "text/javascript" }));
    const w = new Worker(url); URL.revokeObjectURL(url); return w;
  },
  bar() {
    const n = document.createElement("nav"), a = document.createElement("a"); a.href = "../index.html"; Lang.put(a, "← 所有題目", "← All demos"); const v = document.createElement("a"); v.href = "https://www.youtube.com/playlist?list=PLBvMFJFEznMA"; Lang.put(v, "看影片", "Watch the videos"); n.append(a, "　", v); Lang.button(n);
    document.querySelector("main").prepend(n);
  },
};
if (typeof module !== "undefined") module.exports = { rng };
