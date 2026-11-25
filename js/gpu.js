// =====================================================
// GPU RENDERER (WebGL2) — та же математика волн, что applyWaveSim(),
// но в вершинном шейдере: каждая точка считается параллельно на видеокарте.
// Результат копируется на холст p5, поэтому экспорт и прозрачный фон работают как раньше.
// =====================================================

const GPU = {
  ok: null,          // null = ещё не пробовали, false = WebGL2 недоступен
  enabled: true,     // выбор в панели (Renderer)
  canvas: null, gl: null, prog: null, vao: null, buf: null,
  loc: {}, tex: {},
  particlesRef: null, count: 0,
  shadowVer: -1, maskVer: -1,
  w: 0, h: 0
};

const GPU_VS = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

layout(location=0) in vec4 aBase;          // x0, y0, sz, rot0
layout(location=1) in vec4 aC0; layout(location=2) in vec3 aC1;   // статичная тень от колонок: dist,hx,hy,ex1 | ey1,ex2,ey2
layout(location=3) in vec4 aL0; layout(location=4) in vec3 aL1;
layout(location=5) in vec4 aR0; layout(location=6) in vec3 aR1;

uniform vec2 uRes;
uniform float uT;           // waveT из tempo.js (доли × waveSpacing × Beat Sync)
uniform float uSpacing;
uniform int uInfinite;
uniform vec4 uPulse[16];     // импульсы (кнопка A, жесты, звук): x, y, радиус, сила
uniform vec4 uPulseDir[16];   // направление dx, dy и cos(половины угла дуги); z = -1 — круг
uniform int uPulseN;
uniform int uEpMoved;        // центральный эпицентр сдвинут геймпадом
uniform float uLoop;        // loopT из tempo.js: Finite-пачка повторяется каждые uLoop px (0 = нет)
uniform float uDiag;        // диагональ холста
uniform ivec3 uIters;
uniform ivec3 uUse;
uniform vec2 uEpC, uEpL, uEpR;
uniform vec3 uMaxR;
uniform float uSnap, uTailK, uCutA, uCutB, uG2a, uG2b, uTangK;
uniform int uShape;
uniform sampler2D uPerlin;   // 64x64, таблица fastNoise
uniform int uKin;            // тени от людей активны
uniform sampler2D uShadow;   // BINS x 6: по 2 строки на эпицентр
uniform int uBins;
uniform int uHide;
uniform int uInStyle;        // внутри людей: 0 — точек нет (чёрный силуэт), 1 — мелкие мерцающие точки цвета uInColor
uniform sampler2D uKMask;    // маска людей (клетки)
uniform float uKCell;
uniform float uPulsePow;     // pulsePowerNow: сила фронта импульсов (не гасится вместе с полем)
uniform float uBaseThick;

out float vSz;
out float vIn;            // 1 — точка внутри человека (стиль «точки», uInStyle = 1)
out float vTw;
out float vRot;
out float vPS;

const float PI = 3.141592653589793;
vec2 gP;
vec4 acc;   // dispX, dispY, tangX, tangY

float P(int i) { i &= 4095; return texelFetch(uPerlin, ivec2(i & 63, i >> 6), 0).r; }

// точная копия fastNoise() из sketch.js
float fnoise(vec3 v) {
  v = abs(v);
  ivec3 i = ivec3(v);
  vec3 f = v - vec3(i);
  float r = 0.0, a = 0.5;
  for (int o = 0; o < 4; o++) {
    int of = i.x + (i.y << 4) + (i.z << 8);
    vec3 s = f * f * (3.0 - 2.0 * f);
    float n1 = P(of); n1 += s.x * (P(of + 1) - n1);
    float n2 = P(of + 16); n2 += s.x * (P(of + 17) - n2);
    n1 += s.y * (n2 - n1);
    of += 256;
    n2 = P(of); n2 += s.x * (P(of + 1) - n2);
    float n3 = P(of + 16); n3 += s.x * (P(of + 17) - n3);
    n2 += s.y * (n3 - n2);
    n1 += s.z * (n2 - n1);
    r += n1 * a;
    a *= 0.5;
    i <<= 1; f *= 2.0;
    if (f.x >= 1.0) { i.x++; f.x -= 1.0; }
    if (f.y >= 1.0) { i.y++; f.y -= 1.0; }
    if (f.z >= 1.0) { i.z++; f.z -= 1.0; }
  }
  return r;
}

// параметры фронта (как setPower() в applyWaveSim): волны — от uSnap…, импульсы — от uPulsePow
float gSnap, gCutA, gCutB, gG2a, gG2b, gTailK, gTangK;
void setBase() {
  gSnap = uSnap; gCutA = uCutA; gCutB = uCutB; gG2a = uG2a; gG2b = uG2b; gTailK = uTailK; gTangK = uTangK;
}
void setPow(float pw) {
  float wp01 = clamp(pw, 0.0, 4.0) / 4.0;
  float th = uBaseThick * (0.3 + 1.8 * wp01);
  gSnap = 0.55 * pw;
  gCutA = th * 0.85 * 3.5;
  gCutB = th * 3.5;
  gG2a = 2.0 * (th * 0.85) * (th * 0.85);
  gG2b = 2.0 * th * th;
  gTailK = max(1.0, th * (0.7 + 3.1 * wp01));
  gTangK = 2.0 * (th * 0.1);
}

bool nearF(float del) { return del <= gCutA && del >= -gCutB; }

void addWave(float d, vec2 dv, float r, float inten, float seed) {
  float delta = d - r;
  float f = delta >= 0.0
    ? exp(-(delta * delta) / gG2a) * 0.45
    : exp(-(delta * delta) / gG2b) * exp(delta / gTailK);
  float disp = (-delta) * gSnap * f * inten;
  float tang = (fnoise(vec3(gP.x * 0.004, gP.y * 0.004, r * 0.01 + seed)) - 0.5) * gTangK * f * inten;
  acc.xy += dv / d * disp;
  acc.zw += vec2(-dv.y, dv.x) / d * tang;
}

void pickHit(int e, vec2 ep, vec4 s0, vec3 s1, out vec4 h0, out vec3 h1) {
  h0 = s0; h1 = s1;
  if (e == 0 && uEpMoved == 1) h0 = vec4(-1.0);   // центр сдвинут геймпадом — статичные тени колонок неверны
  if (uKin == 1) {
    float a = atan(gP.y - ep.y, gP.x - ep.x);
    int b = min(uBins - 1, int(floor((a + PI) / (2.0 * PI) * float(uBins))));
    vec4 t0 = texelFetch(uShadow, ivec2(b, e * 2), 0);
    if (t0.x > 0.0) { h0 = t0; h1 = texelFetch(uShadow, ivec2(b, e * 2 + 1), 0).xyz; }
  }
}

void contrib(vec2 ep, float maxR, float offset, int iters, vec4 h0, vec3 h1) {
  float cyc = float(iters) * uSpacing;
  vec2 dv0 = gP - ep;
  float d0 = length(dv0) + 1e-6;
  bool blocked = h0.x >= 0.0 && h0.x < d0;
  float uHit = blocked ? max(0.0, h0.x - 2.0) : -1.0;

  vec2 q0 = gP - h0.yz;
  vec2 q1 = gP - vec2(h0.w, h1.x);
  vec2 q2 = gP - h1.yz;
  vec2 q3 = gP - (vec2(h0.w, h1.x) + h1.yz) * 0.5;
  float e0 = length(q0) + 1e-6, e1 = length(q1) + 1e-6, e2 = length(q2) + 1e-6, e3 = length(q3) + 1e-6;

  // Finite + Seamless loop: пачки из прошлых циклов продолжают лететь (как в applyWaveSim)
  float uLimit = maxR + uDiag + uCutA + uCutB + 40.0;
  int copies = 1;
  if (uInfinite == 0 && uLoop > 0.0) copies = min(64, int(ceil((uLimit + float(iters) * uSpacing) / uLoop)) + 1);

  for (int c = 0; c < copies; c++) {
  float tBase = uT + float(c) * uLoop;
  if (c > 0 && tBase - float(iters - 1) * uSpacing > uLimit) break;

  for (int i = 0; i < iters; i++) {
    float u = tBase - float(i) * uSpacing;
    if (uInfinite == 1) u = mod(u, cyc);
    else if (u < 0.0 || u > uLimit) continue;
    u += 2.0;

    bool doMain = (!blocked || u <= uHit) && nearF(d0 - u);
    float ua = u - uHit;
    bool doHit = blocked && u > uHit &&
      (nearF(e0 - ua) || nearF(e1 - ua) || nearF(e2 - ua) || nearF(e3 - ua));
    if (!doMain && !doHit) continue;

    float ramp = smoothstep(0.0, 180.0, u);
    float inten = pow(0.95, u / maxR) * ramp;

    if (doMain) addWave(d0, dv0, u, inten, offset);
    if (doHit) {
      if (nearF(e0 - ua)) addWave(e0, q0, ua, inten * 0.59, offset + 31.7);
      if (nearF(e1 - ua)) addWave(e1, q1, ua, inten * 0.85, offset + 77.0);
      if (nearF(e2 - ua)) addWave(e2, q2, ua, inten * 0.85, offset + 99.0);
      if (nearF(e3 - ua)) addWave(e3, q3, ua, inten * 0.3, offset + 111.0);
    }
  }
  }
}

void main() {
  gP = aBase.xy;
  acc = vec4(0.0);
  setBase();

  vIn = 0.0; vTw = 1.0;
  if (uHide == 1) {
    ivec2 ks = textureSize(uKMask, 0);
    // стиль 1 (телефон): внутри — чернота, а край растворяется — маску проверяем со сдвигом по шуму
    // (до ~±7 клеток, медленно плывёт во времени): контур рваный и живой, без чёткой линии
    vec2 jit = vec2(0.0);
    if (uInStyle == 1) {
      vec3 q = vec3(gP * 0.022, uT * 0.0012);
      jit = (vec2(fnoise(q + vec3(0.0, 0.0, 1.7)), fnoise(q + vec3(5.2, 1.3, 7.3))) - 0.5) * uKCell * 22.0;
      // + мелкая россыпь у каждой точки своя: у границы полоса, где точки то есть, то нет — контур рассыпается
      float h = fract(sin(dot(gP, vec2(12.9898, 78.233))) * 43758.5453);
      jit += (vec2(h, fract(h * 7.137 + 0.31)) - 0.5) * uKCell * 9.0;
    }
    ivec2 c = ivec2(floor((gP + jit) / uKCell));
    if (c.x >= 0 && c.y >= 0 && c.x < ks.x && c.y < ks.y && texelFetch(uKMask, c, 0).r > 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
  }

  vec4 h0; vec3 h1;
  if (uUse.x == 1) { pickHit(0, uEpC, aC0, aC1, h0, h1); contrib(uEpC, uMaxR.x, 0.0, uIters.x, h0, h1); }
  if (uUse.y == 1) { pickHit(1, uEpL, aL0, aL1, h0, h1); contrib(uEpL, uMaxR.y, 10.0, uIters.y, h0, h1); }
  if (uUse.z == 1) { pickHit(2, uEpR, aR0, aR1, h0, h1); contrib(uEpR, uMaxR.z, 20.0, uIters.z, h0, h1); }

  // импульсы (кнопка A, звук): x, y, радиус, сила — без теней, своя сила фронта
  setPow(uPulsePow);
  for (int k = 0; k < 16; k++) {
    if (k >= uPulseN) break;
    vec4 P = uPulse[k];
    vec4 D = uPulseDir[k];
    vec2 dv = gP - P.xy;
    float d = length(dv) + 1e-6;
    if (!nearF(d - P.z)) continue;
    float w = 1.0;
    if (D.z > -1.0) {
      float c = dot(dv / d, D.xy);
      w = c <= D.z ? 0.0 : smoothstep(D.z, D.z + (1.0 - D.z) * 0.35, c);
    }
    if (w > 0.0) addWave(d, dv, P.z, P.w * w, 300.0 + float(k) * 13.0);
  }

  vec2 pos = clamp(gP + acc.xy + acc.zw, vec2(-20.0), uRes + 20.0);
  float sz = aBase.z * (vIn > 0.5 ? 0.55 + 0.45 * vTw : 1.0);
  vSz = sz;
  vRot = aBase.w + (acc.z + acc.w) * 0.02;
  float ps = ceil(sz * (uShape == 2 ? 2.0 : 1.5)) + 3.0;
  vPS = ps;
  gl_PointSize = ps;
  gl_Position = vec4(pos.x / uRes.x * 2.0 - 1.0, 1.0 - pos.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const GPU_FS = `#version 300 es
precision highp float;
precision highp int;
in float vSz;
in float vRot;
in float vPS;
in float vIn;
in float vTw;
uniform vec3 uColor;
uniform vec3 uInColor;
uniform int uShape;
out vec4 outColor;

float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
  vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2;
  vec2 v0 = p - p0, v1 = p - p1, v2 = p - p2;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}

void main() {
  vec2 p = (gl_PointCoord - 0.5) * vPS;   // пиксели от центра точки, y вниз — как на холсте
  float d;
  if (uShape == 0) {
    d = length(p) - vSz * 0.5;
  } else {
    float c = cos(vRot), s = sin(vRot);
    vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
    if (uShape == 1) {
      vec2 b = abs(q) - vec2(vSz * 0.5);
      d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
    } else {
      float w = vSz * 0.9;
      d = sdTri(q, vec2(0.0, -w), vec2(w * 0.5, w), vec2(-w * 0.5, w));
    }
  }
  float a = clamp(0.5 - d, 0.0, 1.0);   // сглаживание края по площади пикселя
  if (a <= 0.0) discard;
  a *= mix(1.0, 0.55 + 0.45 * vTw, vIn);
  outColor = vec4(mix(uColor, uInColor, vIn) * a, a);
}`;

function gpuCompile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function gpuInit() {
  if (GPU.ok !== null) return GPU.ok;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("WebGL2 недоступен");
    const prog = gl.createProgram();
    gl.attachShader(prog, gpuCompile(gl, gl.VERTEX_SHADER, GPU_VS));
    gl.attachShader(prog, gpuCompile(gl, gl.FRAGMENT_SHADER, GPU_FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    Object.assign(GPU, { canvas, gl, prog });
    // iOS / браузер может забрать видеокарту (нехватка памяти, свёрнутое приложение):
    // пока её нет — рисуем на процессоре, вернулась — собираем всё заново
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); GPU.ok = false; console.warn("GPU: контекст потерян"); });
    canvas.addEventListener("webglcontextrestored", () => {
      Object.assign(GPU, { ok: null, canvas: null, gl: null, prog: null, loc: {}, tex: {}, particlesRef: null, shadowVer: -1, w: 0, h: 0, audN: 0 });
      gpuInit();
    });

    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name;
      GPU.loc[name] = gl.getUniformLocation(prog, name);
    }

    // буфер частиц: 25 float на точку
    GPU.vao = gl.createVertexArray();
    GPU.buf = gl.createBuffer();
    gl.bindVertexArray(GPU.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, GPU.buf);
    const S = 25 * 4;
    [[0, 4, 0], [1, 4, 4], [2, 3, 8], [3, 4, 11], [4, 3, 15], [5, 4, 18], [6, 3, 22]].forEach(([l, sz, off]) => {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, sz, gl.FLOAT, false, S, off * 4);
    });
    gl.bindVertexArray(null);

    const mkTex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    GPU.tex.perlin = mkTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 64, 64, 0, gl.RED, gl.FLOAT, FN_PERLIN);
    GPU.tex.shadow = mkTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, KINECT.BINS, 6, 0, gl.RGBA, gl.FLOAT, new Float32Array(KINECT.BINS * 6 * 4));
    GPU.tex.mask = mkTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));

    GPU.ok = true;
  } catch (e) {
    console.warn("GPU renderer off:", e.message);
    GPU.ok = false;
  }
  return GPU.ok;
}

function gpuPackHit(arr, o, h) {
  if (!h) { arr[o] = -1; return; }
  arr[o] = h.dist; arr[o + 1] = h.hx; arr[o + 2] = h.hy; arr[o + 3] = h.ex1;
  arr[o + 4] = h.ey1; arr[o + 5] = h.ex2; arr[o + 6] = h.ey2;
}

function gpuUploadParticles() {
  const gl = GPU.gl, n = particles.length, a = new Float32Array(n * 25);
  for (let i = 0; i < n; i++) {
    const p = particles[i], o = i * 25;
    a[o] = p.x0; a[o + 1] = p.y0; a[o + 2] = p.sz; a[o + 3] = p.rot0;
    gpuPackHit(a, o + 4, p.obC);
    gpuPackHit(a, o + 11, p.obL);
    gpuPackHit(a, o + 18, p.obR);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, GPU.buf);
  gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
  GPU.particlesRef = particles;
  GPU.count = n;
}

function gpuUploadKinect() {
  const gl = GPU.gl;
  if (KINECT.frames === GPU.shadowVer) return;
  GPU.shadowVer = KINECT.frames;

  const B = KINECT.BINS, data = new Float32Array(B * 6 * 4), sh = KINECT.shadows;
  if (sh) {
    ["C", "L", "R"].forEach((k, e) => {
      const tbl = sh[k];
      if (!tbl) return;
      for (let b = 0; b < B; b++) {
        const h = tbl[b];
        if (!shadowActive(h)) continue;   // новорождённые тени (шум) ещё не действуют
        const o0 = ((e * 2) * B + b) * 4, o1 = ((e * 2 + 1) * B + b) * 4;
        data[o0] = h.dist; data[o0 + 1] = h.hx; data[o0 + 2] = h.hy; data[o0 + 3] = h.ex1;
        data[o1] = h.ey1; data[o1 + 1] = h.ex2; data[o1 + 2] = h.ey2;
      }
    });
  }
  gl.bindTexture(gl.TEXTURE_2D, GPU.tex.shadow);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, B, 6, gl.RGBA, gl.FLOAT, data);

  if (KINECT.mask) {
    gl.bindTexture(gl.TEXTURE_2D, GPU.tex.mask);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, KINECT.mCols, KINECT.mRows, 0, gl.RED, gl.UNSIGNED_BYTE, KINECT.mask);
  }
}

function hexToRGB(hex) {
  const h = String(hex).replace("#", "");
  const v = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h.slice(0, 6), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

// Рисует все точки на видеокарте и копирует на холст p5. false — если GPU недоступен.
function gpuRender(shape) {
  if (!GPU.enabled || !gpuInit()) return false;
  const gl = GPU.gl, L = GPU.loc;

  if (GPU.w !== W || GPU.h !== H) { GPU.canvas.width = W; GPU.canvas.height = H; GPU.w = W; GPU.h = H; }
  if (GPU.particlesRef !== particles || GPU.count !== particles.length) gpuUploadParticles();

  const kinOn = KINECT.enabled && !!KINECT.shadows && KINECT.personCells > 0;
  if (KINECT.enabled) gpuUploadKinect();

  // те же производные параметры, что в applyWaveSim()
  const baseThick = Math.max(6, waveSpacing * 0.35);
  const wp01 = Math.min(Math.max(wavePowerNow, 0), 4) / 4;
  const thickness = baseThick * (0.3 + (2.1 - 0.3) * wp01);
  const tail = thickness * (0.7 + (3.8 - 0.7) * wp01);
  const iters = maxR => waveMode === "infinite" ? Math.ceil(maxR / waveSpacing) + 2 : waveCount;
  const mode = epicenterSelect.value();

  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(GPU.prog);

  gl.uniform2f(L.uRes, W, H);
  gl.uniform1f(L.uT, waveT);
  gl.uniform1f(L.uSpacing, waveSpacing);
  gl.uniform1i(L.uInfinite, waveMode === "infinite" ? 1 : 0);
  gl.uniform1f(L.uLoop, loopT);

  // импульсы (кнопка A): массив uniform'ов — WebGL отдаёт его как "uPulse[0]"
  const pulseData = new Float32Array(16 * 4), pulseDir = new Float32Array(16 * 4);
  PULSES.forEach((P, i) => { pulseData.set([P.x, P.y, P.r, P.k], i * 4); pulseDir.set([P.dx, P.dy, P.cs, 0], i * 4); });
  if (L["uPulseDir[0]"]) gl.uniform4fv(L["uPulseDir[0]"], pulseDir);
  gl.uniform1i(L.uPulseN, PULSES.length);
  gl.uniform1i(L.uEpMoved, gpEpMoved ? 1 : 0);
  if (L["uPulse[0]"]) gl.uniform4fv(L["uPulse[0]"], pulseData);
  gl.uniform1f(L.uDiag, Math.hypot(W, H));
  gl.uniform3i(L.uIters, iters(maxR_C), iters(maxR_L), iters(maxR_R));
  // точки стоят (включены линии волн без «точки тоже двигаются») — ни одного эпицентра
  const still = dotsStill();
  gl.uniform3i(L.uUse, !still && mode !== "Sides" ? 1 : 0, !still && mode !== "Central" ? 1 : 0, !still && mode !== "Central" ? 1 : 0);
  gl.uniform2f(L.uEpC, epC.x, epC.y);
  gl.uniform2f(L.uEpL, epL.x, epL.y);
  gl.uniform2f(L.uEpR, epR.x, epR.y);
  gl.uniform3f(L.uMaxR, maxR_C, maxR_L, maxR_R);
  gl.uniform1f(L.uSnap, 0.55 * wavePowerNow);
  gl.uniform1f(L.uTailK, Math.max(1, tail));
  gl.uniform1f(L.uCutA, thickness * 0.85 * 3.5);
  gl.uniform1f(L.uCutB, thickness * 3.5);
  gl.uniform1f(L.uG2a, 2 * (thickness * 0.85) ** 2);
  gl.uniform1f(L.uG2b, 2 * thickness ** 2);
  gl.uniform1f(L.uTangK, 2 * (thickness * 0.1));
  gl.uniform1i(L.uShape, shape === "circle" ? 0 : shape === "square" ? 1 : 2);
  gl.uniform3fv(L.uColor, hexToRGB(dotColor));
  gl.uniform1i(L.uKin, kinOn ? 1 : 0);
  gl.uniform1i(L.uBins, KINECT.BINS);
  gl.uniform1i(L.uHide, kinOn && KINECT.hideInside ? 1 : 0);
  gl.uniform1i(L.uInStyle, KINECT.inStyle ? 1 : 0);
  gl.uniform3fv(L.uInColor, hexToRGB(KINECT.inColor || "#F7343D"));
  gl.uniform1f(L.uKCell, KINECT.CELL);

  gl.uniform1f(L.uPulsePow, pulsePowerNow);
  gl.uniform1f(L.uBaseThick, baseThick);

  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, GPU.tex.perlin); gl.uniform1i(L.uPerlin, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, GPU.tex.shadow); gl.uniform1i(L.uShadow, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, GPU.tex.mask);   gl.uniform1i(L.uKMask, 2);

  gl.bindVertexArray(GPU.vao);
  gl.drawArrays(gl.POINTS, 0, GPU.count);
  gl.bindVertexArray(null);

  const ctx = drawingContext;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(GPU.canvas, 0, 0);
  ctx.restore();
  return true;
}
