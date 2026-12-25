// 閃蝶行星陀飛輪三問錶:用 3D Builds 匯出的真實零件(watch.json 內含 GLB)與動作表(kin.json)驅動
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeEnv, U, metal, hook, morpho, moonMat, gemMat, glassMat } from './materials.js';

const $ = id => document.getElementById(id), RAD = Math.PI / 180, clamp = THREE.MathUtils.clamp, mod = (a, n) => ((a % n) + n) % n;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 場景 ---------- */
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .85;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 5, 900);
const { cube, env } = makeEnv(renderer); U.uCube.value = cube; scene.environment = env;
{ // 背景:深莓色的攝影棚漸層
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = g.createRadialGradient(256, 215, 20, 256, 256, 370);
  r.addColorStop(0, '#5a2b3c'); r.addColorStop(.45, '#351825'); r.addColorStop(1, '#130a10'); g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  scene.background = new THREE.CanvasTexture(c); scene.background.colorSpace = THREE.SRGBColorSpace;
}
const key = new THREE.DirectionalLight(0xfff1e2, 1.5); key.position.set(-45, 62, 95); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 40, far: 210 }); key.shadow.bias = -.0004; key.shadow.normalBias = .06; key.shadow.radius = 3;
const rim = new THREE.DirectionalLight(0xbcd2ff, .7); rim.position.set(80, 10, 40);
scene.add(key, rim);
const rig = new THREE.Group(), watch = new THREE.Group(); rig.add(watch); scene.add(rig);

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .12, .45, 2.4); composer.addPass(bloom); composer.addPass(new OutputPass());

/* ---------- 材質 ---------- */
const CASE = { 鉑金: [0xdfe0e2, .13], 玫瑰金: [0xf0b293, .12], 虹彩氧化: [0xb9bcc8, .16] };
const M = {
  brass: metal(0xe6b765, .24, 'circ'), steel: metal(0xc8ccd3, .22, 'linear'), rose: metal(0xf0b293, .13), hand: metal(0xf4b797, .09), plat: metal(0xdfe0e2, .13, 'none', { iri: 'case' }),
  blue: metal(0x2546c8, .16, 'none', { iri: 'blue' }), gongblue: metal(0x2546c8, .14, 'none', { iri: 'blue' }), gonggold: metal(0xf0c06c, .14), silver: metal(0xd3d5d8, .28, 'linear'),
  perlage: metal(0xcfd1d5, .27, 'perlage'), geneva: metal(0xd6d7da, .24, 'geneva'), black: metal(0x555a66, .12), spring: metal(0xa9b2c2, .22),
  rubber: new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: .8 }),
  ruby: new THREE.MeshPhysicalMaterial({ color: 0xc2063f, roughness: .06, clearcoat: 1, clearcoatRoughness: .02, ior: 1.77, emissive: 0x5a0018, emissiveIntensity: .5 }),
  cabochon: new THREE.MeshPhysicalMaterial({ color: 0x1230b4, roughness: .05, clearcoat: 1, clearcoatRoughness: .01, ior: 1.77, emissive: 0x061466, emissiveIntensity: .7 }),
  dial: metal(0x0d1c66, .32, 'soleil', { iri: 'blue', clearcoat: .2 }), morpho: morpho(),
  enamel: new THREE.MeshPhysicalMaterial({ color: 0x070a1f, roughness: .2, clearcoat: 1, clearcoatRoughness: .02 }),
  opal: moonMat(false), crystal: glassMat()
};
M.strap = new THREE.MeshPhysicalMaterial({ color: 0x10183a, roughness: .5, clearcoat: .25, clearcoatRoughness: .45 });
hook(M.strap, 'strap', `{ // 鱷魚皮方格紋
  vec2 p=vO.xz*vec2(.33,.42);p.y+=vO.y*.30;float row=floor(p.y);p.x+=.5*mod(row,2.)+.18*sin(row*2.7);vec2 c=fract(p)-.5;vec2 e=smoothstep(.5,.30,abs(c));float h=e.x*e.y;
  normal=normalize(normal+normalMatrix*vec3(c.x*(1.-e.x)*2.2,0.,c.y*(1.-e.y)*2.2));diffuseColor.rgb*=.35+.75*h;roughnessFactor=mix(.85,roughnessFactor,h);}`);
const SAPPHIRE = {}, gem = (kind, color, planes) => {
  if (kind !== 'sapphire') return gemMat(planes, { ior: [2.39, 2.42, 2.47], bounces: kind === 'brilliant' ? 6 : 4, gain: 1.35 });
  const c = new THREE.Color(color), m = Math.max(c.r, c.g, c.b); return SAPPHIRE[color] ??= gemMat(planes, { ior: [1.76, 1.77, 1.785], tint: [c.r / m, c.g / m, c.b / m].map(v => Math.max(.02, v * .97)), absorb: 3, bounces: 5, gain: 1.75, under: [.34, .27, .25] });
};

/* ---------- 載入 ---------- */
const load = $('load');
const [kin, gltf] = await Promise.all([
  fetch('./kin.json').then(r => r.json()),
  (async () => {
    const r = await fetch('./watch.json'), rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; load.textContent = `正在組裝機芯 ${(n / 1e6).toFixed(1)} MB`; }
    const b = atob(JSON.parse(await new Blob(parts).text()).glb), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new GLTFLoader().parseAsync(u.buffer, '');
  })()
]);
const root = gltf.scene.getObjectByName('watch') || gltf.scene.children[0];
root.rotation.set(0, 0, 0); root.scale.setScalar(1); root.position.set(0, 0, 0); watch.add(root);   // 毫米;z 朝錶面
const J = {}, layers = {}, hit = { hands: [], crown: [], slide: [] };
root.traverse(o => { if (o.name.startsWith('J_')) J[o.name.slice(2)] = o; });
const meshes = [], strap = [], onStem = m => { for (let p = m.parent; p; p = p.parent) if (p === J.crown_turn) return true; return false; }; root.traverse(o => { if (o.isMesh) meshes.push(o); });
for (const m of meshes) {
  const d = m.userData.mat ? m.userData : m.parent.userData, k = d.mat, l = d.layer;
  m.material = d.planes ? gem(k, d.color, d.planes) : M[k] || M.steel;
  m.castShadow = !/crystal|bezel/.test(l) && !d.planes && k !== 'crystal' || k === 'brilliant'; m.receiveShadow = !d.planes && k !== 'crystal';
  if (k === 'opal') { m.geometry.translate(0, 0, -4.4); m.position.z += 4.4; }
  if (k === 'crystal') m.renderOrder = 5; if (k === 'strap') strap.push(m);
  if (!onStem(m)) (layers[l] ??= []).push([m, m.position.z]);
  if (k === 'hand') hit.hands.push(m); if (onStem(m) && l === 'case') hit.crown.push(m); if (m.parent === J.slide_travel) hit.slide.push(m);
}
{ // 琺瑯時標圈的印刷:分鐘軌與數字
  const s = 2048, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), k = s / 38; g.translate(s / 2, s / 2); g.fillStyle = g.strokeStyle = '#fff';
  g.textAlign = 'center'; g.textBaseline = 'middle'; await document.fonts?.ready; g.font = `500 ${1.02 * k}px "Noto Serif TC",serif`;
  for (let i = 0; i < 60; i++) { g.save(); g.rotate(i * 6 * RAD); if (i % 5) { g.beginPath(); g.arc(0, -17.95 * k, .07 * k, 0, 7); g.fill(); } g.restore(); }
  for (const r of [15.78, 18.28]) { g.lineWidth = .045 * k; g.beginPath(); g.arc(0, 0, r * k, 0, 7); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  const m = new THREE.MeshPhysicalMaterial({ color: 0xf3b999, metalness: 1, roughness: .2, alphaMap: t, transparent: true, depthWrite: false, emissive: 0x4fe0ff, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  M.print = m; const ring = new THREE.Mesh(new THREE.RingGeometry(15.6, 18.4, 160), m); { const p = ring.geometry.attributes.position, uv = ring.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 38 + .5, p.getY(i) / 38 + .5); }
  ring.position.z = 3.705; root.add(ring); (layers.chapter ??= []).push([ring, 3.705]);
}

/* ---------- 錶的狀態 ---------- */
const RESERVE = 53;      // 6.6 mainspring turns x 8 h, from the CAD power calculation
const S = { sim: 0, speed: 1, beat: 0, hand: 0, reserve: RESERVE, wind: 0, crownOut: false, crownX: 0, setTurn: 0, orbit: 0 };
const minutes = () => mod(-S.hand / 6, 720);                      // 指針位置換算成 12 小時制的分鐘
const E0 = kin.escape.beats[0], E1 = kin.escape.beats[1], perOsc = E0.at(-1) + E1.at(-1);
const look = (t, x) => { const i = clamp(x, 0, 1) * (t.length - 1), a = Math.floor(i), b = Math.min(a + 1, t.length - 1); return t[a] + (t[b] - t[a]) * (i - a); };
const HZ = 3, LIFT = 24, amp = () => { const u = RESERVE - S.reserve; return u < 24 ? 323 - u * 59 / 24 : Math.max(60, 264 - (u - 24) * 3); };   // 擺幅取自動力計算(預期摩擦):滿鍊 323°、24 小時 264°、36 小時 228°
/* 由模擬秒數求擒縱狀態:擺輪弦擺,每次過中點時推動擒縱叉,擒縱輪前進一格 */
function escapement(sim) {
  const ph = sim * HZ, n = Math.floor(ph + .25), f = ph + .25 - n;   // f=0 擺到負端,.25 向上過中點,.75 向下過中點
  const phi = -amp() * Math.cos(f * 2 * Math.PI), c = (clamp(phi / LIFT, -1, 1) + 1) / 2;
  const up = f < .5; return { phi, lever: -10.2 * c, esc: n * perOsc + (up ? look(E0, c) : E0.at(-1) + look(E1, 1 - c)), beat: n * 2 + (up ? (c > .5 ? 1 : 0) : (c > .5 ? 1 : 2)) };
}
const baseEsc = escapement(0).esc;
function setTime(min) { S.hand = -mod(min, 720) * 6; S.handBase = S.hand - S.orbit / 6; }
function advance(dt) {
  if (S.reserve > 0) { S.sim += dt; S.reserve = Math.max(0, S.reserve - dt / 3600); }
  const e = escapement(S.sim); S.e = e; S.orbit = -(e.esc - baseEsc) / 90 + S.orbit0;
  S.hand = S.handBase + S.orbit / 6;
}
S.orbit0 = 0; S.handBase = 0;
{ const d = new Date(), m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; S.orbit0 = -mod(m, 10) * 36; S.orbit = S.orbit0; setTime(m); }
const starAngle = min => { const h = Math.floor(min / 60), sec = (min - h * 60) * 60, T = kin.star, at = s => look(T.a, (s - T.t0) / (T.dt * (T.a.length - 1))); return sec < 1800 ? h * 30 + (sec <= -T.t0 ? at(sec) : 30) - 30 : h * 30 + (sec - 3600 >= T.t0 ? at(sec - 3600) : 0); };

/* ---------- 三問:每一響都由齒、撥片、盤的真實位置觸發 ---------- */
const R = { phase: 'rest', t: 0, arbor: 0, gov: 0, iso: -.6, seen: {} };
function announce() { // 以指針位置查出三支齒條實際落在哪一階;換分前幾秒會提早一分,這是機構本身的行為
  const m = Math.floor(minutes() + 1e-6), t = Math.floor(minutes() % 60 * 60), n = kin.near[t], h = mod(Math.floor(m / 60) + (n ? n[0] : 0), 12) || 12, q = n ? n[1] : Math.floor(m % 60 / 15), k = n ? n[2] : m % 15;
  return { h, q, m: k, hour: kin.hour[h - 1], lowQuarter: kin.lowQuarter[q], highQuarter: kin.highQuarter[q], minute: kin.minute[k] };
}
function chime() { if (R.phase !== 'rest') return; audio(); R.call = announce(); R.phase = 'wind'; R.t = 0; $('chime').disabled = true; say(`${R.call.h} 時 ${R.call.q} 刻 ${R.call.m} 分`); }
const RACKS = [['hour', 'hour_trip_turn', 0], ['lowQuarter', 'low_quarter_trip_turn', 0], ['highQuarter', 'high_quarter_trip_turn', 1], ['minute', 'minute_trip_turn', 1]];
function repeater(dt) {
  const c = R.call; if (R.phase === 'rest') return; const W = c.hour.W;
  if (R.phase === 'wind') { R.t += dt / 1.15; const e = R.t >= 1 ? 1 : R.t * R.t * (3 - 2 * R.t); R.arbor = W * e; if (R.t >= 1) { R.phase = 'free'; R.t = 0; R.seen = {}; } }
  else if (R.phase === 'free') { R.t += dt / .16; R.iso = -.6 + 11.1 * Math.min(1, R.t); if (R.t >= 1) R.phase = 'run'; }   // 滑桿推到底,隔離桿才放開四片撥片
  else { const v = 15.5 * Math.min(1, .25 + (W - R.arbor) / 12), was = R.arbor; R.arbor = Math.max(0, R.arbor - v * dt); R.gov -= was - R.arbor; R.iso = R.arbor >= 16 ? 10.5 : look(kin.reset, R.arbor / 16); if (R.arbor <= 0) { R.phase = 'rest'; $('chime').disabled = false; } }
}
function strikeParts() {
  const c = R.call, a = R.arbor, h = [0, 0], m = c ? Math.min(a, c.minute.W) : 0, q = c ? Math.min(a, c.lowQuarter.W) : 0;
  rot('strike', a); rot('slide_lever', -a / 7.5); rot('slide_travel', -.0362 * a); rot('minutes_fall', m); rot('minute_rack_turn', -.1323529 * m); rot('quarters_fall', q); rot('quarter_rack_turn', -.1323529 * q);
  rot('governor_1', R.gov); rot('governor_2', -9 * R.gov); rot('governor_3', 64.8 * R.gov); rot('governor_spin', -453.6 * R.gov);
  rot('isolator_turn', R.iso); rot('aon_press', c ? -1.12 * clamp((a - c.hour.W + kin.push) / kin.push, 0, 1) * .85 : 0);
  const bar = look(kin.bar, (R.iso + 1) / 11.5);
  for (const [k, j, side] of RACKS) {
    let u = -kin.fold; if (R.phase === 'run' || R.phase === 'free') { const f = k === 'hour' ? a : k === 'minute' ? m : q, T = c[k]; u = T.v[clamp(Math.round((T.W - f) / T.step), 0, T.v.length - 1)]; if (R.phase === 'run') { const n = T.blows.filter(b => f <= b).length; if (n > (R.seen[k] || 0)) strike(side); R.seen[k] = n; } }
    u = Math.min(u, bar); rot(j, u); h[side] = Math.max(h[side], u);
  }
  rot('low_strike', h[0]); rot('high_strike', h[1]);
}

/* ---------- 聲音:音簧的非諧和泛音 ---------- */
let ac, out, tickOn = false;
function audio() { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); const c = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = .5; out.connect(c).connect(ac.destination);
  const n = ac.sampleRate * 2.2, b = ac.createBuffer(2, n, ac.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4; } const v = ac.createConvolver(), g = ac.createGain(); v.buffer = b; g.gain.value = .22; out.connect(v).connect(g).connect(c); } ac.resume(); }
function strike(side) {
  (side ? (U.uHit.value.y = 0) : (U.uHit.value.x = 0)); if (!ac) return; const t = ac.currentTime, f0 = side ? 1396.9 : 1108.7;
  for (const [r, a, d] of [[.5, .16, 2.6], [1, .5, 2.2], [1.006, .25, 1.9], [2.02, .2, 1.3], [2.76, .22, .9], [4.1, .09, .5], [5.4, .08, .32], [8.9, .05, .12]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f0 * r; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * .5, t + .002); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); }
}
let nb; function tick() { if (!nb) { nb = ac.createBuffer(1, ac.sampleRate * .03, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 90); } const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 2; g.gain.value = .35; s.connect(f).connect(g).connect(out); s.start(); }

/* ---------- 姿勢 ---------- */
function rot(name, deg) { const o = J[name]; if (o) name === 'crown_turn' ? (o.rotation.x = deg * RAD) : (o.rotation.z = deg * RAD); }
let blur = 0;
function pose() {
  const th = S.orbit, e = S.e, b = S.hand;
  rot('orbit', th); rot('train', -th / 6); rot('barrel_turn', th / 48); rot('cage', 9 * th); rot('planet_1', 9 * th); rot('planet_2', 9 * th);
  rot('escape', 90 * th); rot('lever', e.lever); rot('balance_swing', 90 + e.phi);
  rot('minute_hand', b); rot('friction', -b); rot('minute_wheel_turn', -b / 3); rot('hour_hand', b / 12); rot('setting', .6 * b); rot('hour_jump', starAngle(minutes()));
  rot('winding', S.wind); rot('crown_wheel_turn', -1.6875 * S.wind); rot('crown_turn', -3.17647 * S.wind); { const p = S.crownX; J.stem_pull.position.x = stem0 + .8 * p; J.stem_pull.rotation.x = S.setTurn * RAD; J.clutch_slide.position.x = clutch0 - .75 * p; J.clutch_slide.rotation.x = S.setTurn * RAD; rot('yoke_turn', 11.95 * p); rot('setting_lever_turn', -11.31 * p); }
  rot('click_lift', 6 * Math.abs(Math.sin(S.wind * 72 * RAD / 2))); strikeParts();
  const O = U.uOcc.value; for (let i = 0; i < 3; i++) { const a = (th + i * 120) * RAD; O[i].set(8.4 * Math.cos(a), 8.4 * Math.sin(a), [4.9, 3.2, 3][i]); }
}
const stem0 = J.stem_pull.position.x, clutch0 = J.clutch_slide.position.x;

/* ---------- 視角 ---------- */
const V = { yaw: -.42, pitch: -.5, dist: 135, tx: 0, ty: 0, tz: 0, ex: 0 }, G = { ...V }, vel = { x: 0, y: 0 };
const VIEWS = { 正面: { yaw: 0, pitch: -.06, dist: 138 }, 斜側: { yaw: .62, pitch: -.2, dist: 146 }, 陀飛輪: { yaw: .25, pitch: -.34, dist: 40, follow: true }, 機芯: { yaw: Math.PI - .22, pitch: .2, dist: 118, bare: true } };
let follow = false, bare = false, idle = 0;
const LIFTS = { crystal: 62, bezel: 47, hands: 40, chapter: 32, orbit: 21, gongs: 13, dial: 7, plate: 0, train: -8, works: -17, bridges: -28, back: -40, case: 0 };
function view(n) { const v = VIEWS[n]; G.yaw = v.yaw + Math.round((V.yaw - v.yaw) / (2 * Math.PI)) * 2 * Math.PI; G.pitch = v.pitch; G.dist = v.dist; follow = !!v.follow; bare = !!v.bare; vel.x = vel.y = 0; idle = 0; for (const b of $('views').children) b.setAttribute('aria-pressed', b.textContent === n); }
function place(dt) {
  if (!drag) { G.yaw += vel.x * dt; G.pitch += vel.y * dt; const k = Math.exp(-2.4 * dt); vel.x *= k; vel.y *= k; idle += dt; }
  const k = 1 - Math.exp(-dt * 9), s = 1 - Math.exp(-dt * 4.5); V.yaw += (G.yaw - V.yaw) * k; V.pitch += (G.pitch - V.pitch) * k; V.dist += (G.dist - V.dist) * s;
  const sway = calm || drag ? 0 : Math.min(1, idle / 4) * .07, w = performance.now() / 1000;
  watch.rotation.set(-V.pitch * -1 + Math.sin(w * .5) * sway * .6, V.yaw + Math.sin(w * .37) * sway, 0, 'XYZ');
  const p = new THREE.Vector3(0, 0, 0); if (follow) { const a = S.orbit * RAD; p.set(8.4 * Math.cos(a), 8.4 * Math.sin(a), 4.8 + LIFTS.orbit * V.ex); } else p.z = 11 * V.ex; p.applyEuler(watch.rotation);
  V.tx += (p.x - V.tx) * s; V.ty += (p.y - V.ty) * s; V.tz += (p.z - V.tz) * s;
  const wide = innerWidth > 900 ? 1 : 0, fit = Math.max(1, 1.02 / camera.aspect), z = V.dist * fit * (1 + (follow ? .1 : .62) * V.ex); camera.position.set(V.tx, V.ty - (follow ? 0 : 1.5) * fit, V.tz + z); camera.setViewOffset(innerWidth, innerHeight, wide * 96, innerWidth < 620 ? 50 : 28, innerWidth, innerHeight);
  for (const m of strap) m.visible = !bare && V.ex < .03; V.ex += ($('ex').value / 100 - V.ex) * s; for (const l in layers) for (const [m, z0] of layers[l]) m.position.z = z0 + (LIFTS[l] || 0) * V.ex;
  U.uTime.value = w; U.uHit.value.x += dt; U.uHit.value.y += dt;
}

/* ---------- 操作 ---------- */
const ray = new THREE.Raycaster(), pt = new THREE.Vector2(), plane = new THREE.Plane(), ptrs = new Map(); let drag = null, pinch = 0;
const cast = e => { pt.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); camera.updateMatrixWorld(); ray.setFromCamera(pt, camera); };
function pick(e) { cast(e); const f = Math.cos(watch.rotation.y) * Math.cos(watch.rotation.x) > 0; for (const k of ['crown', 'slide', 'hands']) { if (k === 'hands' && !f) continue; if (ray.intersectObjects(hit[k], false).length) return k; }
  if (f) { const a = local(e); if (a && a.r > 3 && a.r < 16) for (const [deg, w, len] of [[S.hand, 5, 16], [S.hand / 12, 7, 11]]) if (a.r < len && Math.abs(mod(a.a - 90 - deg + 180, 360) - 180) < w) return 'hands'; } return null; }
function local(e) { cast(e); const n = new THREE.Vector3(0, 0, 1).applyQuaternion(watch.quaternion); plane.setFromNormalAndCoplanarPoint(n, n.clone().multiplyScalar(7.2)); const p = ray.ray.intersectPlane(plane, new THREE.Vector3()); if (!p) return null; watch.worldToLocal(p); return { a: Math.atan2(p.y, p.x) / RAD, r: Math.hypot(p.x, p.y) }; }
function pull(on) { S.crownOut = on; $('crown').setAttribute('aria-pressed', on); $('crown').textContent = on ? '推回錶冠' : '拉出錶冠'; }
function turnCrown(d) { if (S.crownOut) { d *= .3; S.setTurn += d; moveHands(d * 1.17); } else if (d > 0 && S.reserve < RESERVE) { const w = Math.min(d / 3.17647, (RESERVE - S.reserve) * 45); S.wind -= w; S.reserve = Math.min(RESERVE, S.reserve + w / 45); } }
function moveHands(d) { if (R.phase !== 'rest') return say('報時中,先別動指針'); S.handBase += d; S.hand += d; show(); }
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); if (ptrs.size === 2) { drag = null; pinch = gap(); return; }
  const k = pick(e); drag = { k, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, a: k === 'hands' ? local(e).a : 0, hour: k === 'hands' && nearHour(e) }; if (k === 'hands' && !S.crownOut) pull(true); vel.x = vel.y = 0; idle = 0; canvas.classList.add('grab');
});
const nearHour = e => { const a = local(e); return Math.abs(mod(a.a - 90 - S.hand / 12 + 180, 360) - 180) < Math.abs(mod(a.a - 90 - S.hand + 180, 360) - 180); };
const gap = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
canvas.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 2) { const g = gap(); zoom(pinch / g); pinch = g; return; }
  if (!drag) { canvas.classList.toggle('part', e.pointerType === 'mouse' && !!pick(e)); return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.k === 'hands') { const l = local(e); if (l) { const d = mod(l.a - drag.a + 180, 360) - 180; drag.a = l.a; moveHands(drag.hour ? d * 12 : d); } }
  else if (drag.k === 'crown') turnCrown(-dy * 1.6);
  else { const q = .0062, t = performance.now(), dt = Math.max(8, t - drag.t) / 1000; drag.t = t; G.yaw += dx * q; G.pitch += dy * q; vel.x = vel.x * .6 + dx * q / dt * .4; vel.y = vel.y * .6 + dy * q / dt * .4; for (const b of $('views').children) b.setAttribute('aria-pressed', false); }
});
const up = e => { ptrs.delete(e.pointerId); canvas.classList.remove('grab'); if (!drag) return; const d = drag; drag = null; if (d.moved < 6) { if (d.k === 'crown') pull(!S.crownOut); if (d.k === 'slide') chime(); } if (performance.now() - d.t > 90 || d.k) vel.x = vel.y = 0; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
const zoom = f => { G.dist = clamp(G.dist * f, 26, 260); idle = 0; };
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0011)); }, { passive: false });
canvas.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 60, ArrowDown: -60 }[e.key]; if (k) { e.preventDefault(); moveHands(-6 * k); } if (e.key === ' ') { e.preventDefault(); chime(); } });

let noteT; const say = t => { $('note').textContent = t; clearTimeout(noteT); noteT = setTimeout(() => { $('note').textContent = HINT; }, 9000); };
const HINT = '拖曳錶身轉動,拖曳指針或錶冠調時,推左下滑桿報時。'; $('note').textContent = HINT;
let pm = null, shown = ''; const show = () => { const m = Math.floor(minutes() + 1e-6), h = Math.floor(m / 60); if (pm === null) pm = new Date().getHours() >= 12; if (shown !== '') { const was = +shown; if (was >= 660 && m < 60 || was < 60 && m >= 660) pm = !pm; } shown = String(m); const s = String(h + (pm ? 12 : 0)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); if (document.activeElement !== $('clock') && $('clock').value !== s) $('clock').value = s; $('pr').textContent = S.reserve > 0 ? `${S.reserve.toFixed(1)} 小時` : '已停,請轉錶冠'; };
let glide = null; const goTo = (m, isPm) => { if (R.phase !== 'rest') return say('報時中,請稍候'); const d = mod(m - minutes() + 360, 720) - 360; pm = isPm; glide = { left: -d * 6, pm: isPm }; };
$('clock').addEventListener('change', e => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) goTo((h % 12) * 60 + m, h >= 12); });
$('now').onclick = () => { const d = new Date(); goTo((d.getHours() % 12) * 60 + d.getMinutes() + d.getSeconds() / 60, d.getHours() >= 12); };
$('crown').onclick = () => pull(!S.crownOut); $('chime').onclick = chime;
const group = (id, names, on, first) => { for (const n of names) { const b = document.createElement('button'); b.textContent = n; b.setAttribute('aria-pressed', n === first); b.onclick = () => { for (const c of $(id).children) c.setAttribute('aria-pressed', c === b); on(n); }; $(id).append(b); } };
group('views', Object.keys(VIEWS), view, '斜側');
group('metals', Object.keys(CASE), n => { M.plat.color.set(CASE[n][0]); M.plat.roughness = CASE[n][1]; U.uCaseIri.value = n === '虹彩氧化' ? 1 : 0; }, '鉑金');
const SPEED = { '1/20': .05, 實速: 1, '60 倍': 60 }; group('speeds', Object.keys(SPEED), n => { S.speed = SPEED[n]; }, '實速');
$('nm').oninput = e => { U.uPitch.value = +e.target.value; $('nmv').textContent = e.target.value + ' nm'; }; $('nm').oninput({ target: $('nm') });
$('ex').oninput = e => { $('exv').textContent = e.target.value + '%'; }; $('ex').oninput({ target: $('ex') });
$('ex').addEventListener('change', e => { if (+e.target.value > 20 && Math.abs(G.pitch) < .7) (G.pitch = -1.2, G.yaw = -.35); });
let lamp = 1; $('lamp').onclick = e => { const on = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', on); lamp = on ? 0 : 1; };
$('tick').onclick = e => { audio(); tickOn = !tickOn; e.target.setAttribute('aria-pressed', tickOn); };
$('tune').onclick = () => { const o = $('side').classList.toggle('open'); $('tune').setAttribute('aria-expanded', o); };

/* ---------- 迴圈 ---------- */
function size() { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio, w * h > 2.2e6 ? 1 : 1.6); renderer.setPixelRatio(r); renderer.setSize(w, h, false); composer.setPixelRatio(r); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); } addEventListener('resize', size); size();
let L = 1, lastBeat = 0;
function step(dt) {
  const n = S.speed; advance(dt * n);
  if (glide) { const d = Math.sign(glide.left) * Math.min(Math.abs(glide.left), Math.max(40, Math.abs(glide.left) * 3.2) * dt); glide.left -= d; S.handBase += d; S.hand += d; S.setTurn += d / 1.17; if (Math.abs(glide.left) < 1e-4) { pm = glide.pm; glide = null; } }
  S.crownX += ((S.crownOut || glide ? 1 : 0) - S.crownX) * Math.min(1, dt * 10);
  repeater(dt); pose(); if (S.e.beat !== lastBeat) { lastBeat = S.e.beat; if (tickOn && ac && n <= 1 && S.reserve > 0) tick(); }
  L += (lamp - L) * Math.min(1, dt * 3); U.uLume.value = 1 - L; U.uEnvI.value = .025 + .975 * L; scene.environmentIntensity = .03 + .97 * L; key.intensity = 1.5 * L; rim.intensity = .7 * L; scene.backgroundIntensity = .12 + .88 * L; M.print.emissiveIntensity = (1 - L) * 1.6; M.hand.emissive.set(0x2fd0ff); M.hand.emissiveIntensity = (1 - L) * .55;
  if (!glide) show(); place(dt); renderer.toneMappingExposure = .60 + .25 * clamp((V.dist - 45) / 75, 0, 1);   // 近拍收曝光
}
let t0 = performance.now(), frames = 0;
function frame(t) { const dt = Math.min(.05, (t - t0) / 1000); t0 = t; step(dt); composer.render(); if (++frames === 3) load.classList.add('off'); requestAnimationFrame(frame); }
view('斜側'); Object.assign(V, { yaw: 1.3, pitch: -.1, dist: 190 }); requestAnimationFrame(frame);
window.morphoWatch = { S, R, V, G, U, M, J, view, chime, goTo, step, pull, shot() { composer.render(); return canvas.toDataURL('image/png'); } };
