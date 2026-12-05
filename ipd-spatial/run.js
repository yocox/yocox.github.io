// Headless runs of the exact simulation core inside world.html.
// usage: node run.js '<json params>' rounds [every]   -> prints one JSON line per `every` rounds
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "world.html"), "utf8");
const core = html.split("// CORE-BEGIN")[1].split("// CORE-END")[0].replace(/^[^\n]*\n/, "");  // drop the marker line's tail
const mod = { exports: {} };
new Function("module", core + "\nmodule.exports = { createWorld, ARCH, DEFAULTS, NT };")(mod);
const { createWorld, ARCH } = mod.exports;

const params = JSON.parse(process.argv[2] || "{}");
const rounds = +(process.argv[3] || 2000), every = +(process.argv[4] || 100);
const w = createWorld(params);
const names = ARCH.map(a => a[0]).concat(["other"]);
for (let t = 1; t <= rounds; t++) {
  const s = w.step();
  if (t % every === 0 || !s.pop) {
    const out = { t, pop: s.pop, coop: +s.coopRate.toFixed(3), seek: +s.seek.toFixed(3),
                  genes: s.genes.map(v => +v.toFixed(2)) };
    names.forEach((n, i) => { if (s.counts[i]) out[n] = s.counts[i]; });
    console.log(JSON.stringify(out));
    if (!s.pop) break;
  }
}
