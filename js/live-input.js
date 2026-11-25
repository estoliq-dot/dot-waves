// =====================================================
// KINECT LIVE — люди как препятствия для волн
// Данные: kinect/kinect_bridge.py -> ws://localhost:8766 (320x240 Uint16, мм)
// =====================================================

const KINECT = {
  url: "ws://localhost:8766",
  KW: 320, KH: 240,
  CELL: 4,            // размер клетки маски на холсте, px
  BINS: 1024,         // лучей в карте теней на эпицентр
  STEP: 7,            // шаг луча, как в raymarch()

  source: "kinect",   // kinect | webcam-ai | webcam-diff (webcam.js)
  enabled: false,
  connected: false,
  ws: null,
  depth: null,        // Uint16Array 320x240 (Kinect)
  camMask: null,      // Uint8Array KW×KH, 1 = человек (веб-камера)
  camGray: null,      // яркость кадра камеры для превью
  frames: 0, fps: 0, _fpsT: 0, _fpsN: 0,

  // настройки
  near: 800, far: 2500,
  mirror: true,
  zoom: 1, offX: 0, offY: 0,
  hideInside: true,
  inStyle: 0,         // внутри людей: 0 — точек нет (чёрный силуэт), 1 — мелкие мерцающие точки (телефон)
  inColor: "#F7343D",
  smooth: 0.5,

  // фон (калибровка пустой сцены)
  bg: null, bgTol: 120, calib: null,

  // маска в координатах холста
  mCols: 0, mRows: 0, maskF: null, mask: null, personCells: 0,

  // карта теней: { C: [hit|null] * BINS, L: ..., R: ... }
  shadows: null,
  ms: 0
};

// ----- соединение -----
function kinectConnect() {
  if (KINECT.ws) return;
  let ws;
  try { ws = new WebSocket(KINECT.url); } catch (e) { return kinectRetry(); }
  ws.binaryType = "arraybuffer";
  KINECT.ws = ws;
  ws.onopen = () => { KINECT.connected = true; kinectStatus(); if (typeof poseRequestRGB === "function") poseRequestRGB(); };
  // глубина — 320×240×2 байт; цветной кадр для скелета — 320×240×3 (мост шлёт его по запросу)
  ws.onmessage = e => {
    if (e.data.byteLength === 320 * 240 * 3) { if (typeof poseOnKinectRGB === "function") poseOnKinectRGB(new Uint8Array(e.data)); }
    else kinectOnFrame(new Uint16Array(e.data));
  };
  ws.onclose = () => {
    KINECT.ws = null;
    if (KINECT.source !== "kinect") return;   // уже переключились на камеру
    KINECT.connected = false; kinectStatus();
    if (KINECT.enabled) kinectRetry();
  };
  ws.onerror = () => {};
}
function kinectRetry() { setTimeout(() => { if (KINECT.enabled && KINECT.source === "kinect") kinectConnect(); }, 1500); }
function kinectDisconnect() { if (KINECT.ws) KINECT.ws.close(); }

// наклон: мотор медленный, поэтому шлём не каждое движение ползунка, а через паузу
let kinectTiltTimer = 0;
function kinectSetTilt(deg) {
  KINECT.tilt = deg;
  clearTimeout(kinectTiltTimer);
  kinectTiltTimer = setTimeout(() => {
    if (KINECT.ws && KINECT.ws.readyState === 1) KINECT.ws.send("tilt:" + Math.round(deg));
  }, 250);
}

function kinectOnFrame(d) {
  if (KINECT.source !== "kinect" || d.length !== KINECT.KW * KINECT.KH) return;
  KINECT.depth = d;
  if (KINECT.calib) kinectCalibStep(d);
  liveProcessFrame();
}

// Общий шаг для любого источника (Kinect или веб-камера): маска → тени → превью
function liveProcessFrame() {
  KINECT.frames++;
  KINECT._fpsN++;
  const now = performance.now();
  if (now - KINECT._fpsT > 1000) {
    KINECT.fps = KINECT._fpsN; KINECT._fpsN = 0; KINECT._fpsT = now;
    kinectStatus();
  }

  const t0 = performance.now();
  kinectBuildMask();
  kinectBuildShadows();
  KINECT.ms = performance.now() - t0;
  kinectDrawPreview();
}

// ----- калибровка фона -----
function kinectStartCalib() {
  KINECT.calib = { n: 0, sum: new Float32Array(KINECT.KW * KINECT.KH), cnt: new Uint16Array(KINECT.KW * KINECT.KH) };
  kinectStatus();
}
function kinectCalibStep(d) {
  const c = KINECT.calib;
  for (let i = 0; i < d.length; i++) if (d[i] > 0) { c.sum[i] += d[i]; c.cnt[i]++; }
  if (++c.n >= 30) {
    const bg = new Uint16Array(d.length);
    for (let i = 0; i < d.length; i++) bg[i] = c.cnt[i] > 5 ? c.sum[i] / c.cnt[i] : 0;
    KINECT.bg = bg;
    KINECT.calib = null;
    kinectStatus();
  }
}

// ----- маска людей в координатах холста -----
function kinectMapping() {
  const s = Math.max(W / KINECT.KW, H / KINECT.KH) * KINECT.zoom;
  const sw = KINECT.KW * s, sh = KINECT.KH * s;
  return { s, ox: (W - sw) / 2 + KINECT.offX * W * 0.5, oy: (H - sh) / 2 + KINECT.offY * H * 0.5 };
}

function kinectIsPerson(ki) {
  if (KINECT.source !== "kinect") return !!KINECT.camMask && KINECT.camMask[ki] === 1;
  if (!KINECT.depth) return false;
  const v = KINECT.depth[ki];
  if (v === 0 || v < KINECT.near || v > KINECT.far) return false;
  if (KINECT.bg) {
    const b = KINECT.bg[ki];
    if (b > 0 && v > b - KINECT.bgTol) return false;
  }
  return true;
}

function kinectBuildMask() {
  const C = KINECT.CELL;
  const cols = Math.ceil(W / C), rows = Math.ceil(H / C);
  if (cols !== KINECT.mCols || rows !== KINECT.mRows) {
    KINECT.mCols = cols; KINECT.mRows = rows;
    KINECT.maskF = new Float32Array(cols * rows);
    KINECT.mask = new Uint8Array(cols * rows);
  }
  const m = kinectMapping();
  const KW = KINECT.KW, KH = KINECT.KH;
  const raw = new Uint8Array(cols * rows);

  for (let my = 0; my < rows; my++) {
    const v = Math.floor((my * C + C / 2 - m.oy) / m.s);
    if (v < 0 || v >= KH) continue;
    for (let mx = 0; mx < cols; mx++) {
      let u = Math.floor((mx * C + C / 2 - m.ox) / m.s);
      if (u < 0 || u >= KW) continue;
      if (KINECT.mirror) u = KW - 1 - u;
      if (kinectIsPerson(v * KW + u)) raw[my * cols + mx] = 1;
    }
  }

  // чистка шума (большинство 3x3) + сглаживание во времени
  const a = KINECT.smooth, f = KINECT.maskF, out = KINECT.mask;
  let cnt = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= rows) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= cols) continue;
          s += raw[yy * cols + xx];
        }
      }
      const i = y * cols + x;
      f[i] = f[i] * a + (s >= 5 ? 1 : 0) * (1 - a);
      out[i] = f[i] > 0.5 ? 1 : 0;
      cnt += out[i];
    }
  }
  KINECT.personCells = cnt;
}

function kinectAt(x, y) {
  if (!KINECT.mask) return false;
  const mx = Math.floor(x / KINECT.CELL), my = Math.floor(y / KINECT.CELL);
  return mx >= 0 && my >= 0 && mx < KINECT.mCols && my < KINECT.mRows && KINECT.mask[my * KINECT.mCols + mx] === 1;
}

// препятствие = человек ИЛИ нарисованные колонки
function liveObsAt(x, y) {
  return kinectAt(x, y) || (obsMask ? obsAt(x, y) : false);
}

// ----- карта теней: по лучу на угол, тот же формат, что у raymarch() -----
function kinectShadowFor(ep) {
  const N = KINECT.BINS, STEP = KINECT.STEP, out = new Array(N).fill(null);
  if (!KINECT.personCells) return out;  // людей нет — теней нет (колонки берутся из p.obX)
  for (let b = 0; b < N; b++) {
    const ang = (b + 0.5) / N * Math.PI * 2 - Math.PI;
    const ux = Math.cos(ang), uy = Math.sin(ang);
    for (let t = STEP; ; t += STEP) {
      const px = ep.x + ux * t, py = ep.y + uy * t;
      if (px < -1 || py < -1 || px > W + 1 || py > H + 1) break;
      if (liveObsAt(px, py)) {
        const nx = -uy, ny = ux;
        let ex1 = px, ey1 = py, ex2 = px, ey2 = py;
        for (let s = 0; s <= 260; s += 2) {
          if (!liveObsAt(px + nx * s, py + ny * s)) { ex1 = px + nx * Math.max(0, s - 2); ey1 = py + ny * Math.max(0, s - 2); break; }
        }
        for (let s = 0; s <= 260; s += 2) {
          if (!liveObsAt(px - nx * s, py - ny * s)) { ex2 = px - nx * Math.max(0, s - 2); ey2 = py - ny * Math.max(0, s - 2); break; }
        }
        out[b] = { dist: t, hx: px, hy: py, ex1, ey1, ex2, ey2 };
        break;
      }
    }
  }
  return out;
}

function kinectBuildShadows() {
  if (!KINECT.enabled || typeof epC === "undefined") return;
  const mode = epicenterSelect ? epicenterSelect.value() : "Central";
  const prev = KINECT.shadows || {};
  const build = (key, ep) => smoothShadows(kinectShadowFor(ep), prev[key], ep);
  KINECT.shadows = {
    C: mode !== "Sides" ? build("C", epC) : null,
    L: mode !== "Central" ? build("L", epL) : null,
    R: mode !== "Central" ? build("R", epR) : null
  };
}

// Сглаживание карты теней — без него края силуэта «шумят» (у глубины Kinect рваные края),
// каждый луч цепляет шум по-своему: тень за человеком режется на радиальные «прострелы»,
// а точки огибания (откуда идут вторичные волны) прыгают на десятки пикселей каждый кадр.
const SHADOW_R = 10;         // соседних лучей в каждую сторону для усреднения краёв
const SHADOW_SAME = 60;      // px: лучи с такой разницей дальности считаем одним препятствием
const SHADOW_EMA_D = 0.3;    // дальность: доля нового кадра
const SHADOW_EMA_E = 0.15;   // края (откуда идут вторичные волны): плавнее, они шумят сильнее
const SHADOW_HOLD = 3;       // пропавшая тень держится ещё столько кадров
const SHADOW_BORN = 2;       // новая тень включается, только если продержалась столько кадров

function smoothShadows(raw, prev, ep) {
  const N = raw.length, out = new Array(N).fill(null);
  const at = b => raw[(b + N) % N];
  for (let b = 0; b < N; b++) {
    let h = raw[b];
    if (!h) {
      // одиночная дырка между лучами с похожей дальностью — заполняем
      const a = at(b - 1), c = at(b + 1);
      if (a && c && Math.abs(a.dist - c.dist) < SHADOW_SAME) h = { dist: (a.dist + c.dist) / 2, ex1: (a.ex1 + c.ex1) / 2, ey1: (a.ey1 + c.ey1) / 2, ex2: (a.ex2 + c.ex2) / 2, ey2: (a.ey2 + c.ey2) / 2 };
    }
    const p = prev && prev[b];
    if (!h) {
      // тень пропала на кадр-другой (шум глубины) — держим прошлую, а не мигаем
      if (p && (p.miss || 0) < SHADOW_HOLD && shadowActive(p)) out[b] = Object.assign({}, p, { miss: (p.miss || 0) + 1 });
      continue;
    }
    // края и дальность — среднее по соседям того же препятствия (убирает радиальные «прострелы»)
    let n = 0, d = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0;
    for (let k = -SHADOW_R; k <= SHADOW_R; k++) {
      const q = at(b + k);
      if (!q || Math.abs(q.dist - h.dist) >= SHADOW_SAME) continue;
      d += q.dist; x1 += q.ex1; y1 += q.ey1; x2 += q.ex2; y2 += q.ey2; n++;
    }
    let s = { dist: d / n, ex1: x1 / n, ey1: y1 / n, ex2: x2 / n, ey2: y2 / n, age: 1, miss: 0 };
    // во времени: плавно догоняем новое положение, а не прыгаем
    if (p && Math.abs(p.dist - s.dist) < SHADOW_SAME * 2) {
      const md = (u, v) => u * (1 - SHADOW_EMA_D) + v * SHADOW_EMA_D;
      const me = (u, v) => u * (1 - SHADOW_EMA_E) + v * SHADOW_EMA_E;
      s = { dist: md(p.dist, s.dist), ex1: me(p.ex1, s.ex1), ey1: me(p.ey1, s.ey1), ex2: me(p.ex2, s.ex2), ey2: me(p.ey2, s.ey2),
        age: Math.min(99, (p.age || SHADOW_BORN) + 1), miss: 0 };
    } else if (p && shadowActive(p)) {
      // луч перескочил на другое препятствие (человек ↔ стена за ним). Переключаемся, только если
      // новое препятствие продержалось 2 кадра подряд, иначе остаёмся на прежнем — без дёрганья туда-сюда
      const sameCand = p.cand != null && Math.abs(p.cand - s.dist) < SHADOW_SAME;
      const candN = sameCand ? (p.candN || 1) + 1 : 1;
      if (candN >= 2) s.age = p.age || SHADOW_BORN;
      else s = Object.assign({}, p, { cand: s.dist, candN, miss: 0 });
    }
    // точка попадания — на луче этого угла
    const ang = (b + 0.5) / N * Math.PI * 2 - Math.PI;
    s.hx = ep.x + Math.cos(ang) * s.dist;
    s.hy = ep.y + Math.sin(ang) * s.dist;
    out[b] = s;
  }
  return out;
}

// для волн: новорождённые (меньше SHADOW_BORN кадров) тени ещё не действуют
function shadowActive(h) { return h && (h.age == null || h.age >= SHADOW_BORN); }

function kinectBin(ep, x, y) {
  const a = Math.atan2(y - ep.y, x - ep.x);
  return Math.min(KINECT.BINS - 1, Math.floor((a + Math.PI) / (Math.PI * 2) * KINECT.BINS));
}

// Хук для applyWaveSim: какое препятствие видит частица от эпицентра key
function kinectObFor(p, key, fallback) {
  if (!KINECT.enabled || !KINECT.shadows || !KINECT.personCells) return fallback;
  const tbl = KINECT.shadows[key];
  if (!tbl) return fallback;
  if (!p._kb) p._kb = { C: kinectBin(epC, p.x0, p.y0), L: kinectBin(epL, p.x0, p.y0), R: kinectBin(epR, p.x0, p.y0) };
  const h = tbl[p._kb[key]];
  return shadowActive(h) ? h : fallback;
}

// Хук для draw: прятать точки, попавшие в человека
function kinectHides(p) {
  return KINECT.enabled && KINECT.hideInside && KINECT.personCells > 0 && kinectAt(p.x0, p.y0);
}

// ----- пустое поле точек, если картинки нет -----
function kinectBlankField() {
  const g = createImage(270, 338);
  g.loadPixels();
  for (let i = 0; i < g.pixels.length; i += 4) { g.pixels[i] = g.pixels[i + 1] = g.pixels[i + 2] = 255; g.pixels[i + 3] = 255; }
  g.updatePixels();
  img = g;
  imgSrc = "blank";
  simFrame = 0;
  isPlaying = true;
  if (playBtn) playBtn.html("Pause");
  generateParticles();
}

// ----- превью глубины в панели (в экспорт не попадает) -----
let kinectPrevCanvas, kinectPrevCtx, kinectPrevImg;
function kinectDrawPreview() {
  const cam = KINECT.source !== "kinect";
  if (!kinectPrevCtx || (cam ? !KINECT.camGray : !KINECT.depth)) return;
  const KW = KINECT.KW, KH = KINECT.KH;
  // размер кадра у веб-камеры может быть другим (16:9 и т.п.)
  if (kinectPrevCanvas.width !== KW || kinectPrevCanvas.height !== KH) {
    kinectPrevCanvas.width = KW; kinectPrevCanvas.height = KH;
    kinectPrevImg = kinectPrevCtx.createImageData(KW, KH);
  }
  const d = KINECT.depth, gray = KINECT.camGray, px = kinectPrevImg.data;
  for (let v = 0; v < KH; v++) {
    for (let u = 0; u < KW; u++) {
      const su = KINECT.mirror ? KW - 1 - u : u;
      const ki = v * KW + su, o = (v * KW + u) * 4;
      if (kinectIsPerson(ki)) { px[o] = 247; px[o + 1] = 52; px[o + 2] = 61; }
      else {
        let g;
        if (cam) g = gray[ki] * 0.55;
        else { const z = d[ki]; g = z === 0 ? 0 : Math.max(20, 255 - z / 4500 * 235) * 0.55; }
        px[o] = px[o + 1] = px[o + 2] = g;
      }
      px[o + 3] = 255;
    }
  }
  kinectPrevCtx.putImageData(kinectPrevImg, 0, 0);
}

// ----- запуск / остановка выбранного источника -----
function liveStart() {
  if (KINECT.source === "kinect") {
    KINECT.KW = 320; KINECT.KH = 240;
    KINECT.camMask = null; KINECT.camGray = null;
    kinectConnect();
  } else {
    webcamStart();
  }
}
function liveStop() {
  kinectDisconnect();
  webcamStop();
  KINECT.connected = false;
  KINECT.shadows = null;
  KINECT.personCells = 0;
  if (KINECT.mask) KINECT.mask.fill(0);
  if (KINECT.maskF) KINECT.maskF.fill(0);
}

// ----- UI -----
let kinectStatusEl;
function kinectStatus() {
  if (!kinectStatusEl) return;
  let s;
  if (!KINECT.enabled) s = "выкл";
  else if (KINECT.source !== "kinect") s = webcamStatusText();
  else if (!KINECT.connected) s = "нет связи с мостом — Kinect воткнут? (мост запускает приложение Dot Waves)";
  else if (KINECT.calib) s = `калибровка фона… ${KINECT.calib.n}/30 — уйди из кадра`;
  else s = `● live${KINECT.bg ? " · фон снят" : ""}`;
  kinectStatusEl.html(s);
}

function buildKinectUI() {
  section("Live Input (Kinect / Webcam)");

  // Источник: Kinect (глубина) или веб-камера (нейросеть / вычитание фона)
  const { element: srcSel } = addRow("Live Source", createSelect());
  srcSel.option("Kinect (глубина)", "kinect");
  srcSel.option("Webcam · AI (находит людей)", "webcam-ai");
  srcSel.option("Webcam · фон (вычитание)", "webcam-diff");

  const on = createCheckbox(" Live input on (люди = препятствия)", KINECT.enabled).addClass("check").parent(ui);
  KINECT.onEl = on.elt.querySelector("input");   // для пульта с телефона (remote-stage.js); в пресеты не входит
  kinectStatusEl = createDiv("").parent(ui);
  kinectStatusEl.style("font-size", "11px").style("opacity", ".8").style("margin", "-4px 0 8px");
  on.changed(() => {
    KINECT.enabled = on.checked();
    if (KINECT.enabled) {
      liveStart();
      if (!img) kinectBlankField();
    } else {
      liveStop();
    }
    kinectStatus();
  });

  srcSel.changed(() => {
    const wasOn = KINECT.enabled;
    if (wasOn) liveStop();
    KINECT.source = srcSel.value();
    if (typeof poseRequestRGB === "function") poseRequestRGB();
    KINECT.bg = null;
    liveSourceUI();
    if (wasOn) liveStart();
    kinectStatus();
  });

  const wrap = createDiv().addClass("row").parent(ui);
  kinectPrevCanvas = createElement("canvas").parent(wrap).elt;
  kinectPrevCanvas.width = KINECT.KW; kinectPrevCanvas.height = KINECT.KH;
  Object.assign(kinectPrevCanvas.style, { width: "100%", borderRadius: "6px", background: "#000", display: "block" });
  kinectPrevCtx = kinectPrevCanvas.getContext("2d");
  kinectPrevImg = kinectPrevCtx.createImageData(KINECT.KW, KINECT.KH);

  const slider = (name, min, max, val, step, fmt, set) => {
    const r = addRow(name, createSlider(min, max, val, step), true);
    r.valueSpan.html(fmt(val));
    r.element.input(() => { const v = r.element.value(); set(v); r.valueSpan.html(fmt(v)); });
    return r.element.elt.closest(".row");
  };
  liveRows.kinect.push(slider("Near", 400, 4000, KINECT.near, 10, v => `${(v / 1000).toFixed(2)} m`, v => KINECT.near = v));
  liveRows.kinect.push(slider("Far", 500, 4500, KINECT.far, 10, v => `${(v / 1000).toFixed(2)} m`, v => KINECT.far = v));
  // наклон встроенным мотором Kinect (−27…+27°); шлём, только когда ползунок трогают
  liveRows.kinect.push(slider("Kinect Tilt", -27, 27, 0, 1, v => `${v > 0 ? "+" : ""}${v}°`, v => kinectSetTilt(v)));
  liveRows.webcam.push(slider("Webcam Sensitivity", 5, 95, CAM.sens, 1, v => `${v}%`, v => CAM.sens = v));
  slider("Kinect Zoom", 40, 250, KINECT.zoom * 100, 1, v => `${v}%`, v => KINECT.zoom = v / 100);
  slider("Kinect Offset X", -100, 100, 0, 1, v => `${v}%`, v => KINECT.offX = v / 100);
  slider("Kinect Offset Y", -100, 100, 0, 1, v => `${v}%`, v => KINECT.offY = v / 100);
  slider("Smoothing", 0, 90, KINECT.smooth * 100, 1, v => `${v}%`, v => KINECT.smooth = v / 100);

  const mir = presetTag(createCheckbox(" Mirror", KINECT.mirror).addClass("check").parent(ui), "Kinect Mirror");
  mir.changed(() => KINECT.mirror = mir.checked());
  const hide = presetTag(createCheckbox(" Hide dots inside people", KINECT.hideInside).addClass("check").parent(ui), "Kinect Hide Inside");
  hide.changed(() => KINECT.hideInside = hide.checked());

  const row = createDiv().addClass("row-flex").parent(ui);
  createButton("Capture background").parent(row).mousePressed(() => {
    if (KINECT.source === "kinect") kinectStartCalib(); else webcamStartCalib();
  });
  createButton("Clear bg").parent(row).mousePressed(() => { KINECT.bg = null; CAM.bg = null; kinectStatus(); });
  liveRows.bg = row.elt;
  createButton("Blank dot field").parent(createDiv().addClass("row").parent(ui)).mousePressed(kinectBlankField);
  if (typeof buildMonitorUI === "function") buildMonitorUI();

  createDiv(`<div class="hint">
    <b>📡 Kinect:</b> запусти <b>kinect/start_kinect.command</b>, включи галку. Near/Far — коридор глубины.
    <b>Capture background</b>: уйди из кадра на секунду — стены и пол перестанут мешать.<br/><br/>
    <b>📷 Webcam · AI:</b> нейросеть сама находит людей, свет и фон не важны. Нужен интернет при первом включении (модель ~250 КБ), видео никуда не отправляется.
    <b>Sensitivity</b> выше — ловит больше, ниже — только уверенные силуэты.<br/>
    <b>📷 Webcam · фон:</b> без интернета: уйди из кадра → <b>Capture background</b>. Сбивается, если меняется свет.<br/><br/>
    Красное на превью — то, что считается человеком. Для живого режима удобнее Wave Mode → Infinite.</div>`).parent(ui);

  liveSourceUI();
  kinectStatus();
}

// Показываем только настройки, относящиеся к выбранному источнику
const liveRows = { kinect: [], webcam: [], bg: null };
function liveSourceUI() {
  const cam = KINECT.source !== "kinect";
  liveRows.kinect.forEach(r => r && (r.style.display = cam ? "none" : ""));
  liveRows.webcam.forEach(r => r && (r.style.display = cam ? "" : "none"));
  if (liveRows.bg) liveRows.bg.style.display = KINECT.source === "webcam-ai" ? "none" : "";
}

// Вернулись в приложение: камера на телефоне после сворачивания часто «застывает» — перезапускаем её
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !KINECT.enabled || KINECT.source === "kinect") return;
  setTimeout(() => { if (!document.hidden && KINECT.enabled) { liveStop(); liveStart(); } }, 300);
});
