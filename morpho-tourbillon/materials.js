// 光學:攝影棚環境、金屬加工紋理、虹彩錶殼的薄膜干涉、藍寶石玻璃(盤面的結構色在 look.js)
import * as THREE from 'three';

const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// 2D value noise,x 方向以 per 為週期(讓環形紋理沒有接縫)
float vn(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float x0=mod(i.x,per),x1=mod(i.x+1.,per);
  return mix(mix(h21(vec2(x0,i.y)),h21(vec2(x1,i.y)),f.x),mix(h21(vec2(x0,i.y+1.)),h21(vec2(x1,i.y+1.)),f.x),f.y);}
// 可見光波長(nm) → 線性 RGB
vec3 bump3(vec3 x,vec3 y){return clamp(1.-x*x-y,0.,1.);}
vec3 spectral(float w){float x=(w-400.)/300.;if(x<0.||x>1.)return vec3(0.);
  vec3 c=bump3(vec3(3.54585104,2.93225262,2.41593945)*(x-vec3(.69549072,.49228336,.27699880)),vec3(.02312639,.15225084,.52607955))
        +bump3(vec3(3.90307140,3.21182957,3.96587128)*(x-vec3(.11748627,.86755042,.66077860)),vec3(.84897130,.88445281,.73949448));
  return c*c;}
`;

/* ---------- 攝影棚:柔光箱都是解析式畫在天球上 ---------- */
export function makeEnv(renderer) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 d;
    float box(vec3 v,vec3 c,vec2 h,float s,float roll){c=normalize(c);float k=dot(v,c);if(k<=0.)return 0.;
      vec3 x=normalize(cross(abs(c.y)>.95?vec3(0,0,-1):vec3(0,1,0),c)),y=cross(c,x);vec2 p=vec2(dot(v,x),dot(v,y))/k;
      float a=cos(roll),b=sin(roll);p=mat2(a,b,-b,a)*p;vec2 q=smoothstep(h+s,h-s,abs(p));return q.x*q.y;}
    void main(){vec3 v=normalize(d);
      vec3 c=mix(vec3(.030,.018,.026),vec3(.24,.21,.23),smoothstep(-.8,.9,v.y));
      c+=vec3(.52,.47,.47)*exp(-3.2*(1.-v.z))*(.55+.45*smoothstep(-.35,.5,v.y+v.x*.4));
      {vec3 k=normalize(vec3(-.55,.75,.62));float g=smoothstep(.78,1.,dot(v,normalize(k+vec3(-.22,.16,-.1))));c+=vec3(1.,.95,.89)*mix(.55,4.6,g*g)*box(v,vec3(-.55,.75,.62),vec2(.50,.30),.10,.25);}
      c+=vec3(1.,.97,.94)*5.5*box(v,vec3(.1,1.,.12),vec2(1.3,.13),.03,0.);
      c+=vec3(.86,.93,1.)*5.5*box(v,vec3(.95,.12,.42),vec2(.09,.95),.02,.12);
      c+=vec3(1.,.96,.93)*6.*box(v,vec3(-.98,-.1,.25),vec2(.07,.8),.02,-.1);
      c+=vec3(1.,.80,.70)*3.*box(v,vec3(.25,-.8,.6),vec2(.65,.10),.05,.1);
      c+=vec3(.75,.85,1.)*3.*box(v,vec3(.45,.35,.82),vec2(.05,.34),.03,-.5);
      c+=vec3(.90,.92,1.)*2.5*box(v,vec3(0.,.35,-1.),vec2(.9,.30),.08,0.);
      for(int i=0;i<16;i++){float f=float(i),a=f*2.39996,z=1.-f/12.;vec3 p=vec3(cos(a)*sqrt(max(0.,1.-z*z)),sin(a)*sqrt(max(0.,1.-z*z)),z);
        c+=vec3(1.,.95,.9)*22.*smoothstep(.9992,.9998,dot(v,normalize(p+vec3(.03,.05,0.))));}
      gl_FragColor=vec4(c,1.);}`
  });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), mat));
  const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(.1, 100, rt).update(renderer, s);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(rt.texture).texture; pm.dispose();
  return { cube: rt.texture, env };
}

/* ---------- 共用 uniform ---------- */
export const U = {
  uCube: { value: null }, uEnvI: { value: 1 }, uTime: { value: 0 },
  uPitch: { value: 820 },                                    // 光柵週期 nm
  uCaseIri: { value: 0 },                                    // 虹彩錶殼開關
  uHit: { value: new THREE.Vector2(99, 99) },                // 距離上次敲擊秒數(低音, 高音)
  uHitA: { value: new THREE.Vector2(-11, -8) }, uHitB: { value: new THREE.Vector2(11, -8) },
  uOcc: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, // 行星在面盤上的接觸陰影 (x,y,r)
  uLume: { value: 0 },
  uWing: { value: null }                                     // 隱藏蝴蝶的翅膀形狀
};

const FINISH = {
  none: '',
  linear: `{float s=vn(vec2(vO.y*13.,vO.x*.45),1e4);d.y=(s-.5)*.34*fd(vO.y*13.);}`,
  circ: `{float r=length(vO.xy),a=atan(vO.y,vO.x)/6.28318+.5;float s=vn(vec2(a*36.,r*14.),36.);d.xy=normalize(vO.xy+1e-5)*(s-.5)*.34*fd(r*14.);}`,
  soleil: `{float a=atan(vO.y,vO.x)/6.28318+.5;vec2 t=normalize(vec2(-vO.y,vO.x)+1e-5);float r=length(vO.xy);
     float s=vn(vec2(a*560.,r*.12),560.)*.6+vn(vec2(a*190.,r*.2+7.),190.)*.4;d.xy=t*(s-.5)*.62*clamp(r*.35,0.,1.);}`,
  geneva: `{float w=1.9,u=(vO.x*.94+vO.y*.34)/w,s=fract(u);d.xy=vec2(.94,.34)*(s-.5)*.52;
     float g=vn(vec2(vO.x*4.,length(vec2(s-.5,fract(vO.y*.0)))*18.),1e4);d.x+=(g-.5)*.08;}`,
  perlage: `{vec2 g=vO.xy/.82;vec2 b=vec2(0.);float best=9.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec2 c=floor(g)+vec2(i,j);c.x+=.5*mod(c.y,2.);vec2 q=g-c-.5;float l=length(q);if(l<.72&&c.y*31.+c.x<best*1e4){best=(c.y*31.+c.x)*1e-4;b=q;}}
     float l=length(b);d.xy=normalize(b+1e-4)*((vn(vec2(l*22.,1.),1e4)-.5)*.5*fd(l*22.)+l*.22);}`
};

/* 帶加工紋理的金屬:只有朝上/朝下的平面會被拉絲,倒角維持鏡面 → 就是手工倒角 anglage 的樣子 */
export function metal(color, rough, finish = 'none', o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: o.metalness ?? 1, roughness: rough, envMapIntensity: o.env ?? 1.15, clearcoat: o.clearcoat ?? 0, clearcoatRoughness: .04, emissive: o.emissive ?? 0, emissiveIntensity: o.ei ?? 1, side: o.side ?? THREE.FrontSide });
  // 錶殼側面:每個像素直接用設計曲線(指數 3.2 的超橢圓)算出曲面方向;匯出網格的法線有約 2.5 度雜訊
  const caseSide = o.iri !== 'case' ? '' : `{float r=length(vO.xy),up=step(0.,vO.z),a=mix(.9,1.35,up),h=mix(2.72,2.14,up),y=clamp(mix(-2.545-vO.z,vO.z-3.655,up)/h,0.,1.),x=pow(max(1.-pow(y,3.2),1e-6),.3125);
    if(abs(r-20.9+a-a*x)<.10&&r>19.6){vec2 q=normalize(vec2(pow(x,2.2)/a,pow(y,2.2)/h));vec3 e=vec3(vO.xy/r*q.x,q.y*(up*2.-1.));normal=normalize(mix(normal,normalize(normalMatrix*e),smoothstep(${o.wall ? '.985,.998' : '.93,.97'},dot(normalize(vON),e))));nonPerturbedNormal=normal;}}`;
  hook(m, 'm' + finish + (o.iri || '') + (o.wall ? 'wall' : ''), `${caseSide}
    vec3 nO=normalize(vON);vec3 d=vec3(0.);
    float flatK=smoothstep(.93,.985,abs(nO.z));
    if(flatK>0.){${FINISH[finish]}}
    normal=normalize(normal+normalMatrix*d*flatK);
    ${finish === 'none' ? '' : 'roughnessFactor=mix(min(roughnessFactor,.13),roughnessFactor,flatK);'}
    ${o.iri === 'case' ? `if(uCaseIri>0.){vec3 vv=normalize(vViewPosition);float ct=sqrt(1.-(1.-pow(abs(dot(normal,vv)),2.))/5.3);
      // 陽極氧化膜:厚度從底部往上緩緩增加,顏色由金、玫瑰、紫到藍,斜看再偏移
      float w=vn(vec2(vO.x*.09+3.,vO.y*.09+vO.z*.12),1e4)-.5;float nmF=128.+(vO.y+22.)*1.65+vO.z*.8+w*18.;
      vec3 c=vec3(0.);for(int i=0;i<12;i++){float l=405.+25.*float(i);c+=spectral(l)*(.5+.5*cos(6.28318*(2.*2.45*nmF*ct/l)));}c/=3.4;
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.5),c/max(max(c.r,c.g),max(c.b,.05)),.82)*.78,uCaseIri);}` : ''}
    ${o.iri === 'blue' ? `{vec3 vv=normalize(vViewPosition);float ct=abs(dot(normal,vv));diffuseColor.rgb=mix(vec3(.20,.03,.42),diffuseColor.rgb,smoothstep(.1,.8,ct));}` : ''}
  `);
  return m;
}

/* 把物件座標傳進片段著色器,注入一段程式,並讓陰影也壓暗環境反射(金屬才有落地感) */
export function hook(m, key, code, extra = '') {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vON=normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vO,vON;uniform mat3 normalMatrix;uniform samplerCube uCube;uniform float uEnvI,uTime,uPitch,uCaseIri,uLume;uniform vec2 uHit,uHitA,uHitB;uniform vec3 uOcc[3];
        ${NOISE}
        float fd(float x){return smoothstep(1.5,.35,fwidth(x));}
        vec3 gLate=vec3(0.);float gOcc=1.;${extra}`)
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${code}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        {float sh=mix(.34,1.,getShadowMask())*gOcc;reflectedLight.indirectSpecular*=sh;reflectedLight.indirectDiffuse*=sh;reflectedLight.indirectSpecular+=gLate*mix(.5,1.,sh);}`);
  };
  m.customProgramCacheKey = () => key;
}

/* 藍寶石水晶鏡面:只有反射與淡紫色抗反射鍍膜 */
export function glassMat(coat = 1) {   // coat < 1:雙面抗反射鍍膜,反射更少
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCube: U.uCube, uEnvI: U.uEnvI },
    vertexShader: `varying vec3 n,w;void main(){n=mat3(modelMatrix)*normal;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 n,w;uniform samplerCube uCube;uniform float uEnvI;const float COAT=${coat.toFixed(3)};void main(){vec3 I=normalize(w-cameraPosition),N=normalize(n);float c=dot(N,I);if(c>0.)N=-N;c=abs(c);
      float F=.007+.62*pow(1.-c,5.2);vec3 e=textureLod(uCube,reflect(I,N),1.).rgb;vec3 ar=mix(vec3(.55,.45,1.),vec3(1.),smoothstep(.75,.2,c));
      gl_FragColor=vec4(min(e*F*ar*uEnvI*COAT,vec3(1.4)),1.);}`
  });
}
