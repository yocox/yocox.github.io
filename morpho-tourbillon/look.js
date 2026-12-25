// 外觀:錶殼顏色與盤面各自可選,同一套機構。黑盤是奈米碳管黑,只有貼鱗片的地方有結構色。
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { metal, hook, glassMat, U } from './materials.js';

/* ---------- 盤面 ---------- */
// 光柵繞射 + 多層膜反射,與原版閃蝶錶面同一套物理;輸入每一點的脊線方向 gO、傾角 tilt、亂數 rnd/rnd2
const GRATING = (gain, base, lod = '3.4') => `
  normal=normalize(normal+normalMatrix*tilt);
  vec3 Nw=inverseTransformDirection(normal,viewMatrix),Vw=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
  vec3 g=normalize(inverseTransformDirection(normalize(normalMatrix*gO),viewMatrix));g=normalize(g-Nw*dot(g,Nw));vec3 G=cross(Nw,g);
  float vG=dot(Vw,G),vg=dot(Vw,g),ct=max(dot(Nw,Vw),0.),cr=sqrt(1.-(1.-ct*ct)/2.43);
  float lp=lam0*(uPitch/820.*.45+.55)*cr;vec3 dif=vec3(0.);float pit=uPitch*(1.+(rnd2-.5)*spread);float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  for(int o=0;o<4;o++){float ord=o==0?1.:o==1?-1.:o==2?2.:-2.;float ef=abs(ord)>1.5?.45:1.;
    for(int k=0;k<8;k++){float lam=405.+36.*(float(k)+jit);float s=ord*lam/pit-vG;float l2=s*s+vg*vg;
      if(l2<.97){vec3 L=G*s-g*vg+Nw*sqrt(1.-l2);float mb=(lam-lp)/62.;dif+=spectral(lam)*ef*(${base}+1.5*exp(-mb*mb))*textureLod(uCube,L,${lod}).rgb;}}}
  dif*=uEnvI*${gain};
  vec3 brag=spectral(clamp(lp,432.,690.))*.8+spectral(clamp(lp-26.,424.,690.))*.5;`;
const OCC = `for(int i=0;i<3;i++){float dd=length(P-uOcc[i].xy);gOcc*=mix(.5,1.,smoothstep(uOcc[i].z*.35,uOcc[i].z*1.5,dd));}`;

/* 藍色的海:整面一片連續的閃蝶藍,中心亮、往外沉下去 */
function sheet() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: .34, envMapIntensity: .9, clearcoat: .25, clearcoatRoughness: .06 });
  hook(m, 'sheet', `
    vec2 P=vO.xy;float r=length(P),a=atan(P.y,P.x)/6.28318+.5;vec3 er=vec3(P/r,0.),et=vec3(-er.y,er.x,0.);
    float f1=vn(vec2(a*620.,r*.10),620.),f2=vn(vec2(a*210.,r*.16+5.),210.),rnd=.5,rnd2=f1,spread=.006;
    vec3 tilt=et*((f1-.5)*.030+(f2-.5)*.012)+er*.02;vec3 gO=er;float lam0=mix(476.,446.,smoothstep(4.,15.6,r));
    ${GRATING('.050*vec3(.22,.55,1.2)', '.015', '5.6')}
    float deep=mix(1.,.20,smoothstep(5.,15.8,r));
    diffuseColor.rgb=brag*vec3(.16,.46,1.10)*(.20+.80*deep)*(.95+.10*f1);
    ${OCC}
    gLate=(dif*(.35+.65*deep)+brag*vec3(.03,.24,.72)*.42*deep*uEnvI*pow(max(ct,.05),.5));
    totalEmissiveRadiance+=uLume*vec3(.0,.02,.05);`);
  return m;
}

/* 黑盤上的鱗片:對數螺旋排列的小鱗片,density 決定每片在不在、多大;hue 決定波長;gate 決定從哪個角度看得到 */
const black = () => new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 1, roughness: 1, envMapIntensity: 1 });
const HASH = 'uniform sampler2D uWing;float hq(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}';
function scales(key, N, density, hue, gate = 'float gate=1.;', line = '0.') {
  const m = black();
  hook(m, key, `
    vec2 P=vO.xy;float r=length(P),a=atan(P.y,P.x);const float N=${N}.;const float R=.74;
    vec2 uv=vec2(a,log(r))*N/6.2831853;float j0=floor(uv.y/.5);vec2 q=vec2(0.),id=vec2(0.);float on=0.,edge=1.;
    for(int i=0;i<6;i++){float jj=j0-2.+float(i),off=.5*mod(jj,2.),cx=floor(uv.x-off+.5)+off;vec2 ii=vec2(mod(cx+N,N),jj);
      float ca=cx*6.2831853/N,cr0=exp(jj*.5*6.2831853/N),d=0.;      // 這片鱗片的中心
      ${density}
      if(hq(ii+3.7)>d*1.55)continue;
      float size=R*mix(.42,1.,smoothstep(.02,.55,d));vec2 qq=vec2(uv.x-cx,uv.y-jj*.5);float l=length(qq*vec2(.80,1.22));
      if(l<size){q=qq/size;id=ii;on=1.;edge=l/size;break;}}
    float rnd=hq(id+3.7),rnd2=hq(id*1.7+9.1),spread=.16;vec3 er=vec3(P/r,0.),et=vec3(-er.y,er.x,0.);
    ${gate}
    vec3 tilt=on*(et*(q.x*.05+(rnd-.5)*.16)+er*(q.y*.05+(rnd2-.5)*.13+.03));vec2 fan=normalize(vec2(q.x*.5+(rnd-.5)*.5,1.));vec3 gO=et*fan.x+er*fan.y;
    ${hue}lam0+=(rnd-.5)*14.;
    ${GRATING('.14*vec3(.75,.72,1.10)', '.16')}
    float body=on*(1.-smoothstep(1.-fwidth(edge)*1.5-.05,1.,edge))*gate,ln=${line};body=max(body,ln);
    rnd2=mix(rnd2,1.,ln);diffuseColor.rgb=brag*vec3(.40,.60,1.15)*(.45+.5*rnd2)*body;roughnessFactor=mix(1.,.28,body);
    ${OCC}
    gOcc*=body;
    gLate=body*(1.+.9*ln)*(dif+brag*vec3(.22,.42,1.)*(.40+.45*rnd2)*uEnvI*pow(max(ct,.05),.35));
    totalEmissiveRadiance+=body*uLume*vec3(.05,.10,.30);`, HASH);
  return m;
}
/* 飄散鱗片:0 = 左下起點,順時針到 1 = 右上末端 */
const drift = () => scales('drift', 216, `float s=mod(4.62-ca+6.2831853,6.2831853)/4.7;
      float rc=mix(15.3,11.2,pow(clamp(s,0.,1.),1.8)),in0=mix(2.4,5.4,sin(3.1416*pow(clamp(s,0.,1.),.8))*.9),x=(rc-cr0)/in0;
      d=s<=1.?smoothstep(-.06,.03,x)*pow(clamp(1.-x,0.,1.),2.1)*smoothstep(0.,.42,s)*pow(max(1.-s,0.),1.15)*1.5:0.;
      d+=s<=1.?.022*exp(-pow((x-.7)/.8,2.))*smoothstep(0.,.3,s)*(1.-s*s):0.;`,
  'float s1=clamp(mod(4.62-a+6.2831853,6.2831853)/4.7,0.,1.);float lam0=mix(500.,428.,smoothstep(.1,.85,s1));');
/* 隱藏蝴蝶:正面看全黑;偏開十幾度後從身體往翅尖亮起來 */
const hidden = () => scales('hidden', 280, 'vec2 cc=cr0*vec2(cos(ca),sin(ca));d=texture2D(uWing,cc/32.+.5).r*.62;',
  'float lam0=mix(498.,436.,smoothstep(4.,14.5,r));',
  'vec3 vo=normalize(vViewPosition)*normalMatrix;float ang=acos(clamp(normalize(vo).z,-1.,1.))*57.29578;float gate=smoothstep(13.,22.,ang-abs(P.x)*.30-(rnd2-.5)*5.)*(1.-.75*smoothstep(48.,66.,ang));', 'texture2D(uWing,P/32.+.5).g*gate');
/* 極細光弧:在陀飛輪走的圓外面,所以永遠不會被擋住 */
function arc() {
  const m = black();
  hook(m, 'arc', `
    vec2 P=vO.xy;float r=length(P),a=atan(P.y,P.x),s=mod(4.45-a+6.2831853,6.2831853)/4.9,rnd=.5,rnd2=.5,spread=0.;
    vec3 er=vec3(P/r,0.),et=vec3(-er.y,er.x,0.);
    float hw=s<1.?.17*pow(sin(3.1416*pow(s,.72)),1.3):0.,px=fwidth(r);
    float body=smoothstep(px,-px,abs(r-14.2)-hw)*smoothstep(0.,.03,hw);
    vec3 tilt=er*(r-14.2)*.5;vec3 gO=er;float lam0=mix(506.,426.,smoothstep(.05,.92,s));
    ${GRATING('.16*vec3(.75,.75,1.10)', '.12', '4.5')}
    diffuseColor.rgb=brag*vec3(.40,.62,1.15)*body;roughnessFactor=mix(1.,.25,body);gOcc*=body;
    gLate=body*(dif+brag*vec3(.30,.55,1.15)*uEnvI*pow(max(ct,.05),.3));
    totalEmissiveRadiance+=body*uLume*vec3(.06,.14,.40);`);
  return m;
}
/* 翅膀的形狀:紅 = 鱗片密度,綠 = 翅緣與翅脈的細線(連續的線讓被齒輪擋住的地方眼睛也能接起來)。畫布 32 mm 見方 */
function wingMap() {
  const n = 2048, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = g.lineJoin = 'round';
  const fore = new Path2D('M1.4 1.6 C3 6 5.8 10.6 10.2 11.5 C11.9 11.7 12.8 10.4 12.9 8.5 C13 5.6 12.4 2.7 10.8 .8 C7.6 -.3 4.2 0 1.4 1.6 Z'), hind = new Path2D('M1.6 -.2 C4.8 -1.2 8.6 -1 11.2 -.5 C12.9 -2.2 13.1 -5.2 11.7 -7.8 C10.2 -10.6 8 -12.9 6 -12.9 C4.5 -12.8 4.7 -11 3.9 -8.9 C3 -6.5 2 -3.6 1.6 -.2 Z');
  const wings = [[fore, [1.4, 1.6], [[7.2, 10.2], [11, 11.3], [12.9, 8.2], [12.6, 4.6]]], [hind, [1.6, -.2], [[12.4, -2.4], [12.4, -6.2], [9.6, -10.8], [6, -12.8]]]];
  for (const sx of [1, -1]) {
    g.setTransform(sx * n / 32, 0, 0, -n / 32, n / 2, n / 2);
    for (const [p] of wings) { g.fillStyle = '#f00'; g.fill(p); g.save(); g.clip(p); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3.4; g.stroke(p); g.restore(); }
    for (const [p, o, veins] of wings) {
      g.strokeStyle = '#0f0'; g.lineWidth = .20; g.stroke(p); g.save(); g.clip(p); g.lineWidth = .11;
      for (const [x, y] of veins) { g.beginPath(); g.moveTo(...o); g.quadraticCurveTo((o[0] + x) / 2 + (y > 0 ? -.5 : .5), (o[1] + y) / 2 + .5, x, y); g.stroke(); } g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

/* ---------- 零件 ---------- */
const lathe = (pts, seg = 256) => { const g = new THREE.LatheGeometry([...pts].reverse().map(p => new THREE.Vector2(...p)), seg); g.rotateX(Math.PI / 2); return g; };
const crisp = p => lathe(p.flatMap(q => [q, q]));                                             // 每個轉角都是俐落的稜線
/* 細殼:機芯最外緣半徑 18.43,錶殼內孔 18.5。原本為了鑲寶石做到半徑 23.1,現在收到 20.9(直徑 46.2 → 41.8 mm) */
const SLIM = 2.2;
const lipGeo = () => crisp([[18.85, 4.4], [18.85, 5.5], [18.98, 5.64], [19.5, 5.64], [20.3, 4.84], [20.3, 4.4]]);
const flankGeo = () => { const p = []; for (let i = 0; i <= 16; i++) { const z = -5.1 + 8.3 * i / 16; p.push([20.9 - .16 * ((z + .95) / 4.15) ** 2, z]); }          // 微鼓的霧面側邊
  return lathe([[20.05, -6.5], [20.05, -6.5], ...[p[0], p[0]], ...p.slice(1, -1), p.at(-1), p.at(-1), [20.3, 4.0], [20.3, 4.0], [20.3, 4.4]].reverse()); };
const boreGeo = () => crisp([[20.3, 4.4], [18.9, 4.4], [18.9, 3.9], [18.5, 3.9], [18.5, 3.4], [17.75, 3.4], [17.75, 0], [18.5, 0], [18.5, -6.5], [20.05, -6.5]].reverse());
const lugGeo = (side, x) => { const v = (y, z) => new THREE.Vector2(side * y, z), q = new THREE.Shape(); q.moveTo(side * 17.6, 2.3); q.splineThru([v(20.9, 1.2), v(23.8, -2.1), v(25, -6.3)]); q.lineTo(side * 23.2, -6.8); q.splineThru([v(20.6, -5.6), v(17.6, -5.3)]); q.closePath();
  const g = new THREE.ExtrudeGeometry(q, { depth: 1.7, bevelEnabled: true, bevelThickness: .35, bevelSize: .35, bevelOffset: -.35, bevelSegments: 1, curveSegments: 28 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getZ(i) + x, p.getX(i), p.getY(i)); return toCreasedNormals(g, .45); };
// 外圍零件跟著往內移;fn 直接改頂點
const bend = (m, fn) => { const g = m.geometry = m.geometry.clone(), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { fn(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); } p.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); };
const dialGeo = () => { const g = new THREE.RingGeometry(4.6, 16.2, 240, 24); g.translate(0, 0, .31); return g; };
// 小配重:一枚倒角圓片,坐在支架上方,細軸往下接行星齒輪
const weightGeo = () => lathe([[.001, 4.44], [1.85, 4.44], [1.85, 4.44], [2.05, 4.24], [2.05, 4.24], [2.05, 3.65], [2.05, 3.65], [.3, 3.65], [.3, .9]], 96);
// 劍形指針:中央起脊,一面亮一面暗,任何角度都讀得到
function handGeo(len, w, tail, z, h, hub) {
  const v = [], T = (a, b, c) => v.push(...a, ...b, ...c), tip = [0, len, z], L = [-w / 2, 1.6, z], Rr = [w / 2, 1.6, z], t = [0, -tail, z], c = [0, 1.6, z + h];
  T(tip, L, c); T(L, t, c); T(t, Rr, c); T(Rr, tip, c); T(tip, Rr, L); T(t, L, Rr);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  const k = lathe([[.001, z + h + .06], [hub - .14, z + h + .06], [hub - .14, z + h + .06], [hub, z + h - .06], [hub, z + h - .06], [hub, z - .02]], 64).toNonIndexed(); return [g, k];
}
const leather = color => { const m = new THREE.MeshPhysicalMaterial({ color, roughness: .72, envMapIntensity: .45, specularIntensity: .5 }); hook(m, 'leather', `{float n=vn(vO.xz*3.2+vO.y*2.1,1e4)-.5,k=vn(vO.xz*7.+vO.y*5.,1e4)-.5;normal=normalize(normal+normalMatrix*vec3(n,0.,k)*.10);diffuseColor.rgb*=.9+.25*n;}`); return m; };

export const CASES = { 白金: ['white', 0xd2d5da, .14], 玫瑰金: ['rose', 0xe3a88d, .13], 虹彩: ['iris', 0xb9bcc8, .16], 紫金: ['purple', 0x85607f, .16] };
export const DIALS = { 藍色的海: ['sea', sheet], 飄散鱗片: ['drift', drift], 極細光弧: ['arc', arc], 隱藏蝴蝶: ['hidden', hidden] };
const find = (T, k, d) => Object.keys(T).find(n => T[n][0] === k) || d;
export const fromHash = () => { const [c, d] = location.hash.slice(1).split('-'); return [find(CASES, c, '紫金'), find(DIALS, d, '飄散鱗片')]; };

export function wardrobe({ scene, root, meshes, J, M, layers, hit }) {
  const by = n => meshes.filter(m => m.name === n), put = (n, mat) => { for (const m of by(n)) m.material = mat; };
  // 舊外觀的零件:寶石圈、蝶翼、鑽石、蛋白石月亮、玫瑰金指針
  for (const m of meshes) if (/^(sapphire|brilliant|opal|morpho|hand|dial)$/.test(m.userData.mat) || /^(rose__bezel__ground|rose__orbit__planet_[12]|ruby__hands__minute_hand|plat__case__ground)$/.test(m.name)) m.removeFromParent();
  const add = (geo, mat, parent, layer, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; m.userData.layer = layer; parent.add(m); (layers[layer] ??= []).push([m, 0]); return m; };
  const shell = M.plat, satin = metal(0xffffff, .30, 'none', { iri: 'case' }), bridge = metal(0xffffff, .16, 'none', { iri: 'case' });
  add(lipGeo(), shell, root, 'bezel', false).receiveShadow = true; add(flankGeo(), satin, root, 'case'); add(boreGeo(), shell, root, 'case');
  for (const y of [1, -1]) for (const x of [11.4, -13.1]) add(lugGeo(y, x), shell, root, 'case');
  const inward = v => { const q = Math.hypot(v.x, v.y); if (q > 20) { const k = (q - SLIM) / q; v.x *= k; v.y *= k; } };
  for (const m of by('rose__case__slide_travel')) bend(m, inward);
  for (const m of by('plat__back__ground')) bend(m, v => { const q = Math.hypot(v.x, v.y); if (q > 20.05) { v.x *= 20.05 / q; v.y *= 20.05 / q; } });
  for (const n of ['steel__case__ground', 'strap__case__ground']) for (const m of by(n)) bend(m, v => { v.y -= Math.sign(v.y) * SLIM; });
  for (const n of ['rose__case__stem_pull', 'cabochon__case__stem_pull']) for (const m of by(n)) bend(m, v => { v.x -= SLIM; v.y *= .84; v.z *= .84; });
  for (const m of by('steel__works__stem_pull')) bend(m, v => { if (v.x > 20) v.x -= SLIM; });
  const face = add(dialGeo(), M.steel, root, 'dial', false); face.receiveShadow = true;
  const weights = [J.planet_1, J.planet_2].map(j => add(weightGeo(), M.steel, j, 'orbit'));
  M.hand = metal(0xd9dce1, .12); const [hg, hk] = handGeo(9.7, 1.25, 2.6, 6.76, .30, 1.0), [mg, mk] = handGeo(15.0, 1.0, 3.0, 7.28, .28, .8);
  hit.hands = [[hg, J.hour_hand], [hk, J.hour_hand], [mg, J.minute_hand], [mk, J.minute_hand]].map(([g, j]) => add(g, M.hand, j, 'hands'));
  for (const n of ['rose__case__stem_pull', 'cabochon__case__stem_pull', 'rose__case__slide_travel']) put(n, shell);
  { const glass = glassMat(.28); for (const m of meshes) if (m.userData.mat === 'crystal') m.material = glass; } U.uWing.value = wingMap();
  const index = meshes.filter(m => m.userData.mat === 'index').map(m => [m, m.scale.y]); for (const [m] of index) m.material = M.hand;

  const backdrop = (a, b, c) => { const k = document.createElement('canvas'); k.width = k.height = 512; const g = k.getContext('2d'), r = g.createRadialGradient(256, 215, 20, 256, 256, 370); r.addColorStop(0, a); r.addColorStop(.45, b); r.addColorStop(1, c); g.fillStyle = r; g.fillRect(0, 0, 512, 512); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const frost = metal(0xc3c8d0, .34), navy = metal(0x33425e, .30, 'circ'), navyP = metal(0x2a3850, .28), arm = metal(0x3d5078, .30);
  const dark = metal(0x26272c, .30, 'circ'), darkP = metal(0x2b2c32, .24), void_ = new THREE.MeshBasicMaterial({ color: 0x010102 });
  // 兩套機芯配色:藍盤的齒輪染藍、陀飛輪留一點暖金;黑盤的齒輪全部退進黑色,陀飛輪橋板跟錶殼同色
  const SEA = { bg: backdrop('#5b6670', '#363f48', '#15191e'), print: 0xc9d3df, index: .42, weight: arm, put: { enamel__chapter__ground: new THREE.MeshPhysicalMaterial({ color: 0x040a1c, roughness: .6, specularIntensity: .35, envMapIntensity: .5 }), perlage__plate__ground: navyP, gonggold__gongs__ground: navyP, gongblue__gongs__ground: navyP, steel__gongs__ground: navyP, rose__orbit__orbit: arm, brass__orbit__orbit: frost, brass__plate__ground: navy, steel__orbit__cage: frost, rose__orbit__cage: M.rose, brass__orbit__balance_swing: M.brass, strap__case__ground: leather(0x0c1a36), black__gongs__low_strike: navyP, black__gongs__high_strike: navyP } };
  const NIGHT = { bg: backdrop('#6a666e', '#434047', '#19181c'), print: 0x7f7886, index: .30, weight: metal(0x26272c, .28), put: { enamel__chapter__ground: void_, perlage__plate__ground: metal(0x101013, .4), gonggold__gongs__ground: void_, gongblue__gongs__ground: void_, steel__gongs__ground: void_, rose__orbit__orbit: darkP, brass__orbit__orbit: dark, brass__plate__ground: dark, steel__orbit__cage: darkP, rose__orbit__cage: bridge, brass__orbit__balance_swing: metal(0xd3ccd4, .20, 'circ'), strap__case__ground: leather(0x0b0912), black__gongs__low_strike: darkP, black__gongs__high_strike: darkP } };
  const made = {}, now = {}, note = () => { if (now.case && now.dial) history.replaceState(null, '', '#' + now.case + '-' + now.dial); };
  return {
    now,
    shell(name) { const [k, color, rough] = CASES[name]; now.case = k; for (const [m, f, r] of [[shell, 1, 0], [satin, .87, .15], [bridge, 1, .02]]) { m.color.set(color).multiplyScalar(f); m.roughness = rough + r; } U.uCaseIri.value = k === 'iris' ? 1 : 0; note(); },
    dial(name) { const [k, f] = DIALS[name], d = k === 'sea' ? SEA : NIGHT; now.dial = k; face.material = made[k] ??= f(); for (const n in d.put) put(n, d.put[n]); for (const m of weights) m.material = d.weight; for (const [m, y] of index) m.scale.y = y * d.index; scene.background = d.bg; M.print.color.set(d.print); note(); }
  };
}
