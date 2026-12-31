/**
 * ReflectiveButton — 把一般 <button> 變成一塊會反射、會沾指紋的霧面金屬。
 *
 *   const b = new ReflectiveButton(document.querySelector('button'), { distortion: 150 });
 *   await b.startCamera();   // 用鏡頭當反射來源（影像只在本機處理，不會上傳）
 *   b.wipe();                // 擦掉指紋
 */
(() => {
  const DEFAULTS = {
    // 平面部分照到的範圍，佔鏡頭畫面寬度的比例。平面鏡照到的寬度約是鏡子的 2 倍：
    // 10cm 的按鈕、人在 60cm 外 → 約 20cm，而鏡頭在那個距離約拍到 80cm 寬
    view: 0.25,
    blur: 2.3,         // 鏡面霧度（模糊半徑）
    bevel: 25,         // 邊緣彎曲的寬度，px
    distortion: 150,   // 邊緣扭曲強度，px
    dispersion: 0.07,  // 邊緣色散（RGB 分離）
    fingerWidth: 86,   // 指紋寬度，px
  };
  const PAD = 70;                 // 按鈕外留給陰影的空間，px
  const ENV = [640, 360];         // 反射影像解析度
  const SPAN = 1.9;               // 反射影像是按鈕的幾倍寬，多的部分留給彎曲的邊緣
  const ENV_WIDE = [96, 54];      // 漫射用的低解析度版本
  const FINGER = [256, 344];      // 指紋貼圖解析度
  const FINGER_STEPS = 14;

  const VERT = `#version 300 es
  void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  // ramp 等同 smoothstep，但允許 a > b
  const HEAD = `#version 300 es
  precision highp float;
  out vec4 o;
  float ramp(float a, float b, float x) {
    x = clamp((x - a) / (b - a), 0.0, 1.0);
    return x * x * (3.0 - 2.0 * x);
  }
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  `;

  // 反射來源：左右翻轉的鏡頭畫面，或沒有鏡頭時的虛擬房間
  const ENV_FRAG = HEAD + `
  uniform sampler2D uVideo;
  uniform bool uHasVideo;
  uniform vec2 uCrop, uRes, uLook;
  uniform float uView;
  float box(vec2 p, vec2 c, vec2 h, float s) {
    vec2 d = abs(p - c) - h;
    return ramp(s, -s, max(d.x, d.y));
  }
  void main() {
    vec2 uv = vec2(0.5, 0.55) + (gl_FragCoord.xy / uRes - 0.5) * uView;
    if (uHasVideo) {
      vec2 v = (vec2(1.0 - uv.x, uv.y) - 0.5) * uCrop + 0.5;
      o = vec4(texture(uVideo, v).rgb, 1);
      return;
    }
    vec2 p = uv + uLook * vec2(0.05, 0.03);
    vec3 c = mix(vec3(0.30, 0.27, 0.25), vec3(0.60, 0.61, 0.62), ramp(0.1, 0.95, p.y));
    c = mix(c, vec3(0.24, 0.21, 0.19), ramp(0.27, 0.23, p.y));
    float win = box(p, vec2(0.20, 0.62), vec2(0.052, 0.17), 0.006)
              + box(p, vec2(0.32, 0.62), vec2(0.052, 0.17), 0.006);
    c = mix(c, vec3(0.93, 0.98, 1.0), win);
    c = mix(c, vec3(1.0, 0.94, 0.82), box(p, vec2(0.80, 0.74), vec2(0.10, 0.014), 0.008));
    c = mix(c, vec3(0.20, 0.24, 0.27), box(p, vec2(0.86, 0.42), vec2(0.07, 0.22), 0.006));
    vec2 q = uv - vec2(0.55, 0.0) - uLook * vec2(0.12, 0.03);
    float head = ramp(1.05, 0.95, length((q - vec2(0.0, 0.60)) / vec2(0.062, 0.145)));
    float body = ramp(1.03, 0.97, length((q - vec2(0.0, 0.12)) / vec2(0.17, 0.31)));
    c = mix(c, vec3(0.20, 0.27, 0.33), body);
    c = mix(c, vec3(0.62, 0.48, 0.41), head);
    c = mix(c, vec3(0.12, 0.10, 0.10), head * ramp(0.64, 0.68, q.y));
    o = vec4(c, 1);
  }`;

  const BLUR_FRAG = HEAD + `
  uniform sampler2D uTex;
  uniform vec2 uRes, uStep;
  uniform float uSigma;
  void main() {
    vec2 uv = gl_FragCoord.xy / uRes;
    vec3 c = vec3(0); float w = 0.0;
    for (int i = -8; i <= 8; i++) {
      float x = float(i) * uSigma * 0.32;
      float g = exp(-0.5 * x * x / (uSigma * uSigma));
      c += g * texture(uTex, uv + uStep * x).rgb; w += g;
    }
    o = vec4(c / w, 1);
  }`;

  // 指紋：從雜訊開始，沿著斗形紋的方向場反覆做 Gabor 濾波，
  // 紋路會自己長出來，連分岔與斷點都有
  const FINGER_FRAG = HEAD + `
  uniform sampler2D uTex;
  uniform vec2 uRes;
  uniform float uSeed;
  uniform bool uInit;
  float arg(vec2 v) { return atan(v.y, v.x); }
  void main() {
    if (uInit) { o = vec4(hash(gl_FragCoord.xy + uSeed)); return; }
    vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.x;
    p += 0.035 * (vec2(noise(p * 4.0 + uSeed), noise(p * 4.0 - uSeed)) - 0.5);
    float s = fract(uSeed * 0.137) - 0.5;
    float th = 0.5 * (arg(p - vec2(0.02 * s, 0.10)) + arg(p - vec2(0.06 * s, 0.0))
                    - arg(p - vec2(-0.40, -0.36 + 0.1 * s)) - arg(p - vec2(0.42, -0.38 - 0.1 * s)));
    vec2 n = vec2(-sin(th), cos(th));
    float period = 11.0 + 1.6 * (noise(p * 3.0 + uSeed) - 0.5), v = 0.0;
    for (int y = -10; y <= 10; y++) for (int x = -10; x <= 10; x++) {
      vec2 d = vec2(x, y);
      v += exp(-dot(d, d) / 50.0) * cos(6.28318 * dot(d, n) / period)
         * (texture(uTex, (gl_FragCoord.xy + d) / uRes).r - 0.5);
    }
    o = vec4(0.5 + 0.5 * tanh(v / 78.0 * 8.0));
  }`;

  // 把一枚指紋印到「髒污層」
  const STAMP_FRAG = HEAD + `
  uniform sampler2D uTex;
  uniform vec2 uSize, uPos, uFinger, uDrag;
  uniform float uDpr, uAngle, uPressure, uSeed;
  float print(vec2 p) {
    vec2 q = p - uPos;
    float c = cos(uAngle), s = sin(uAngle);
    q = mat2(c, -s, s, c) * q / uFinger;
    float size = mix(0.40, 0.49, uPressure);
    float edge = length(q / size) + 0.30 * (noise(q * 7.0 + uSeed) - 0.5);
    float contact = ramp(1.0, 0.74, edge);
    if (contact <= 0.0) return 0.0;
    float r = texture(uTex, q + 0.5).r;
    float cut = mix(0.62, 0.40, uPressure);
    float ridge = ramp(cut - 0.24, cut + 0.24, r);
    float patchy = mix(0.55, 1.0, ramp(0.2, 0.65, noise(q * 5.0 - uSeed)));
    float pores = mix(0.72, 1.0, ramp(0.12, 0.45, noise(q * 95.0)));
    return contact * (0.13 + 0.87 * ridge * pores) * patchy;
  }
  void main() {
    vec2 p = gl_FragCoord.xy / uDpr - 0.5 * uSize;
    float v = 0.0;
    if (dot(uDrag, uDrag) < 9.0) v = print(p);
    else {
      for (int i = 0; i < 24; i++) v += print(p - uDrag * float(i) / 23.0);
      v = v / 24.0 * 1.2;
    }
    o = vec4(v * mix(0.68, 0.95, uPressure));
  }`;

  const MAIN_FRAG = HEAD + `
  uniform sampler2D uEnv, uWide, uText, uPrints;
  uniform vec2 uSize, uPointer;
  uniform float uDpr, uPad, uBevel, uDistort, uDisperse, uPress, uWipe, uSpan;

  float pill(vec2 p) {
    vec2 h = 0.5 * uSize; float r = min(h.x, h.y);
    vec2 q = abs(p) - h + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  vec2 envUv(vec2 p) { return 0.5 + p / (uSize.x * uSpan) * vec2(1.0, 16.0 / 9.0); }
  float text(vec2 p) { return texture(uText, p / uSize + 0.5).r; }
  float prints(vec2 p) { return texture(uPrints, p / uSize + 0.5).r; }
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  vec3 metal(vec3 c) {
    c = mix(vec3(luma(c)), c, 0.62);
    return c * vec3(0.77, 0.80, 0.82) + 0.075;
  }

  void main() {
    vec2 p = (gl_FragCoord.xy / uDpr - uPad - 0.5 * uSize) / (1.0 - 0.018 * uPress);
    float d = pill(p);
    float aa = 0.75 / uDpr;
    float inside = ramp(aa, -aa, d);

    // 外圍：接觸陰影、落影，以及金屬映到桌面的淡淡色光
    float od = max(d, 0.0), lift = 1.0 - 0.55 * uPress;
    float shadow = 0.42 * exp(-od / 7.0)
                 + 0.34 * lift * exp(-max(pill(p + vec2(0, 9)), 0.0) / 17.0);
    shadow *= ramp(uPad, uPad * 0.35, od);
    vec3 bounce = texture(uWide, envUv(vec2(p.x, -p.y))).rgb;
    vec4 outer = vec4(bounce * 0.26, 1.0) * clamp(shadow, 0.0, 0.8);
    if (inside <= 0.0) { o = outer; return; }

    // 曲面：中間近乎平坦，靠近邊緣快速向外翻
    vec2 e = vec2(0.5, 0);
    vec2 g = normalize(vec2(pill(p + e.xy) - pill(p - e.xy), pill(p + e.yx) - pill(p - e.yx)) + 1e-5);
    float t = clamp(-d / uBevel, 0.0, 1.0);
    float slope = pow(1.0 - t, 2.4);
    vec2 bend = g * slope * uDistort + p * 0.05;

    // 手指按下時的微凹
    vec2 dp = p - uPointer;
    bend -= dp * 0.8 * uPress * exp(-dot(dp, dp) / 1500.0);

    // 蝕刻的字比表面低，手指碰不到，所以沒有指紋
    float ink = text(p);
    float x01 = p.x / uSize.x + 0.5;
    float keep = (1.0 - ink) * ramp(0.0, 0.35, t) * ramp(uWipe - 0.1, uWipe + 0.1, x01);
    float pr = prints(p) * keep;
    vec2 pg = vec2(prints(p + e.xy) - prints(p - e.xy), prints(p + e.yx) - prints(p - e.yx)) * keep;

    // 霧面：細微顆粒把反射打散
    vec2 px = floor(gl_FragCoord.xy);
    vec2 grain = vec2(hash(px), hash(px + 71.0)) - 0.5;
    vec2 base = p + grain * 1.3 + pg * 7.0;
    vec3 sharp = vec3(texture(uEnv, envUv(base + bend * (1.0 - uDisperse))).r,
                      texture(uEnv, envUv(base + bend)).g,
                      texture(uEnv, envUv(base + bend * (1.0 + uDisperse))).b);
    vec3 wide = texture(uWide, envUv(p + bend)).rgb;
    vec3 col = metal(mix(sharp, wide, 0.20 + 0.65 * pr));

    col *= 1.0 + 0.10 * p.y / uSize.y;
    col += (grain.x + grain.y) * 0.012;
    col *= 1.0 - 0.30 * slope * (1.0 - 0.6 * g.y);
    col += 0.17 * slope * max(g.y, 0.0);

    // 指紋油脂：暗處泛白、亮處變暗
    col = mix(col, vec3(0.44 + 0.36 * luma(wide)) * vec3(1.0, 0.99, 0.965), pr * 0.80);
    col += dot(pg, vec2(-0.4, 0.9)) * 0.14;

    // 蝕刻：底部霧黑、上緣內陰影、下緣受光
    float above = 0.5 * (text(p + vec2(0, 1.2)) + text(p + vec2(0, 2.6)));
    float below = text(p - vec2(0, 1.1));
    vec3 pit = metal(wide) * 0.30 + 0.055 + grain.x * 0.02;
    pit *= mix(0.55, 1.0, above);
    pit += 0.07 * (1.0 - below);
    col += 0.26 * (1.0 - ink) * text(p + vec2(0, 1.1));
    col = mix(col, pit, ink);

    // 外框亮邊
    float rim = ramp(-2.3, -1.5, d);
    float lit = 0.70 + 0.20 * g.y + 0.10 * abs(g.x);
    col = mix(col, vec3(lit) * (0.72 + 0.42 * wide), rim * 0.88);
    col *= 1.0 - 0.28 * ramp(-4.6, -2.8, d) * (1.0 - rim);

    o = mix(outer, vec4(clamp(col, 0.0, 1.0), 1.0), inside);
  }`;

  class ReflectiveButton {
    constructor(el, options = {}) {
      this.el = el;
      this.opt = { ...DEFAULTS, ...options };
      this.stamps = [];
      this.pointer = [0, 0];
      this.look = [0, 0];
      this.lookTarget = [0, 0];
      this.press = 0;
      this.pressTarget = 0;
      this.wipeStart = null;
      this.seed = 1 + Math.random() * 500;
      this.cameraOn = false;
      this.dirty = true;

      this.canvas = document.createElement('canvas');
      this.canvas.setAttribute('aria-hidden', 'true');
      this.gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
      if (!this.gl) return;            // 保留 CSS 版外觀

      this.label = el.textContent.trim();
      this.ink = document.createElement('canvas');
      this._initGL();
      el.append(this.canvas);
      el.classList.add('is-live');
      this._bindEvents();
      this._frame = this._frame.bind(this);
      requestAnimationFrame(this._frame);
    }

    async startCamera() {
      if (!this.gl || !navigator.mediaDevices?.getUserMedia) {
        throw new DOMException('Camera unavailable', 'NotSupportedError');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
      });
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();
      this.video = video;
      this.cameraOn = true;
    }

    stopCamera() {
      this.video?.srcObject?.getTracks().forEach((t) => t.stop());
      this.video = null;
      this.cameraOn = false;
      this.dirty = true;
    }

    wipe() {
      if (!this.stamps.length || this.wipeStart !== null) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) this._clearPrints();
      else this.wipeStart = performance.now();
    }

    /** 在 (x, y) 留下指紋；座標以按鈕中心為原點、y 向上，單位 px */
    stamp(x, y, { pressure = 0.5, drag = [0, 0] } = {}) {
      if (this.wipeStart !== null) this._clearPrints();
      const s = {
        x, y, pressure, drag,
        angle: -0.22 + (Math.random() - 0.5) * 0.5,
        seed: Math.random() * 100,
      };
      this.stamps.push(s);
      if (this.prints && this.fingerStep >= FINGER_STEPS) this._drawStamp(s);
      this.dirty = true;
    }

    // ---- 互動 ----

    _bindEvents() {
      const { el } = this;
      const local = (e) => {
        const r = el.getBoundingClientRect();
        return [e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY];
      };
      let down = null;

      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        el.setPointerCapture(e.pointerId);
        this.pointer = local(e);
        down = { at: this.pointer, time: performance.now() };
        this.pressTarget = 1;
      });
      el.addEventListener('pointermove', (e) => {
        if (!down) return;
        this.pointer = local(e);
        this.dirty = true;
      });
      el.addEventListener('pointerup', (e) => {
        if (!down) return;
        const [x, y] = local(e);
        let drag = [x - down.at[0], y - down.at[1]];
        const len = Math.hypot(...drag);
        if (len > 70) drag = drag.map((v) => v * 70 / len);
        // 按得越久壓得越實，指紋就越大、越清楚
        const pressure = Math.min(1, 0.35 + (performance.now() - down.time) / 700);
        this.stamp(...down.at, { pressure, drag });
        down = null;
        this.pressTarget = 0;
      });
      el.addEventListener('pointercancel', () => { down = null; this.pressTarget = 0; });

      // 鍵盤觸發的 click 沒有座標，隨機找個位置按
      el.addEventListener('click', (e) => {
        if (e.detail !== 0) return;
        this.stamp((Math.random() - 0.5) * this.w * 0.7, (Math.random() - 0.5) * this.h * 0.3);
      });

      addEventListener('pointermove', (e) => {
        this.lookTarget = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
      }, { passive: true });

      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      this.canvas.addEventListener('webglcontextrestored', () => { this._initGL(); this.lost = false; });
      document.fonts?.ready.then(() => { this.w = 0; });   // 字型載入後重畫字
    }

    // ---- WebGL ----

    _initGL() {
      const { gl } = this;
      gl.bindVertexArray(gl.createVertexArray());
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      this.prog = {
        env: this._program(ENV_FRAG), blur: this._program(BLUR_FRAG), finger: this._program(FINGER_FRAG),
        stamp: this._program(STAMP_FRAG), main: this._program(MAIN_FRAG),
      };
      this.videoTex = this._texture();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      this.textTex = this._texture();
      this.env = [this._target(...ENV), this._target(...ENV)];
      this.wide = [this._target(...ENV_WIDE), this._target(...ENV_WIDE)];
      this.finger = [this._target(...FINGER, true), this._target(...FINGER, true)];
      this.fingerStep = -1;
      this.prints = null;
      this.w = 0;
      this.dirty = true;
    }

    _program(frag) {
      const { gl } = this;
      const program = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(program, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
          throw new Error(gl.getShaderInfoLog(s));
        }
      }
      gl.linkProgram(program);
      const uniforms = {};
      const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) {
        const { name, type } = gl.getActiveUniform(program, i);
        uniforms[name] = { loc: gl.getUniformLocation(program, name), type };
      }
      return { program, uniforms };
    }

    _texture(wrap = this.gl.CLAMP_TO_EDGE) {
      const { gl } = this;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      return tex;
    }

    _target(w, h, mono = false) {
      const { gl } = this;
      const tex = this._texture(gl.MIRRORED_REPEAT);
      gl.texStorage2D(gl.TEXTURE_2D, 1, mono ? gl.R8 : gl.RGBA8, w, h);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex, fbo, w, h };
    }

    _draw(prog, target, values) {
      const { gl } = this;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
      gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height);
      gl.useProgram(prog.program);
      let unit = 0;
      for (const [name, v] of Object.entries(values)) {
        const u = prog.uniforms[name];
        if (!u) continue;
        if (u.type === gl.SAMPLER_2D) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, v);
          gl.uniform1i(u.loc, unit++);
        } else if (u.type === gl.FLOAT_VEC2) gl.uniform2f(u.loc, v[0], v[1]);
        else if (u.type === gl.BOOL) gl.uniform1i(u.loc, v ? 1 : 0);
        else gl.uniform1f(u.loc, v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    _blur(src, [tmp, dst], sigma) {
      const uRes = [dst.w, dst.h];
      this._draw(this.prog.blur, tmp, { uTex: src, uRes, uStep: [1 / dst.w, 0], uSigma: sigma });
      this._draw(this.prog.blur, dst, { uTex: tmp.tex, uRes, uStep: [0, 1 / dst.h], uSigma: sigma });
    }

    _drawStamp(s) {
      const { gl } = this;
      const fw = this.opt.fingerWidth;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);   // 重疊的指紋會累積，但不會過曝
      this._draw(this.prog.stamp, this.prints, {
        uTex: this.finger[0].tex, uSize: [this.w, this.h], uPos: [s.x, s.y], uDrag: s.drag,
        uFinger: [fw, fw * FINGER[1] / FINGER[0]], uDpr: this.dpr,
        uAngle: s.angle, uPressure: s.pressure, uSeed: s.seed,
      });
      gl.disable(gl.BLEND);
    }

    _clearPrints() {
      const { gl } = this;
      this.stamps = [];
      this.wipeStart = null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.prints.fbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.dirty = true;
    }

    _resize(w, h, dpr) {
      const { gl, canvas, ink } = this;
      Object.assign(this, { w, h, dpr });
      canvas.width = Math.round((w + PAD * 2) * dpr);
      canvas.height = Math.round((h + PAD * 2) * dpr);
      Object.assign(canvas.style, {
        left: `${-PAD}px`, top: `${-PAD}px`, width: `${w + PAD * 2}px`, height: `${h + PAD * 2}px`,
      });

      ink.width = Math.round(w * dpr);
      ink.height = Math.round(h * dpr);
      const ctx = ink.getContext('2d');
      const cs = getComputedStyle(this.el);
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      ctx.textAlign = 'center';
      const m = ctx.measureText('H');
      ctx.fillText(this.label, w / 2, h / 2 + m.actualBoundingBoxAscent / 2);
      gl.bindTexture(gl.TEXTURE_2D, this.textTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink);

      if (this.prints) {
        gl.deleteTexture(this.prints.tex);
        gl.deleteFramebuffer(this.prints.fbo);
      }
      this.prints = this._target(ink.width, ink.height, true);
      if (this.fingerStep >= FINGER_STEPS) this.stamps.forEach((s) => this._drawStamp(s));
      this.dirty = true;
    }

    // 每個影格只算一步，避免載入時卡頓
    _growFinger() {
      const [a, b] = this.finger;
      const init = this.fingerStep < 0;
      this._draw(this.prog.finger, b, { uTex: a.tex, uRes: FINGER, uSeed: this.seed, uInit: init });
      this.finger = [b, a];
      if (++this.fingerStep === FINGER_STEPS) {
        this.stamps.forEach((s) => this._drawStamp(s));
        this.dirty = true;
      }
    }

    _frame(now) {
      requestAnimationFrame(this._frame);
      if (this.lost) return;
      const { gl, el, opt } = this;
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 3);
      if (w !== this.w || h !== this.h || dpr !== this.dpr) this._resize(w, h, dpr);
      if (this.fingerStep < FINGER_STEPS) this._growFinger();

      const ease = (from, to, k) => {
        if (from === to) return to;
        this.dirty = true;
        return Math.abs(to - from) < 0.001 ? to : from + (to - from) * k;
      };
      this.press = ease(this.press, this.pressTarget, 0.28);
      this.look = this.look.map((v, i) => ease(v, this.lookTarget[i], 0.08));

      let wipe = -0.2;
      if (this.wipeStart !== null) {
        const t = Math.min(1, Math.max(0, now - this.wipeStart) / 650);
        wipe = -0.2 + 1.4 * t * t * (3 - 2 * t);
        this.dirty = true;
        if (t >= 1) { this._clearPrints(); wipe = -0.2; }
      }

      const video = this.video?.readyState >= 2 && this.video.videoWidth ? this.video : null;
      if (!video && !this.dirty) return;
      this.dirty = false;

      let crop = [1, 1];
      if (video) {
        gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        const ratio = (video.videoWidth / video.videoHeight) / (ENV[0] / ENV[1]);
        crop = ratio > 1 ? [1 / ratio, 1] : [1, ratio];
      }
      this._draw(this.prog.env, this.env[1], {
        uVideo: this.videoTex, uHasVideo: !!video, uCrop: crop, uRes: ENV, uLook: this.look,
        uView: opt.view * SPAN,
      });
      this._blur(this.env[1].tex, this.env, opt.blur);
      this._blur(this.env[1].tex, this.wide, 2.5);

      this._draw(this.prog.main, null, {
        uEnv: this.env[1].tex, uWide: this.wide[1].tex, uText: this.textTex, uPrints: this.prints.tex,
        uSize: [w, h], uPointer: this.pointer, uDpr: dpr, uPad: PAD, uBevel: opt.bevel,
        uDistort: opt.distortion, uDisperse: opt.dispersion, uPress: this.press, uWipe: wipe, uSpan: SPAN,
      });
    }
  }

  window.ReflectiveButton = ReflectiveButton;
})();
