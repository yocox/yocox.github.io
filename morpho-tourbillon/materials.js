// 光學:攝影棚環境、金屬加工紋理、結構色(光柵繞射 + 多層膜干涉)、寶石光線追蹤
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
  uLume: { value: 0 }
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
  hook(m, 'm' + finish + (o.iri || ''), `
    vec3 nO=normalize(vON);vec3 d=vec3(0.);
    float flatK=smoothstep(.93,.985,abs(nO.z));
    if(flatK>0.){${FINISH[finish]}}
    normal=normalize(normal+normalMatrix*d*flatK);
    ${finish === 'none' ? '' : 'roughnessFactor=mix(min(roughnessFactor,.13),roughnessFactor,flatK);'}
    ${o.iri === 'case' ? `if(uCaseIri>0.){vec3 vv=normalize(vViewPosition);float ct=sqrt(1.-(1.-pow(abs(dot(normal,vv)),2.))/5.3);
      // 陽極氧化膜:厚度從底部往上緩緩增加,顏色由金、玫瑰、紫到藍,斜看再偏移
      float w=vn(vec2(vO.x*.09+3.,vO.y*.09+vO.z*.12),1e4)-.5;float nmF=128.+(vO.y+24.)*1.15+vO.z*.8+w*18.;
      vec3 c=vec3(0.);for(int i=0;i<12;i++){float l=405.+25.*float(i);c+=spectral(l)*(.5+.5*cos(6.28318*(2.*2.45*nmF*ct/l)));}c/=3.4;
      diffuseColor.rgb=mix(diffuseColor.rgb,c*c*.95+.03,uCaseIri);}` : ''}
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

/* ---------- 閃蝶面盤 ----------
   每片鱗片 = 一塊微小光柵。對每個波長、每個繞射級次解光柵方程式
   d·(sinθi + sinθo) = mλ,反求「哪個方向的燈會被繞射進眼睛」,再去環境裡取那盞燈。
   底色則是多層膜 Bragg 反射:λ = 2·n·h·cosθ,斜看會往藍紫偏移。 */
export function morpho() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: .26, envMapIntensity: 1.25, clearcoat: .12, clearcoatRoughness: .05 });
  hook(m, 'morpho', `
    vec2 P=vO.xy;float r=length(P),a=atan(P.y,P.x);
    const float N=58.;const float R=.74;
    vec2 uv=vec2(a,log(r))*N/6.2831853;
    float j0=floor(uv.y/.5),j=j0-2.;vec2 q=vec2(0.),id=vec2(0.);float hitJ=-99.,dPrev=9.;
    for(int i=0;i<6;i++){float jj=j0-2.+float(i);float off=.5*mod(jj,2.);float cx=floor(uv.x-off+.5)+off;
      vec2 qq=vec2(uv.x-cx,uv.y-jj*.5);float l=length(qq);
      if(l<R){q=qq/R;id=vec2(mod(cx+N,N),jj);hitJ=jj;break;}dPrev=min(dPrev,l-R);}
    float rnd=h21(id+3.7),rnd2=h21(id*1.7+9.1);
    vec3 er=vec3(P/r,0.),et=vec3(-er.y,er.x,0.);
    float edge=length(q),fw=fwidth(uv.x)/R;
    // 聲波:敲擊後一圈漣漪掃過鱗片
    vec2 rip=vec2(0.);vec2 dA=P-uHitA,dB=P-uHitB;float lA=length(dA),lB=length(dB);
    float wA=exp(-pow((lA-uHit.x*24.)/2.2,2.))*exp(-uHit.x*1.3),wB=exp(-pow((lB-uHit.y*30.)/1.6,2.))*exp(-uHit.y*1.5);
    rip=dA/max(lA,.1)*wA+dB/max(lB,.1)*wB;
    vec3 tilt=et*(q.x*.20+(rnd-.5)*.15)+er*(q.y*.16+(rnd2-.5)*.13+.05)+vec3(rip*.55,0.);
    normal=normalize(normal+normalMatrix*tilt);
    vec3 Nw=inverseTransformDirection(normal,viewMatrix),Vw=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    // 鱗片上的脊:從葉柄向外展開
    vec2 fan=normalize(vec2(q.x*.55+(rnd-.5)*.5,1.));vec3 gO=et*fan.x+er*fan.y;
    vec3 g=normalize(inverseTransformDirection(normalize(normalMatrix*gO),viewMatrix));g=normalize(g-Nw*dot(g,Nw));
    vec3 G=cross(Nw,g);
    float vG=dot(Vw,G),vg=dot(Vw,g),ct=max(dot(Nw,Vw),0.);
    float cr=sqrt(1.-(1.-ct*ct)/2.43);float lp=mix(448.,474.,rnd)*(uPitch/820.*.45+.55)*cr;vec3 dif=vec3(0.);float pit=uPitch*(1.+(rnd2-.5)*.12);float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
    for(int o=0;o<4;o++){float ord=o==0?1.:o==1?-1.:o==2?2.:-2.;float ef=abs(ord)>1.5?.45:1.;
      for(int k=0;k<8;k++){float lam=405.+36.*(float(k)+jit);float s=ord*lam/pit-vG;float l2=s*s+vg*vg;
        if(l2<.97){vec3 L=G*s-g*vg+Nw*sqrt(1.-l2);float mb=(lam-lp)/62.;dif+=spectral(lam)*ef*(.10+1.5*exp(-mb*mb))*textureLod(uCube,L,3.4).rgb;}}}
    dif*=uEnvI*.085*vec3(.5,.62,1.15);
    vec3 brag=(spectral(clamp(lp,438.,690.))*.8+spectral(clamp(lp-26.,426.,690.))*.5);
    diffuseColor.rgb=mix(vec3(.012,.018,.06),brag*vec3(.30,.62,1.25),.85)*(.34+.42*rnd2);
    float ao=smoothstep(0.,.20,dPrev)*.62+.38;
    float line=smoothstep(1.-.05-fw*1.4,1.-.02,edge);
    // 掐絲金邊
    diffuseColor.rgb=mix(diffuseColor.rgb*ao,vec3(.55,.42,.40),line*.6);
    dif*=ao*(1.-line);
    for(int i=0;i<3;i++){float dd=length(P-uOcc[i].xy);gOcc*=mix(.42,1.,smoothstep(uOcc[i].z*.35,uOcc[i].z*1.35,dd));}
    gOcc*=mix(.5,1.,smoothstep(16.3,14.2,r))*mix(.55,1.,smoothstep(2.,5.,r));
    gLate=dif+brag*vec3(.10,.42,1.)*(.42+.34*rnd2)*ao*uEnvI*pow(max(ct,.05),.35)+(wA*vec3(.25,.55,1.3)+wB*vec3(1.2,.55,.9))*.55*(1.-line);
    totalEmissiveRadiance+=uLume*(line*vec3(.02,.35,.5)*1.1+vec3(.0,.012,.03)+(wA+wB)*vec3(.1,.8,1.2));
  `);
  return m;
}

/* 月球:亮半球是蛋白石結構色 */
export function moonMat(dark) {
  const m = new THREE.MeshPhysicalMaterial({ color: dark ? 0x070a1c : 0xe9e4da, metalness: dark ? .6 : .15, roughness: dark ? .22 : .38, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.1 });
  hook(m, 'moon' + dark, dark ? `
    float st=h21(floor(vO.xy*9.)+floor(vO.z*9.)*17.);totalEmissiveRadiance+=step(.965,st)*vec3(1.,.72,.42)*.7;` : `
    vec3 p=normalize(vO);float cr=0.;vec3 tl=vec3(0.);
    for(int i=0;i<34;i++){float f=float(i);float z=1.-(2.*f+1.)/34.,an=f*2.39996+sin(f*7.)*.6;vec3 c=vec3(cos(an)*sqrt(1.-z*z),sin(an)*sqrt(1.-z*z),z);
      float s=.09+.17*h21(vec2(f,2.));float l=length(p-c)/s;if(l<1.25){tl+=(p-c)/s*(l<.92?.42:-.9*(1.25-l));cr+=l<.9?.10:-.05;}}
    float mare=smoothstep(.45,.75,vn(p.xy*2.6+3.,1e4)*.6+vn(p.xy*6.+9.,1e4)*.4);
    normal=normalize(normal+normalMatrix*tl);
    float ct=abs(dot(normal,normalize(vViewPosition)));
    vec3 op=spectral(470.+190.*vn(p.yz*3.+p.x*2.+vec2(ct*2.6),1e4));
    diffuseColor.rgb*=(1.-mare*.35-cr);diffuseColor.rgb=mix(diffuseColor.rgb,op,.20);
    totalEmissiveRadiance+=op*.05+uLume*vec3(.45,.85,1.)*(.5-.25*mare);`);
  return m;
}

/* ---------- 寶石:在凸多面體內真的追蹤折射與全反射,RGB 各自折射率 → 火彩 ---------- */
export function gemMat(planes, { tint = [1, 1, 1], absorb = 0, ior = [2.39, 2.42, 2.47], bounces = 5, gain = 1.25, under = [.35, .25, .22] } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uCube: U.uCube, uEnvI: U.uEnvI, uP: { value: planes.map(p => new THREE.Vector4(...p)) }, uTint: { value: new THREE.Vector3(...tint) }, uAbs: { value: absorb }, uGain: { value: gain }, uUnder: { value: new THREE.Vector3(...under) } },
    vertexShader: `varying vec3 vP,vN,vC;varying mat3 vM;void main(){
      #ifdef USE_INSTANCING
        mat4 M=modelMatrix*instanceMatrix;
      #else
        mat4 M=modelMatrix;
      #endif
      vP=position;vN=normal;vM=mat3(M);vC=(inverse(M)*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*M*vec4(position,1.);}`,
    fragmentShader: `varying vec3 vP,vN,vC;varying mat3 vM;uniform samplerCube uCube;uniform vec4 uP[${planes.length}];uniform float uEnvI,uAbs,uGain;uniform vec3 uTint,uUnder;
      vec3 env(vec3 d){vec3 w=normalize(vM*d);vec3 e=textureLod(uCube,w,.5).rgb*uEnvI;return mix(e*uUnder,e,smoothstep(-.35,.15,d.z));}
      float fr(float c,float n){float f=(n-1.)/(n+1.);f*=f;return f+(1.-f)*pow(1.-c,5.);}
      void main(){vec3 N=normalize(vN),I=normalize(vP-vC);float F=fr(max(0.,-dot(N,I)),${ior[1].toFixed(3)});
        vec3 col=env(reflect(I,N))*F;vec3 rd=refract(I,N,1./${ior[1].toFixed(3)}),p=vP;vec3 w=vec3(1.-F);
        for(int b=0;b<${bounces};b++){float t=1e5;vec3 n=vec3(0.,0.,1.);
          for(int i=0;i<${planes.length};i++){float k=dot(uP[i].xyz,rd);if(k>1e-4){float tt=(uP[i].w-dot(uP[i].xyz,p))/k;if(tt>1e-4&&tt<t){t=tt;n=uP[i].xyz;}}}
          if(t>1e4)break;p+=rd*t;w*=exp(-uAbs*t*(1.-uTint));
          vec3 a=refract(rd,-n,${ior[0].toFixed(3)}),g=refract(rd,-n,${ior[1].toFixed(3)}),c=refract(rd,-n,${ior[2].toFixed(3)});
          float f=dot(g,g)>0.?fr(dot(g,n),${ior[1].toFixed(3)}):1.;
          vec3 o=vec3(dot(a,a)>0.?env(a).r:0.,dot(g,g)>0.?env(g).g:0.,dot(c,c)>0.?env(c).b:0.);
          col+=w*o*(1.-f);w*=mix(vec3(1.),vec3(f),step(.0001,dot(g,g)));rd=reflect(rd,n);}
        col+=w*env(rd)*.35;gl_FragColor=vec4(min(col*uGain,vec3(7.)),1.);}`
  });
}

/* 藍寶石水晶鏡面:只有反射與淡紫色抗反射鍍膜 */
export function glassMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCube: U.uCube, uEnvI: U.uEnvI },
    vertexShader: `varying vec3 n,w;void main(){n=mat3(modelMatrix)*normal;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 n,w;uniform samplerCube uCube;uniform float uEnvI;void main(){vec3 I=normalize(w-cameraPosition),N=normalize(n);float c=dot(N,I);if(c>0.)N=-N;c=abs(c);
      float F=.007+.62*pow(1.-c,5.2);vec3 e=textureLod(uCube,reflect(I,N),1.).rgb;vec3 ar=mix(vec3(.55,.45,1.),vec3(1.),smoothstep(.75,.2,c));
      gl_FragColor=vec4(min(e*F*ar*uEnvI,vec3(1.4)),1.);}`
  });
}
