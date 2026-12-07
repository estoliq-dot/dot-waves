// =====================================================
// GENERATIVE WAVES TOOL - BPM AUDIO SYNC
// =====================================================

// ===== CONFIGURATION =====
const FORMATS = {
  "1080x1350 (Portrait 4:5)": [1080, 1350],
  "1080x1920 (Story 9:16)": [1080, 1920],
  "1080x1080 (Square 1:1)": [1080, 1080],
  "1920x1080 (Landscape 16:9)": [1920, 1080]   // проектор / экран
};

const COLORS = {
  White: "#FFFFFF",
  "NL Red": "#F7343D",
  Black: "#000000",
  Green: "#D3E4C9",
  Paper: "#FEF6D9",
  "Light Blue": "#E1FFF9",
  Purple: "#C7A7FF",
  Custom: null
};

const BG_COLORS = {
  "Dark (#0F0F0F)": "#0F0F0F",
  Black: "#000000",
  "Graphite (#1F1F1F)": "#1F1F1F",
  "NL Red": "#F7343D",
  Paper: "#FEF6D9",
  White: "#FFFFFF",
  Transparent: "transparent",
  Custom: null
};

const NL_RED = "#F7343D";
const NL_LOGO_PATHS = [
  "M743.749 88.1203V0H593.075V194H1080V88.1203H743.749Z",
  "M407.487 0.0533182V85.0053L152.374 1.13027L148.935 0L0 0.0533182V193H150.67V108.368L404.83 191.88L408.258 193H558.157V0.0533182H407.487Z"
];
// «4X4» из основного логотипа NL 4X4 (BRW): белым над ножкой L, в тех же координатах 1080×194;
// переведено в вектор из NL BRW Logo.png (Arial Black на iPhone нет — шрифтом не повторить)
const NL_4X4_PATH = "M830.2 7h29.9v1.4h-29.9zM874 7h33.8v1.4h-33.8zM942.6 7h31.9v1.4h-31.9zM1022.3 7h29.9v1.4h-29.9zM828.2 8h31.9v1.4h-31.9zM874.9 8h33.8v1.4h-33.8zM941.6 8h30.9v1.4h-30.9zM1020.3 8h31.9v1.4h-31.9zM827.2 9h32.8v1.4h-32.8zM875.9 9h33.8v1.4h-33.8zM940.6 9h30.9v1.4h-30.9zM1019.3 9h32.8v1.4h-32.8zM825.2 10h34.8v1.4h-34.8zM877.9 10h32.8v1.4h-32.8zM939.6 10h30.9v1.4h-30.9zM1017.3 10h34.8v1.4h-34.8zM823.2 11h36.8v1.4h-36.8zM878.9 11h33.8v1.4h-33.8zM937.7 11h31.9v1.4h-31.9zM1016.3 11h35.8v1.4h-35.8zM822.2 12h37.8v1.4h-37.8zM879.9 12h33.8v1.4h-33.8zM936.7 12h31.9v1.4h-31.9zM1014.3 12h37.8v1.4h-37.8zM820.2 13h39.8v1.4h-39.8zM880.9 13h33.8v1.4h-33.8zM935.7 13h30.9v1.4h-30.9zM1012.3 13h39.8v1.4h-39.8zM819.2 14h40.8v1.4h-40.8zM882.9 14h32.8v1.4h-32.8zM934.7 14h30.9v1.4h-30.9zM1011.3 14h40.8v1.4h-40.8zM817.2 15h42.8v1.4h-42.8zM883.9 15h32.8v1.4h-32.8zM933.7 15h30.9v1.4h-30.9zM1009.3 15h42.8v1.4h-42.8zM815.2 16h44.8v1.4h-44.8zM884.9 16h32.8v1.4h-32.8zM932.7 16h30.9v1.4h-30.9zM1008.3 16h43.8v1.4h-43.8zM814.2 17h45.8v1.4h-45.8zM885.9 17h33.8v1.4h-33.8zM930.7 17h30.9v1.4h-30.9zM1006.3 17h45.8v1.4h-45.8zM812.2 18h47.8v1.4h-47.8zM886.9 18h33.8v1.4h-33.8zM929.7 18h30.9v1.4h-30.9zM1004.4 18h47.8v1.4h-47.8zM811.2 19h48.8v1.4h-48.8zM888.9 19h32.8v1.4h-32.8zM928.7 19h30.9v1.4h-30.9zM1003.4 19h48.8v1.4h-48.8zM809.3 20h50.8v1.4h-50.8zM889.9 20h32.8v1.4h-32.8zM927.7 20h30.9v1.4h-30.9zM1001.4 20h50.8v1.4h-50.8zM807.3 21h23.9v1.4h-23.9zM833.1 21h26.9v15.4h-26.9zM890.9 21h32.8v1.4h-32.8zM926.7 21h30.9v1.4h-30.9zM1000.4 21h22.9v1.4h-22.9zM1025.3 21h26.9v15.4h-26.9zM806.3 22h22.9v1.4h-22.9zM891.9 22h63.7v1.4h-63.7zM998.4 22h23.9v1.4h-23.9zM804.3 23h23.9v1.4h-23.9zM893.9 23h60.7v1.4h-60.7zM996.4 23h23.9v1.4h-23.9zM803.3 24h22.9v1.4h-22.9zM894.9 24h58.7v1.4h-58.7zM995.4 24h22.9v1.4h-22.9zM801.3 25h23.9v1.4h-23.9zM895.9 25h56.7v1.4h-56.7zM993.4 25h23.9v1.4h-23.9zM799.3 26h23.9v1.4h-23.9zM896.8 26h54.7v1.4h-54.7zM992.4 26h22.9v1.4h-22.9zM798.3 27h22.9v1.4h-22.9zM898.8 27h50.8v1.4h-50.8zM990.4 27h23.9v1.4h-23.9zM796.3 28h23.9v1.4h-23.9zM899.8 28h48.8v1.4h-48.8zM988.4 28h23.9v1.4h-23.9zM795.3 29h22.9v1.4h-22.9zM900.8 29h46.8v1.4h-46.8zM987.4 29h22.9v1.4h-22.9zM793.3 30h23.9v1.4h-23.9zM901.8 30h44.8v1.4h-44.8zM985.4 30h23.9v1.4h-23.9zM792.3 31h22.9v1.4h-22.9zM903.8 31h40.8v2.4h-40.8zM984.4 31h22.9v1.4h-22.9zM790.3 32h22.9v1.4h-22.9zM982.5 32h23.9v1.4h-23.9zM788.4 33h23.9v1.4h-23.9zM902.8 33h42.8v1.4h-42.8zM980.5 33h23.9v1.4h-23.9zM787.4 34h22.9v1.4h-22.9zM901.8 34h45.8v1.4h-45.8zM979.5 34h22.9v1.4h-22.9zM785.4 35h23.9v1.4h-23.9zM900.8 35h47.8v1.4h-47.8zM977.5 35h23.9v1.4h-23.9zM784.4 36h90.6v1.4h-90.6zM898.8 36h50.8v1.4h-50.8zM976.5 36h90.6v1.4h-90.6zM782.4 37h92.6v1.4h-92.6zM897.8 37h52.8v1.4h-52.8zM974.5 37h92.6v1.4h-92.6zM781.4 38h93.6v11.4h-93.6zM896.8 38h54.7v1.4h-54.7zM973.5 38h93.6v11.4h-93.6zM895.9 39h57.7v1.4h-57.7zM894.9 40h59.7v1.4h-59.7zM892.9 41h62.7v1.4h-62.7zM891.9 42h64.7v1.4h-64.7zM890.9 43h31.9v1.4h-31.9zM924.7 43h32.8v1.4h-32.8zM889.9 44h31.9v1.4h-31.9zM925.7 44h33.8v1.4h-33.8zM888.9 45h30.9v1.4h-30.9zM927.7 45h32.8v1.4h-32.8zM886.9 46h31.9v1.4h-31.9zM928.7 46h32.8v1.4h-32.8zM885.9 47h31.9v1.4h-31.9zM929.7 47h32.8v1.4h-32.8zM884.9 48h31.9v1.4h-31.9zM930.7 48h32.8v1.4h-32.8zM833.1 49h26.9v10.4h-26.9zM883.9 49h31.9v1.4h-31.9zM931.7 49h32.8v1.4h-32.8zM1025.3 49h26.9v10.4h-26.9zM881.9 50h31.9v1.4h-31.9zM933.7 50h32.8v1.4h-32.8zM880.9 51h31.9v1.4h-31.9zM934.7 51h32.8v1.4h-32.8zM879.9 52h31.9v1.4h-31.9zM935.7 52h32.8v1.4h-32.8zM878.9 53h31.9v1.4h-31.9zM936.7 53h32.8v1.4h-32.8zM877.9 54h31.9v1.4h-31.9zM938.7 54h31.9v1.4h-31.9zM875.9 55h31.9v1.4h-31.9zM939.6 55h32.8v1.4h-32.8zM874.9 56h31.9v1.4h-31.9zM940.6 56h32.8v1.4h-32.8zM874 57h31.9v1.4h-31.9zM941.6 57h32.8v1.4h-32.8zM873 58h31.9v1.4h-31.9zM942.6 58h32.8v1.4h-32.8z";

const OB_COLOR = [0, 255, 43];
const OB_TOL = 18;
const EXPORT_FPS = 60;

// ===== GLOBAL STATE =====
let W = 1080, H = 1350;
let img, obsMask, obsCount = 0;
let particles = [];
let desiredCount = 20000, gamma = 1.6, minBrightToSpawn = 250, sizeMul = 1.0;
let cellSize = 6, occ, gridCols, gridRows;
let simFrame = 0, waveCount = 6, waveSpacing = 209, wavePower = 1.0;
let wavePowerNow = 1.0;  // wavePower с учётом реакции на микрофон (audio.js) — его читают волны
let pulsePowerNow = 1.0; // сила фронта импульсов (кнопка A, волны от звука) — не гасится вместе с полем
let isPlaying = true, targetBPM = 40, bpmMultiplier = 1.0, renderDurationSec = 15;
let waveMode = "infinite";
let capturer, isRecording = false, exportMode = "idle";
let pngZip, pngBusy = false, exportDirectory = null;
let epC, epL, epR, maxR_C, maxR_L, maxR_R;
let nx = 0, ny = 0, zoom = 1;

// Цвета
let dotColor = "#FFFFFF", bgColor = "#0F0F0F";

// Маска препятствий (колонки), нарисованная в инструменте — в координатах холста
let maskCanvas, maskCtx, undoStack = [];
let tool = "move", brushSize = 40;
let pointer = null;          // текущий жест мыши
let isPanning = false, showGhost = false;
let regenTimer = null;

// Превью макета
let layoutGridChk;
let layout = {
  show: false,          // макет афиши при запуске скрыт (включается в Layout preview)
  showGrid: false,
  opacity: 0.9,
  logoColor: NL_RED,
  date: "9 НОЯБРЯ",
  time: "22:30",
  title1: "МЕСТО",
  title2: "ЗАНГЕЗИ",
  venue: "ГОНЧАРНАЯ 7/4С1",
  customSrc: null
};

// ===== UI ELEMENTS =====
let ui, fileInput, resSelect, modeSelect, shapeSelect, colorSelect, epicenterSelect;
let bgSelect, dotPicker, bgPicker, offXSlider, offYSlider, zoomSlider;
let colCountSlider, colWidthSlider, brushSlider, toolButtons = {};
let countSlider, sizeSlider, waveCountSlider, waveSpacingSlider, wavePowerSlider;
let bpmSlider, bpmSyncSelect, durationSelect, frameSlider, exportMethodSelect;
let playBtn, regenBtn, saveBtn, recordBtn, sequenceBtn, mp4Btn;
let waveModeSelect;
let labels = {};

// =====================================================
// SETUP & GEOMETRY
// =====================================================

function setup() {
  createCanvas(W, H).parent("canvas-wrap");
  pixelDensity(1);
  frameRate(EXPORT_FPS);
  updateGeometry();
  initMaskLayer();
  ui = select("#ui");
  buildUI();
  renderLayout();
  paintBackground();
  drawPlaceholder();
}

function paintBackground() {
  if (bgColor === "transparent") clear();
  else background(bgColor);
}

function scheduleRegen(delay = 200) {
  clearTimeout(regenTimer);
  regenTimer = setTimeout(() => {
    if (img && !isRecording) generateParticles();
  }, delay);
}

function updateGeometry() {
  epC = createVector(W / 2, H);
  epL = createVector(0, H);
  epR = createVector(W, H);
  maxR_C = computeMaxR(epC);
  maxR_L = computeMaxR(epL);
  maxR_R = computeMaxR(epR);
}

function computeMaxR(ep) {
  return max(
    dist(ep.x, ep.y, 0, 0),
    dist(ep.x, ep.y, W, 0),
    dist(ep.x, ep.y, 0, H),
    dist(ep.x, ep.y, W, H)
  );
}

// =====================================================
// MAIN DRAW LOOP
// =====================================================

// p5 вызывает draw() каждый кадр; ошибка внутри не должна останавливать анимацию — ловим и пишем один раз
let drawErrAt = 0;
function draw() {
  try { drawFrame(); }
  catch (e) {
    const now = performance.now();
    if (now - drawErrAt > 5000) { drawErrAt = now; console.error("Dot Waves: ошибка в кадре", e); }
  }
}

function drawFrame() {
  if (frameCount % 15 === 1) loopInfoUI();
  paintBackground();

  // Пока двигаем/масштабируем картинку — показываем её полупрозрачно вместо точек
  if (img && (isPanning || showGhost)) {
    const m = getMapping(img, modeSelect.value());
    tint(255, 150);
    image(img, m.ox, m.oy, m.sw, m.sh);
    noTint();
    updateDebug();
    return;
  }

  if (!img || !particles.length) {
    drawPlaceholder();
    updateDebug();
    return;
  }

  const MAX_FRAMES = totalFrames();
  if (+frameSlider.elt.max !== MAX_FRAMES) frameSlider.attribute("max", MAX_FRAMES);
  
  // Protection against overflow during export
  if (isRecording && simFrame >= MAX_FRAMES) {
    updateDebug();
    return;
  }

  // Timeline update
  // Темп (tempo.js): вживую — по реальным часам / MIDI clock, в паузе и экспорте — от кадра таймлайна
  if (isRecording) {
    frameSlider.value(simFrame);
    tempoUpdate(MAX_FRAMES, false);
  } else if (isPlaying) {
    tempoUpdate(MAX_FRAMES, true);
    frameSlider.value(simFrame);
  } else {
    simFrame = frameSlider.value();
    tempoUpdate(MAX_FRAMES, false);
  }
  audioUpdate();    // микрофон → wavePowerNow (audio.js)
  gamepadUpdate();  // геймпад: курки, стики, кнопки (gamepad.js)
  updatePulses();   // импульсы от кнопки A
  if (typeof midiOutUpdate === "function") midiOutUpdate();   // движения → MIDI в Ableton (midi-out.js)

  // подпись кадра — не каждый кадр и только если изменилась (каждая запись в страницу — лишний пересчёт вёрстки)
  if (frameCount % 6 === 0 || isRecording) {
    const ft = `Frame: ${floor(simFrame)}/${MAX_FRAMES} (${(MAX_FRAMES / EXPORT_FPS).toFixed(2)}s @ ${EXPORT_FPS}fps)`;
    if (ft !== labels.frameText) { labels.frameText = ft; labels.frame.html(ft); }
  }

  const shape = shapeSelect.value();
  // GPU (gpu.js); если WebGL2 нет или выбран CPU — считаем на процессоре
  if (!gpuRender(shape)) {
    // CPU: одним путём через canvas 2D (в ~20 раз быстрее push/translate/rotate на точку)
    const ctx = drawingContext;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = dotColor;
    ctx.beginPath();

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (kinectHides(p)) continue;
      const out = applyWaveSim(p);
      pathParticle(ctx, shape, out.x, out.y, out.sz, out.rot);
    }

    ctx.fill();
    ctx.restore();
  }

  drawWaveLines();  // красные кольца-фронты поверх точек (если включены)
  drawPulses();     // кольца импульсов (кнопка A, жесты скелета)
  if (typeof drawPose === "function") drawPose();   // скелет поверх (pose.js), только вживую

  // (рамка холста теперь задаётся CSS и не попадает в экспорт)
  updateDebug();

  if (isRecording) {
    processExport(MAX_FRAMES);
  }
}

// =====================================================
// PARTICLE RENDERING
// =====================================================

// ----- Линии волн: фронт каждой волны = окружность радиуса u вокруг эпицентра -----
// Те же u, что в applyWaveSim / шейдере (waveT, шаг, Infinite/Finite, бесшовный цикл),
// поэтому линия проходит ровно там, где волна сдвигает точки.
const WAVE_LINES = { on: false, color: "#F7343D", width: 3, opacity: 1, moveDots: false };

// С линиями волн точки по умолчанию стоят: волну показывают только линии.
function dotsStill() { return WAVE_LINES.on && !WAVE_LINES.moveDots; }

// ----- Импульсы: одиночные волны «по кнопке» (A на геймпаде) -----
// Кольцо растёт от точки с постоянной скоростью и толкает точки той же формулой, что волны.
// Только вживую: при покадровом экспорте импульсов нет.
const PULSES = [];
const PULSE_MAX = 16;           // столько же слотов в шейдере
const PULSE_SPEED = 900;        // px/с (по умолчанию)
let pulseLast = 0;

// dx, dy, spread — направленная волна (дуга шириной ±spread рад по ходу движения); без них — круг
// speed — px/с (волны от звука летят быстрее); quiet — без красной линии, пока «Линии волн» выключены
function firePulse(x, y, strength = 1, dx = 0, dy = 0, spread = Math.PI, speed = PULSE_SPEED, quiet = false) {
  if (PULSES.length >= PULSE_MAX) PULSES.shift();
  const len = Math.hypot(dx, dy);
  const dir = len > 0 && spread < Math.PI;
  PULSES.push({ x, y, r: 0, k: 0, strength, speed, quiet, born: performance.now(),
    dx: dir ? dx / len : 0, dy: dir ? dy / len : 0, cs: dir ? Math.cos(spread) : -1, spread: dir ? spread : Math.PI });
}

// вес направленной волны в точке: 1 по оси, плавно к нулю на краях дуги
function pulseWeight(P, dx, dy, d) {
  if (P.cs <= -1) return 1;
  const c = (dx * P.dx + dy * P.dy) / d;
  return c <= P.cs ? 0 : smoothstep(P.cs, P.cs + (1 - P.cs) * 0.35, c);
}

// вызывается из draw(): растим радиус по реальному времени
function updatePulses() {
  const now = performance.now();
  const dt = pulseLast ? Math.min(0.1, (now - pulseLast) / 1000) : 0;
  pulseLast = now;
  if (isRecording) { PULSES.length = 0; return; }
  const ts = typeof timeScale === "number" ? timeScale : 1;
  const far = Math.hypot(W, H) + 200;
  for (let i = PULSES.length - 1; i >= 0; i--) {
    const P = PULSES[i];
    P.r += (P.speed || PULSE_SPEED) * dt * ts;
    // как у обычной волны: плавно появляется у источника и затухает к краю
    P.k = P.strength * smoothstep(0, 120, P.r) * Math.pow(0.93, P.r / 400) * 1.4;
    if (P.r > far) PULSES.splice(i, 1);
  }
}

function drawPulses() {
  if (!PULSES.length) return;
  const ctx = drawingContext;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.strokeStyle = WAVE_LINES.color;
  for (const P of PULSES) {
    if (P.quiet && !WAVE_LINES.on) continue;   // волны от звука: линия — только с «Линиями волн»
    const a = Math.min(1, P.k) * WAVE_LINES.opacity;
    if (a <= 0.02) continue;
    ctx.globalAlpha = a;
    ctx.lineWidth = WAVE_LINES.width * 1.8;
    ctx.beginPath();
    if (P.cs > -1) { const a = Math.atan2(P.dy, P.dx); ctx.arc(P.x, P.y, P.r, a - P.spread, a + P.spread); }
    else ctx.arc(P.x, P.y, P.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWaveLines() {
  if (!WAVE_LINES.on) return;
  const ctx = drawingContext;
  const mode = epicenterSelect.value();
  const eps = [];
  if (mode !== "Sides") eps.push([epC, maxR_C]);
  if (mode !== "Central") eps.push([epL, maxR_L], [epR, maxR_R]);

  // со звуком линии «дышат» вместе с силой волн
  const pulse = wavePower > 0.01 ? Math.min(1.6, Math.max(0.15, wavePowerNow / wavePower)) : 1;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.strokeStyle = WAVE_LINES.color;
  ctx.lineWidth = WAVE_LINES.width * Math.min(1.4, Math.max(0.6, pulse));
  for (const [ep, maxR] of eps) {
    const iters = waveMode === "infinite" ? Math.ceil(maxR / waveSpacing) + 2 : waveCount;
    const cyc = iters * waveSpacing;
    const finiteLoop = waveMode !== "infinite" && loopT > 0;
    const copies = finiteLoop ? Math.min(64, Math.ceil((maxR + iters * waveSpacing) / loopT) + 1) : 1;
    for (let c = 0; c < copies; c++) {
      const tBase = waveT + c * loopT;
      for (let i = 0; i < iters; i++) {
        let u = tBase - i * waveSpacing;
        if (waveMode === "infinite") u = ((u % cyc) + cyc) % cyc;
        else if (u < 0) continue;
        u += 2;
        if (u > maxR + WAVE_LINES.width) continue;
        // как интенсивность волны: плавное появление у эпицентра и лёгкое затухание к краю
        const a = smoothstep(0, 180, u) * Math.pow(0.95, u / maxR) * WAVE_LINES.opacity * Math.min(1, pulse);
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, u, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// Добавляет частицу (круг / квадрат / треугольник) в общий путь — CPU-режим отрисовки
function pathParticle(ctx, shape, x, y, sz, rot) {
  if (shape === "circle") {
    const r = sz * 0.5;
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, 6.283185307);
    return;
  }
  const c = Math.cos(rot), s = Math.sin(rot);
  const pt = (lx, ly, first) => {
    const px = x + lx * c - ly * s, py = y + lx * s + ly * c;
    if (first) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  };
  if (shape === "square") {
    const h = sz * 0.5;
    pt(-h, -h, true); pt(h, -h); pt(h, h); pt(-h, h);
  } else {
    const w = sz * 0.9, hh = w;  // h = 2w, половина = w
    pt(0, -hh, true); pt(w * 0.5, hh); pt(-w * 0.5, hh);
  }
  ctx.closePath();
}

// =====================================================
// WAVE SIMULATION
// =====================================================

function applyWaveSim(p) {
  const still = dotsStill();
  if (still && !PULSES.length) return { x: p.x0, y: p.y0, sz: p.sz, rot: p.rot0 };
  let x = p.x0;
  let y = p.y0;
  let dispX = 0, dispY = 0, tangX = 0, tangY = 0;

  const baseThick = max(6, waveSpacing * 0.35);
  const mode = epicenterSelect.value();

  // параметры фронта от силы волны; со звуком (audio.js) у каждого кольца своя сила
  let snapStrength, cutAhead, cutBehind, g2a, g2b, tailK, tangK;
  const setPower = pw => {
    const wp01 = constrain(pw, 0, 4) / 4;
    const thickness = baseThick * (0.3 + 1.8 * wp01);
    const tail = thickness * (0.7 + 3.1 * wp01);
    snapStrength = 0.55 * pw;
    cutAhead = thickness * 0.85 * 3.5;
    cutBehind = thickness * 3.5;
    g2a = 2 * (thickness * 0.85) ** 2;
    g2b = 2 * thickness ** 2;
    tailK = Math.max(1, tail);
    tangK = 2 * (thickness * 0.1);
  };
  setPower(wavePowerNow);

  // Вклад одной волны от источника на расстоянии d (dx, dy — от источника к точке)
  const addWave = (d, dx, dy, r, int, seed) => {
    const delta = d - r;
    let f;
    if (delta >= 0) {
      f = Math.exp(-(delta * delta) / g2a) * 0.45;
    } else {
      f = Math.exp(-(delta * delta) / g2b) * Math.exp(delta / tailK);
    }
    const disp = (-delta) * snapStrength * f * int;
    const tang = (fastNoise(x * 0.004, y * 0.004, r * 0.01 + seed) - 0.5) * tangK * f * int;
    dispX += (dx / d) * disp;
    dispY += (dy / d) * disp;
    tangX += (-dy / d) * tang;
    tangY += (dx / d) * tang;
  };
  // далеко от фронта вклад < 0.2% — такие волны пропускаем до дорогих вычислений
  const near = delta => delta <= cutAhead && delta >= -cutBehind;

  const addWaveContribution = (ep, maxR, offset, hitInfo) => {
    // Infinite: столько волн, чтобы заполнить экран; Finite: фиксированное количество
    const waveIterations = waveMode === "infinite" ? Math.ceil(maxR / waveSpacing) + 2 : waveCount;
    const cycleLength = waveIterations * waveSpacing;

    // всё, что не зависит от номера волны, — считаем один раз на точку
    const dx0 = x - ep.x;
    const dy0 = y - ep.y;
    const d0 = Math.sqrt(dx0 * dx0 + dy0 * dy0) + 1e-6;
    const blocked = hitInfo && hitInfo.dist < d0;
    const uHit = blocked ? Math.max(0, hitInfo.dist - 2) : -1;

    let srcs = null;
    if (blocked) {
      const mk = (sx, sy, k, seed) => {
        const dx = x - sx, dy = y - sy;
        return { dx, dy, d: Math.sqrt(dx * dx + dy * dy) + 1e-6, k, seed: offset + seed };
      };
      srcs = [
        mk(hitInfo.hx, hitInfo.hy, 0.59, 31.7),
        mk(hitInfo.ex1, hitInfo.ey1, 0.85, 77),
        mk(hitInfo.ex2, hitInfo.ey2, 0.85, 99),
        mk((hitInfo.ex1 + hitInfo.ex2) * 0.5, (hitInfo.ey1 + hitInfo.ey2) * 0.5, 0.3, 111)
      ];
    }

    // Finite + Seamless loop: пачка волн запускается заново каждые loopT px,
    // а пачки из прошлых циклов продолжают лететь — так последний кадр совпадает с первым.
    // Волны дальше maxR + диагональ (+ запас) уже никого не задевают — ни сами, ни отражения от колонок.
    const finiteLoop = waveMode !== "infinite" && loopT > 0;
    const uLimit = maxR + Math.hypot(W, H) + cutBehind + cutAhead + 40;
    const copies = finiteLoop ? Math.min(64, Math.ceil((uLimit + waveIterations * waveSpacing) / loopT) + 1) : 1;

    for (let c = 0; c < copies; c++) {
    const tBase = waveT + c * loopT;
    if (c > 0 && tBase - (waveIterations - 1) * waveSpacing > uLimit) break;

    for (let i = 0; i < waveIterations; i++) {
      let u = tBase - i * waveSpacing;   // waveT считает tempo.js

      // В бесконечном режиме зацикливаем волны
      if (waveMode === "infinite") {
        u = ((u % cycleLength) + cycleLength) % cycleLength;
      } else if (u < 0 || u > uLimit) {
        continue;
      }
      u += 2;

      const doMain = (!blocked || u <= uHit) && near(d0 - u);
      const uAfter = u - uHit;
      const doHit = blocked && u > uHit &&
        (near(srcs[0].d - uAfter) || near(srcs[1].d - uAfter) || near(srcs[2].d - uAfter) || near(srcs[3].d - uAfter));
      if (!doMain && !doHit) continue;

      const ramp = smoothstep(0, 180, u);
      const intensity = Math.pow(0.95, u / maxR) * ramp;

      if (doMain) addWave(d0, dx0, dy0, u, intensity, offset);
      if (doHit) {
        for (let s = 0; s < 4; s++) {
          const S = srcs[s];
          if (near(S.d - uAfter)) addWave(S.d, S.dx, S.dy, uAfter, intensity * S.k, S.seed);
        }
      }
    }
    }
  };

  // Kinect: живые тени от людей подменяют статичные (kinect.js)
  // источник волн сдвинут геймпадом → заранее посчитанные тени колонок неверны, не используем
  const obC = kinectObFor(p, "C", gpEpMoved ? null : p.obC);
  const obL = mode !== "Central" ? kinectObFor(p, "L", p.obL) : p.obL;
  const obR = mode !== "Central" ? kinectObFor(p, "R", p.obR) : p.obR;

  if (still) {
    // точки стоят — двигают их только импульсы (кнопка A)
  } else if (mode === "Central") {
    addWaveContribution(epC, maxR_C, 0, obC);
  } else if (mode === "Sides") {
    addWaveContribution(epL, maxR_L, 10, obL);
    addWaveContribution(epR, maxR_R, 20, obR);
  } else {
    addWaveContribution(epC, maxR_C, 0, obC);
    addWaveContribution(epL, maxR_L, 10, obL);
    addWaveContribution(epR, maxR_R, 20, obR);
  }

  // импульсы (кнопка A на геймпаде, волны от звука): отдельные кольца, без теней, своя сила фронта
  setPower(pulsePowerNow);
  for (let k = 0; k < PULSES.length; k++) {
    const P = PULSES[k];
    const dx = x - P.x, dy = y - P.y, d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
    if (!near(d - P.r)) continue;
    const w = pulseWeight(P, dx, dy, d);
    if (w > 0) addWave(d, dx, dy, P.r, P.k * w, 300 + k * 13);
  }

  x = constrain(x + dispX + tangX, -20, W + 20);
  y = constrain(y + dispY + tangY, -20, H + 20);

  return {
    x: x,
    y: y,
    sz: p.sz,
    rot: p.rot0 + (tangX + tangY) * 0.02
  };
}

// =====================================================
// PARTICLE GENERATION
// =====================================================

function generateParticles() {
  if (!img) return;

  img.loadPixels();
  const mode = modeSelect.value();
  const m = getMapping(img, mode);
  
  buildObstacleMask(m);
  initOccGrid();

  particles = [];
  const target = desiredCount;
  const maxAttempts = max(20000, target * 50);
  const darkCutoff = max(0, 255 - minBrightToSpawn);
  let attempts = 0;
  let accepted = 0;

  while (accepted < target && attempts < maxAttempts) {
    attempts++;
    const x = random(W);
    const y = random(H);
    
    if (obsAt(x, y)) continue;

    const uv = frameToImage(x, y, m);
    if (!uv || isObstacleAt(uv.ix, uv.iy)) continue;

    const br = getBrightness(uv.ix, uv.iy);
    if (br <= darkCutoff) continue;
    if (random() > pow(br / 255, gamma)) continue;
    if (isOccupied(x, y)) continue;

    setOccupied(x, y);

    const sz = lerp(0.9, 2.6, min(1, br / 255 * 1.2)) * sizeMul * random(0.9, 1.15);
    
    particles.push({
      x0: x + random(-0.6, 0.6),
      y0: y + random(-0.6, 0.6),
      sz: sz,
      rot0: random(TWO_PI),
      obC: raymarch(epC, x, y),
      obL: raymarch(epL, x, y),
      obR: raymarch(epR, x, y)
    });

    accepted++;
  }

  showGhost = false;
  labels.count.html(particles.length.toString());
}

// =====================================================
// OBSTACLE DETECTION
// =====================================================

function isObstacleRGB(r, g, b) {
  return abs(r - OB_COLOR[0]) <= OB_TOL &&
         abs(g - OB_COLOR[1]) <= OB_TOL &&
         abs(b - OB_COLOR[2]) <= OB_TOL;
}

function isObstacleAt(ix, iy) {
  const i = 4 * (iy * img.width + ix);
  return isObstacleRGB(
    img.pixels[i],
    img.pixels[i + 1],
    img.pixels[i + 2]
  );
}

function buildObstacleMask(m) {
  obsMask = new Uint8Array(W * H);
  obsCount = 0;
  const drawn = maskCtx.getImageData(0, 0, W, H).data;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      // 1) колонки, нарисованные в инструменте
      if (drawn[idx * 4 + 3] > 127) {
        obsMask[idx] = 1;
        obsCount++;
        continue;
      }
      // 2) зелёные (#00FF2B) области в самой картинке
      const uv = frameToImage(x + 0.5, y + 0.5, m);
      if (uv && isObstacleAt(uv.ix, uv.iy)) {
        obsMask[idx] = 1;
        obsCount++;
      }
    }
  }
}

function obsAt(x, y) {
  const xi = floor(x);
  const yi = floor(y);
  return xi >= 0 && yi >= 0 && xi < W && yi < H && obsMask[yi * W + xi] === 1;
}

function raymarch(ep, x, y) {
  if (!obsMask) return null;

  const dx = x - ep.x;
  const dy = y - ep.y;
  const d = sqrt(dx * dx + dy * dy);
  if (d < 1e-6) return null;

  const ux = dx / d;
  const uy = dy / d;
  const steps = min(400, ceil(d / 7));

  for (let i = 0, t = 7; i < steps; i++, t += 7) {
    if (t >= d) break;
    
    const px = ep.x + ux * t;
    const py = ep.y + uy * t;
    
    if (obsAt(px, py)) {
      const nx = -uy;
      const ny = ux;
      let ex1 = px, ey1 = py, ex2 = px, ey2 = py;

      for (let s = 0; s <= 260; s += 2) {
        if (!obsAt(px + nx * s, py + ny * s)) {
          ex1 = px + nx * max(0, s - 2);
          ey1 = py + ny * max(0, s - 2);
          break;
        }
      }

      for (let s = 0; s <= 260; s += 2) {
        if (!obsAt(px - nx * s, py - ny * s)) {
          ex2 = px - nx * max(0, s - 2);
          ey2 = py - ny * max(0, s - 2);
          break;
        }
      }

      return {
        dist: t,
        hx: px,
        hy: py,
        ex1: ex1,
        ey1: ey1,
        ex2: ex2,
        ey2: ey2
      };
    }
  }

  return null;
}

// =====================================================
// IMAGE MAPPING
// =====================================================

function getMapping(imgRef, mode) {
  const iw = imgRef.width;
  const ih = imgRef.height;
  const s = (mode === "FIT" ? min(W / iw, H / ih) : max(W / iw, H / ih)) * zoom;
  const sw = iw * s;
  const sh = ih * s;
  // nx/ny: сдвиг в долях половины холста (-1..1 = до края)
  const ox = (W - sw) * 0.5 + nx * W * 0.5;
  const oy = (H - sh) * 0.5 + ny * H * 0.5;
  return { ox: ox, oy: oy, sw: sw, sh: sh };
}

function frameToImage(x, y, m) {
  const u = (x - m.ox) / m.sw;
  const v = (y - m.oy) / m.sh;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return {
    ix: floor(u * (img.width - 1)),
    iy: floor(v * (img.height - 1))
  };
}

function getBrightness(ix, iy) {
  const i = 4 * (iy * img.width + ix);
  return 0.2126 * img.pixels[i] + 0.7152 * img.pixels[i + 1] + 0.0722 * img.pixels[i + 2];
}

// =====================================================
// OCCUPANCY GRID
// =====================================================

function initOccGrid() {
  gridCols = ceil(W / cellSize);
  gridRows = ceil(H / cellSize);
  occ = new Uint8Array(gridCols * gridRows);
}

function cellIndex(x, y) {
  const cx = constrain(floor(x / cellSize), 0, gridCols - 1);
  const cy = constrain(floor(y / cellSize), 0, gridRows - 1);
  return cy * gridCols + cx;
}

function isOccupied(x, y) {
  return occ[cellIndex(x, y)] === 1;
}

function setOccupied(x, y) {
  occ[cellIndex(x, y)] = 1;
}

// =====================================================
// EXPORT FUNCTIONS
// =====================================================

async function startPNGSequenceExport() {
  if (!img || !particles.length) {
    alert("Сначала загрузите изображение!");
    return;
  }

  const method = exportMethodSelect.value();

  if (method === "folder" && "showDirectoryPicker" in window) {
    try {
      exportDirectory = await window.showDirectoryPicker({
        mode: "readwrite",
        startIn: "downloads"
      });

      exportMode = "png-sequence";
      isRecording = true;
      isPlaying = false;
      simFrame = 0;
      pngBusy = false;
      frameSlider.value(0);

      sequenceBtn.html("Exporting PNGs...");
      setExportButtonsDisabled(true);
    } catch (err) {
      if (err.name !== "AbortError") {
        alert(`Ошибка выбора папки: ${err.message}`);
      }
    }
  } else {
    if (typeof JSZip === "undefined" || typeof saveAs === "undefined") {
      alert("Не удалось загрузить JSZip/FileSaver.");
      return;
    }

    pngZip = new JSZip();
    exportMode = "png-sequence-zip";
    isRecording = true;
    isPlaying = false;
    simFrame = 0;
    pngBusy = false;
    frameSlider.value(0);

    sequenceBtn.html("Exporting to ZIP...");
    setExportButtonsDisabled(true);
  }
}

function startVideoRecording() {
  if (!img || !particles.length) {
    alert("Сначала загрузите изображение!");
    return;
  }

  capturer = new CCapture({
    format: "webm",
    framerate: EXPORT_FPS,
    verbose: false
  });

  exportMode = "webm";
  isRecording = true;
  isPlaying = false;
  simFrame = 0;
  frameSlider.value(0);

  recordBtn.html("Rendering WebM...");
  setExportButtonsDisabled(true);

  capturer.start();
}

// ----- MP4 (WebCodecs H.264 + mp4-muxer), покадрово, без потерь кадров -----
let mp4 = null;  // { encoder, muxer }

async function startMp4Export() {
  if (!img || !particles.length) {
    alert("Сначала загрузите изображение!");
    return;
  }
  if (!("VideoEncoder" in window) || typeof Mp4Muxer === "undefined") {
    alert("Этот браузер не умеет кодировать MP4 (нужен Chrome / Edge / Safari 16.4+). Используй WebM или PNG.");
    return;
  }

  const base = { width: W, height: H, bitrate: 24_000_000, framerate: EXPORT_FPS };
  let config = null;
  // High → Main → Baseline, все с уровнем, который тянет 1080×1920@60
  for (const codec of ["avc1.640033", "avc1.4d0033", "avc1.420033"]) {
    try {
      const c = { ...base, codec };
      if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break; }
    } catch (e) {}
  }
  if (!config) {
    alert("H.264 кодировщик недоступен в этом браузере. Используй WebM или PNG.");
    return;
  }

  const muxer = new Mp4Muxer.Muxer({
    target: new Mp4Muxer.ArrayBufferTarget(),
    video: { codec: "avc", width: W, height: H, frameRate: EXPORT_FPS },
    fastStart: "in-memory"
  });
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: e => {
      console.error(e);
      alert(`Ошибка кодирования MP4: ${e.message}`);
      cleanupExport();
    }
  });
  encoder.configure(config);
  mp4 = { encoder, muxer };

  exportMode = "mp4";
  isRecording = true;
  isPlaying = false;
  simFrame = 0;
  frameSlider.value(0);
  mp4Btn.html("Rendering MP4...");
  setExportButtonsDisabled(true);
}

function captureMp4Frame(MAX_FRAMES) {
  if (!mp4 || pngBusy) return;
  // не даём очереди кодировщика разрастись: кадр просто перерисуется на следующем тике
  if (mp4.encoder.encodeQueueSize > 6) return;

  const canvas = document.querySelector("#canvas-wrap canvas.p5Canvas");
  const us = 1e6 / EXPORT_FPS;
  const frame = new VideoFrame(canvas, { timestamp: Math.round(simFrame * us), duration: Math.round(us) });
  mp4.encoder.encode(frame, { keyFrame: simFrame % (EXPORT_FPS * 2) === 0 });
  frame.close();

  simFrame++;
  frameSlider.value(simFrame);
  mp4Btn.html(`MP4: ${simFrame}/${MAX_FRAMES}`);
  if (simFrame >= MAX_FRAMES) {
    pngBusy = true;  // блокируем повторный вход, пока финализируем
    finishExport();
  }
}

function processExport(MAX_FRAMES) {
  if (exportMode === "mp4") {
    captureMp4Frame(MAX_FRAMES);
    return;
  }

  // WebM Export
  if (exportMode === "webm") {
    const canvas = document.querySelector("#canvas-wrap canvas.p5Canvas");
    if (canvas) capturer.capture(canvas);
    
    simFrame++;
    frameSlider.value(simFrame);
    
    if (simFrame >= MAX_FRAMES) {
      finishExport();
    }
    return;
  }

  // PNG to Folder
  if (exportMode === "png-sequence" && !pngBusy) {
    if (simFrame >= MAX_FRAMES) {
      finishExport();
      return;
    }
    
    pngBusy = true;
    exportCurrentFrameToFolder()
      .then(() => {
        pngBusy = false;
        simFrame++;
        frameSlider.value(simFrame);
        
        if (simFrame >= MAX_FRAMES) {
          finishExport();
        }
      })
      .catch(err => {
        console.error(err);
        alert(`Ошибка экспорта: ${err.message}`);
        cleanupExport();
      });
    return;
  }

  // PNG to ZIP
  if (exportMode === "png-sequence-zip" && !pngBusy) {
    if (simFrame >= MAX_FRAMES) {
      finishExport();
      return;
    }
    
    pngBusy = true;
    exportCurrentFrameToZip()
      .then(() => {
        pngBusy = false;
        simFrame++;
        frameSlider.value(simFrame);
        
        if (simFrame >= MAX_FRAMES) {
          finishExport();
        }
      })
      .catch(err => {
        console.error(err);
        alert(`Ошибка экспорта: ${err.message}`);
        cleanupExport();
      });
    return;
  }
}

async function exportCurrentFrameToFolder() {
  const canvas = document.querySelector("#canvas-wrap canvas.p5Canvas");
  if (!canvas || !exportDirectory) {
    throw new Error("Canvas or directory not available");
  }

  const frameNumber = String(simFrame).padStart(5, "0");
  const fileName = `frame_${frameNumber}.png`;

  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error(`Failed to create PNG for frame ${frameNumber}`));
        return;
      }

      try {
        const fileHandle = await exportDirectory.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();

        const MAX = totalFrames();
        const current = min(simFrame + 1, MAX);
        sequenceBtn.html(`Exporting: ${current}/${MAX}`);
        
        resolve();
      } catch (err) {
        reject(err);
      }
    }, "image/png");
  });
}

function exportCurrentFrameToZip() {
  return new Promise((resolve, reject) => {
    const canvas = document.querySelector("#canvas-wrap canvas.p5Canvas");
    if (!canvas) {
      reject(new Error("Canvas not found"));
      return;
    }

    const frameNumber = String(simFrame).padStart(5, "0");
    
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error(`Failed to create PNG for frame ${frameNumber}`));
        return;
      }

      pngZip.file(`frame_${frameNumber}.png`, blob);
      
      const MAX = totalFrames();
      const current = min(simFrame + 1, MAX);
      sequenceBtn.html(`Packing: ${current}/${MAX}`);
      
      resolve();
    }, "image/png");
  });
}

async function finishExport() {
  if (exportMode === "mp4" && mp4) {
    mp4Btn.html("Finalizing MP4...");
    try {
      await mp4.encoder.flush();
      mp4.muxer.finalize();
      const blob = new Blob([mp4.muxer.target.buffer], { type: "video/mp4" });
      saveAs(blob, `waves_BPM${targetBPM}_${W}x${H}_${(totalFrames() / EXPORT_FPS).toFixed(1)}s${LOOP.on ? "_loop" : ""}_${EXPORT_FPS}fps.mp4`);
    } catch (err) {
      console.error(err);
      alert(`Ошибка сборки MP4: ${err.message}`);
    }
  }
  else if (exportMode === "webm") {
    capturer.stop();
    capturer.save();
  }
  else if (exportMode === "png-sequence") {
    alert(`✅ Экспортировано ${simFrame} кадров в выбранную папку!`);
  }
  else if (exportMode === "png-sequence-zip") {
    sequenceBtn.html("Packaging ZIP...");
    try {
      const zipBlob = await pngZip.generateAsync({ type: "blob" });
      saveAs(zipBlob, `waves_${(totalFrames() / EXPORT_FPS).toFixed(1)}s${LOOP.on ? "_loop" : ""}_${EXPORT_FPS}fps.zip`);
    } catch (err) {
      console.error(err);
      alert(`Ошибка создания ZIP: ${err.message}`);
    }
  }

  cleanupExport();
}

function cleanupExport() {
  exportMode = "idle";
  isRecording = false;
  capturer = null;
  pngZip = null;
  pngBusy = false;
  exportDirectory = null;
  if (mp4) {
    try { if (mp4.encoder.state !== "closed") mp4.encoder.close(); } catch (e) {}
    mp4 = null;
  }
  simFrame = 0;
  frameSlider.value(0);

  mp4Btn.html("Render MP4 (60fps)");
  recordBtn.html("Render WebM (60fps)");
  sequenceBtn.html(`Export PNG Sequence (${EXPORT_FPS}fps)`);
  setExportButtonsDisabled(false);
}

function setExportButtonsDisabled(disabled) {
  [recordBtn, sequenceBtn, mp4Btn].forEach(b => {
    if (disabled) b.attribute("disabled", "true");
    else b.removeAttribute("disabled");
  });
}

// =====================================================
// UI BUILDER
// =====================================================

const PRESET_SKIP = new Set(["Timeline"]);

function addRow(labelText, element, showValue = false) {
  const row = createDiv().addClass("row").parent(ui);
  // всё, что добавлено через addRow, попадает в пресеты под ключом = подпись
  if (labelText && !PRESET_SKIP.has(labelText)) presetTag(element, labelText);

  if (labelText) {
    if (showValue) {
      const labelDiv = createDiv().addClass("label-value").parent(row);
      createElement("label", labelText).parent(labelDiv);
      const valueSpan = createElement("span", "").parent(labelDiv);
      element.parent(row);
      return { element: element, valueSpan: valueSpan };
    } else {
      createElement("label", labelText).parent(row);
    }
  }

  element.parent(row);
  return { element: element };
}

function section(title) {
  createElement("h2", title).parent(ui);
}

function updateFrameLabels() {
  offXSlider.value(round(nx * 100));
  offYSlider.value(round(ny * 100));
  labels.offX.html(`${round(nx * 100)}%`);
  labels.offY.html(`${round(ny * 100)}%`);
  labels.zoom.html(`${round(zoom * 100)}%`);
}

// ----- Obstacles / columns UI -----
function buildObstacleUI() {
  section("Columns / Obstacles");

  const toolRow = createDiv().addClass("row tools").parent(ui);
  [["move", "Move"], ["brush", "Brush"], ["rect", "Rect"], ["erase", "Erase"]].forEach(([id, name]) => {
    toolButtons[id] = createButton(name).parent(toolRow);
    toolButtons[id].mousePressed(() => setTool(id));
  });
  setTool("move");

  const brushRow = addRow("Brush / Eraser Size", createSlider(4, 300, brushSize, 1), true);
  brushSlider = brushRow.element;
  labels.brush = brushRow.valueSpan;
  labels.brush.html(`${brushSize}px`);
  brushSlider.input(() => { brushSize = brushSlider.value(); labels.brush.html(`${brushSize}px`); });

  const colGrid = createDiv().addClass("row two").parent(ui);
  const c1 = createDiv().parent(colGrid);
  const c1l = createDiv().addClass("label-value").parent(c1);
  createElement("label", "Columns").parent(c1l);
  labels.colCount = createElement("span", "5").parent(c1l);
  colCountSlider = createSlider(1, 16, 5, 1).parent(c1);
  const c2 = createDiv().parent(colGrid);
  const c2l = createDiv().addClass("label-value").parent(c2);
  createElement("label", "Width").parent(c2l);
  labels.colWidth = createElement("span", "74px").parent(c2l);
  colWidthSlider = createSlider(4, 300, 74, 1).parent(c2);
  colCountSlider.input(() => labels.colCount.html(colCountSlider.value()));
  colWidthSlider.input(() => labels.colWidth.html(`${colWidthSlider.value()}px`));

  const btnRow = createDiv().addClass("row-flex").parent(ui);
  createButton("Add columns").parent(btnRow).mousePressed(addColumns);
  createButton("Undo").parent(btnRow).mousePressed(undoMask);
  createButton("Clear").parent(btnRow).mousePressed(() => {
    pushUndo();
    maskCtx.clearRect(0, 0, W, H);
    scheduleRegen(0);
  });

  const chk = presetTag(createCheckbox(" Show mask", true).addClass("check").parent(ui), "Show mask");
  chk.changed(() => {
    select("#mask-layer").elt.classList.toggle("hide-mask", !chk.checked());
  });
}

function setTool(id) {
  tool = id;
  Object.entries(toolButtons).forEach(([k, b]) => b.elt.classList.toggle("active", k === id));
  const layer = document.getElementById("mask-layer");
  if (layer) layer.classList.toggle("draw", id !== "move");
}

// ----- Layout preview UI -----
function buildLayoutUI() {
  section("Layout preview (NL)");

  const chk = presetTag(createCheckbox(" Show layout overlay", layout.show).addClass("check").parent(ui), "Show layout overlay");
  chk.changed(() => { layout.show = chk.checked(); renderLayout(); });

  // Сетка из Figma — как Shift+G там; в экспорт не попадает
  layoutGridChk = presetTag(createCheckbox(" Show grid (Shift+G)", layout.showGrid).addClass("check").parent(ui), "Show grid");
  layoutGridChk.changed(() => { layout.showGrid = layoutGridChk.checked(); renderLayout(); });

  const opRow = addRow("Overlay Opacity", createSlider(10, 100, layout.opacity * 100, 1), true);
  labels.layoutOp = opRow.valueSpan;
  labels.layoutOp.html(`${round(layout.opacity * 100)}%`);
  opRow.element.input(() => {
    layout.opacity = opRow.element.value() / 100;
    labels.layoutOp.html(`${round(layout.opacity * 100)}%`);
    renderLayout();
  });

  const { element: logoSel } = addRow("Logo Color", createSelect());
  [["NL Red", NL_RED], ["White", "#FFFFFF"], ["Black", "#000000"]].forEach(([k, v]) => logoSel.option(k, v));
  logoSel.changed(() => { layout.logoColor = logoSel.value(); renderLayout(); });

  const fields = [["date", "Date"], ["time", "Time"], ["title1", "Title line 1"], ["title2", "Title line 2"], ["venue", "Venue"]];
  const grid = createDiv().addClass("row two").parent(ui);
  fields.forEach(([key, name]) => {
    const cell = createDiv().parent(grid);
    createElement("label", name).parent(cell);
    const inp = presetTag(createInput(layout[key]).parent(cell), `Layout ${name}`);
    inp.input(() => { layout[key] = inp.value(); renderLayout(); });
  });

  addRow("Or own overlay PNG (export from Figma)", createFileInput(f => {
    if (f.type === "image") { layout.customSrc = f.data; renderLayout(); }
  }));
  createButton("Use built-in NL template").parent(createDiv().addClass("row").parent(ui))
    .mousePressed(() => { layout.customSrc = null; renderLayout(); });
}

// =====================================================
// OBSTACLE MASK LAYER (draw columns on canvas)
// =====================================================

function initMaskLayer() {
  maskCanvas = document.getElementById("mask-layer");
  maskCanvas.width = W;
  maskCanvas.height = H;
  maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });

  maskCanvas.addEventListener("pointerdown", onMaskDown);
  maskCanvas.addEventListener("pointermove", onMaskMove);
  maskCanvas.addEventListener("pointerup", onMaskUp);
  maskCanvas.addEventListener("pointercancel", onMaskUp);

  window.addEventListener("keydown", e => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== "range" && document.activeElement.type !== "checkbox";
    if (!typing && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      toggleShowMode();
    }
    // Shift+G — показать/скрыть сетку, как в Figma
    if (!typing && e.shiftKey && !e.metaKey && !e.ctrlKey && e.code === "KeyG") {
      e.preventDefault();
      layout.showGrid = !layout.showGrid;
      if (layoutGridChk) layoutGridChk.checked(layout.showGrid);
      renderLayout();
    }
  });
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) document.body.classList.remove("show");
  });

  window.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && document.activeElement.tagName !== "INPUT") {
      e.preventDefault();
      undoMask();
    }
  });
}

function toggleShowMode() {
  const on = !document.body.classList.contains("show");
  document.body.classList.toggle("show", on);
  if (document.activeElement) document.activeElement.blur();
  // полноэкранный режим может не дать браузер — тогда просто холст на всё окно
  if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  if (!on && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

function resizeMaskLayer() {
  const old = document.createElement("canvas");
  old.width = maskCanvas.width;
  old.height = maskCanvas.height;
  old.getContext("2d").drawImage(maskCanvas, 0, 0);
  maskCanvas.width = W;
  maskCanvas.height = H;
  maskCtx.imageSmoothingEnabled = false;
  maskCtx.drawImage(old, 0, 0, W, H);
  undoStack = [];
}

function maskPoint(e) {
  const r = maskCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * W / r.width,
    y: (e.clientY - r.top) * H / r.height
  };
}

function pushUndo() {
  undoStack.push(maskCtx.getImageData(0, 0, W, H));
  if (undoStack.length > 25) undoStack.shift();
}

function undoMask() {
  if (!undoStack.length) return;
  maskCtx.putImageData(undoStack.pop(), 0, 0);
  scheduleRegen(0);
}

function strokeMask(a, b) {
  maskCtx.save();
  maskCtx.globalCompositeOperation = tool === "erase" ? "destination-out" : "source-over";
  maskCtx.strokeStyle = "#00FF2B";
  maskCtx.lineWidth = brushSize;
  maskCtx.lineCap = "round";
  maskCtx.lineJoin = "round";
  maskCtx.beginPath();
  maskCtx.moveTo(a.x, a.y);
  maskCtx.lineTo(b.x + 0.01, b.y);
  maskCtx.stroke();
  maskCtx.restore();
}

function onMaskDown(e) {
  if (isRecording) return;
  maskCanvas.setPointerCapture(e.pointerId);
  const p = maskPoint(e);

  if (tool === "move") {
    if (!img) return;
    pointer = { start: p, nx0: nx, ny0: ny };
    isPanning = true;
    maskCanvas.style.cursor = "grabbing";
    return;
  }

  pushUndo();
  pointer = { start: p, last: p, snapshot: tool === "rect" ? maskCtx.getImageData(0, 0, W, H) : null };
  if (tool !== "rect") strokeMask(p, p);
}

function onMaskMove(e) {
  if (!pointer) return;
  const p = maskPoint(e);

  if (tool === "move") {
    nx = pointer.nx0 + (p.x - pointer.start.x) / (W * 0.5);
    ny = pointer.ny0 + (p.y - pointer.start.y) / (H * 0.5);
    updateFrameLabels();
    return;
  }

  if (tool === "rect") {
    maskCtx.putImageData(pointer.snapshot, 0, 0);
    maskCtx.fillStyle = "#00FF2B";
    // Shift — колонка во всю высоту
    const y0 = e.shiftKey ? 0 : pointer.start.y;
    const y1 = e.shiftKey ? H : p.y;
    maskCtx.fillRect(min(pointer.start.x, p.x), min(y0, y1), abs(p.x - pointer.start.x), abs(y1 - y0));
    return;
  }

  strokeMask(pointer.last, p);
  pointer.last = p;
}

function onMaskUp() {
  if (!pointer) return;
  pointer = null;
  if (isPanning) {
    isPanning = false;
    maskCanvas.style.cursor = "";
    showGhost = true;
  }
  scheduleRegen(0);
}

function addColumns() {
  pushUndo();
  const n = colCountSlider.value();
  const w = colWidthSlider.value();
  const step = W / n;
  maskCtx.fillStyle = "#00FF2B";
  for (let i = 0; i < n; i++) {
    maskCtx.fillRect(round(i * step + (step - w) / 2), 0, w, H);
  }
  scheduleRegen(0);
}

// =====================================================
// LAYOUT OVERLAY (preview only, never exported)
// =====================================================

function escapeXML(s) {
  return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

// Layout grid из Figma (фрейм постера): 4 колонки и 6 рядов, поля 37, межколонник/межрядье 37, тип STRETCH —
// размер колонок и рядов пересчитывается под формат холста, как в Figma.
const NL_GRID = { cols: 4, rows: 6, margin: 37, gutter: 37 };

function layoutGridTracks(size, count) {
  const { margin, gutter } = NL_GRID;
  const track = (size - 2 * margin - (count - 1) * gutter) / count;
  return Array.from({ length: count }, (_, i) => {
    const a = margin + i * (track + gutter);
    return [a, a + track];
  });
}

// Края колонок по X (для «подложка тянется до ближайшей колонки»)
function layoutGridEdges() {
  return layoutGridTracks(W, NL_GRID.cols).flat().concat([W]).sort((a, b) => a - b);
}

function layoutGridSVG() {
  const cols = layoutGridTracks(W, NL_GRID.cols)
    .map(([a, b]) => `<rect x="${a}" y="0" width="${b - a}" height="${H}"/>`).join("");
  const rows = layoutGridTracks(H, NL_GRID.rows)
    .map(([a, b]) => `<rect x="0" y="${a}" width="${W}" height="${b - a}"/>`).join("");
  // как в Figma: полупрозрачный красный
  return `<g fill="rgba(255,0,0,0.10)">${cols}</g><g fill="rgba(0,120,255,0.08)">${rows}</g>`;
}

function renderLayout() {
  const layer = document.getElementById("layout-layer");
  if (!layer) return;
  layer.style.opacity = layout.opacity;

  if (!layout.show && !layout.showGrid) { layer.innerHTML = ""; return; }

  if (layout.customSrc && layout.show) {
    layer.innerHTML = `<img src="${layout.customSrc}" alt="">` +
      (layout.showGrid ? `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="position:absolute;inset:0">${layoutGridSVG()}</svg>` : "");
    return;
  }

  // Всё снято из Figma, фрейм «зангези 20» (432:986), 1080×1350; низ привязан к нижнему краю.
  // Типографика — стили брендбука: Arial Black, растяжение по ширине 150%, трекинг −7%,
  // ARIAL H1 = 84, ARIAL T2 = 34, ARIAL T3 = 32. Плашки — NL GRAPHIT #0F0F0F.
  const dy = H - 1350;
  const sx = W / 1080;
  const STRETCH = 1.5, TRACK = -0.07, ASC = 1.1006;  // ASC — верхний вынос Arial Black: baseline = верх текстового блока + ASC × кегль
  const font = `font-family="'Arial Black','Helvetica Neue',Arial,sans-serif" fill="#fff"`;
  const edges = layoutGridEdges();

  // px/py/ph — плашка; tx/ty — левый верхний угол текстового блока (как в Figma);
  // snap — правый край плашки тянется до ближайшего края колонки (правило брендбука), иначе обтягивает текст
  const plate = (px, py, ph, tx, ty, size, text, snap) =>
    `<g class="plate" data-tx="${tx}" data-px="${px}" data-snap="${snap ? 1 : 0}">` +
    `<rect x="${px}" y="${py + dy}" height="${ph}" width="10" fill="#0F0F0F"/>` +
    `<text transform="translate(${tx} ${(ty + dy + ASC * size).toFixed(2)}) scale(${STRETCH} 1)" ` +
    `font-size="${size}" letter-spacing="${(TRACK * size).toFixed(2)}" ${font}>${escapeXML(text)}</text></g>`;

  layer.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      ${layout.show ? `
      <g transform="translate(0,37) scale(${sx},1)" fill="${layout.logoColor}">
        ${NL_LOGO_PATHS.map(d => `<path d="${d}"/>`).join("")}
      </g>
      ${layout.date ? plate(296, 1051, 38, 301, 1047, 32, layout.date, true) : ""}
      ${layout.time ? plate(494, 1086.3, 38, 512, 1082, 32, layout.time, true) : ""}
      ${layout.title1 ? plate(0, 1088, 74, -2, 1063, 84, layout.title1, false) : ""}
      ${layout.title2 ? plate(296, 1161, 74, 302, 1139, 84, layout.title2, false) : ""}
      ${layout.venue ? plate(0, 1242.2, 38, 3.2, 1236, 34, layout.venue, true) : ""}
      ${plate(0, 1312, 38, 3, 1306, 34, "NAMELESS 4X4", true)}` : ""}
      ${layout.showGrid ? layoutGridSVG() : ""}
    </svg>`;

  // Ширина плашек — по реальной ширине текста (× растяжение), маленькие — до края колонки
  layer.querySelectorAll("g.plate").forEach(g => {
    const t = g.querySelector("text");
    const r = g.querySelector("rect");
    try {
      const px = Number(g.dataset.px);
      const textEnd = Number(g.dataset.tx) + t.getComputedTextLength() * STRETCH;
      const right = g.dataset.snap === "1"
        ? (edges.find(e => e >= textEnd + 4) ?? W)
        : textEnd + 12;  // заголовки: обтягивают текст с небольшим запасом, как на постерах в Figma
      r.setAttribute("width", Math.max(10, right - px));
    } catch (e) {}
  });
}

function buildUI() {
  ui.html(`<h1>NAMELESS 4X4 · Dot Waves${typeof DW_FULL_LABEL === "string" ? ` <small class="dw-ver">${DW_FULL_LABEL}</small>` : ""}</h1>`);
  if (dwHas("presets")) buildPresetUI();   // что в какой сборке — js/edition.js
  section("Image");

  // Canvas Format
  const { element: resEl } = addRow("Canvas Format", createSelect());
  resSelect = resEl;
  Object.keys(FORMATS).forEach(k => resSelect.option(k));
  resSelect.changed(() => {
    [W, H] = FORMATS[resSelect.value()];
    resizeCanvas(W, H);
    updateGeometry();
    resizeMaskLayer();
    renderLayout();
    if (img) generateParticles();
    else drawPlaceholder();
  });

  // File Upload
  addRow("Upload Image (B/W + obstacles #00FF2B)", createFileInput(f => {
    if (f.type === "image") {
      loadImage(f.data, loaded => {
        img = loaded;
        imgSrc = f.data;
        simFrame = 0;
        isPlaying = true;
        playBtn.html("Pause");
        generateParticles();
      });
    }
  }));

  // Mapping Mode
  const { element: modeEl } = addRow("Mapping Mode", createSelect());
  modeSelect = modeEl;
  ["FIT", "CROP"].forEach(m => modeSelect.option(m));
  modeSelect.selected("CROP");
  modeSelect.changed(() => { if (img) generateParticles(); });

  // Offset / Zoom (можно и мышью: инструмент «Move» + перетаскивание по холсту)
  const onFrameInput = () => {
    nx = offXSlider.value() / 100;
    ny = offYSlider.value() / 100;
    zoom = zoomSlider.value() / 100;
    updateFrameLabels();
    if (img) { showGhost = true; scheduleRegen(350); }
  };
  const offXRow = addRow("Offset X", createSlider(-100, 100, 0, 1), true);
  offXSlider = offXRow.element; labels.offX = offXRow.valueSpan;
  const offYRow = addRow("Offset Y", createSlider(-100, 100, 0, 1), true);
  offYSlider = offYRow.element; labels.offY = offYRow.valueSpan;
  const zoomRow = addRow("Zoom", createSlider(25, 400, 100, 1), true);
  zoomSlider = zoomRow.element; labels.zoom = zoomRow.valueSpan;
  [offXSlider, offYSlider, zoomSlider].forEach(s => s.input(onFrameInput));
  const resetFrameBtn = createButton("Reset position").parent(createDiv().addClass("row").parent(ui));
  resetFrameBtn.mousePressed(() => {
    offXSlider.value(0); offYSlider.value(0); zoomSlider.value(100);
    onFrameInput();
  });
  updateFrameLabels();

  section("Dots & Colors");

  // Particle Count
  const countRow = addRow("Particle Count", createSlider(0, 80000, desiredCount, 100), true);
  countSlider = countRow.element;
  labels.count = countRow.valueSpan;
  labels.count.html(desiredCount.toString());
  countSlider.input(() => {
    desiredCount = countSlider.value();
    labels.count.html(desiredCount.toString());
    scheduleRegen();
  });

  // Particle Size
  const sizeRow = addRow("Particle Size", createSlider(30, 400, sizeMul * 100, 1), true);
  sizeSlider = sizeRow.element;
  labels.size = sizeRow.valueSpan;
  labels.size.html(`${sizeMul.toFixed(2)}×`);
  sizeSlider.input(() => {
    sizeMul = sizeSlider.value() / 100;
    labels.size.html(`${sizeMul.toFixed(2)}×`);
    scheduleRegen();
  });

  // Particle Color + Background
  const colorGrid = createDiv().addClass("row two").parent(ui);
  const dotCol = createDiv().parent(colorGrid);
  createElement("label", "Dot Color").parent(dotCol);
  colorSelect = createSelect().parent(dotCol);
  Object.keys(COLORS).forEach(k => colorSelect.option(k));
  const bgCol = createDiv().parent(colorGrid);
  createElement("label", "Background").parent(bgCol);
  bgSelect = createSelect().parent(bgCol);
  Object.keys(BG_COLORS).forEach(k => bgSelect.option(k));

  const pickGrid = createDiv().addClass("row two").parent(ui);
  dotPicker = presetTag(createColorPicker(dotColor).parent(pickGrid), "Dot Picker");
  bgPicker = presetTag(createColorPicker(bgColor).parent(pickGrid), "Bg Picker");
  presetTag(colorSelect, "Dot Color");
  presetTag(bgSelect, "Background");

  const applyColors = () => {
    const d = COLORS[colorSelect.value()];
    if (d) { dotColor = d; dotPicker.value(d); }
    else dotColor = dotPicker.value();
    const b = BG_COLORS[bgSelect.value()];
    if (b === "transparent") { bgColor = "transparent"; bgPicker.addClass("hidden"); }
    else {
      bgPicker.removeClass("hidden");
      if (b) { bgColor = b; bgPicker.value(b); }
      else bgColor = bgPicker.value();
    }
  };
  colorSelect.changed(applyColors);
  bgSelect.changed(applyColors);
  dotPicker.input(() => { colorSelect.selected("Custom"); dotColor = dotPicker.value(); });
  bgPicker.input(() => { bgSelect.selected("Custom"); bgColor = bgPicker.value(); });

  // Particle Shape
  const { element: shapeEl } = addRow("Particle Shape", createSelect());
  shapeSelect = shapeEl;
  ["circle", "square", "triangle"].forEach(s => shapeSelect.option(s));

  // Renderer: GPU (WebGL2) или CPU
  const { element: rendEl } = addRow("Renderer", createSelect());
  rendEl.option("GPU (видеокарта)", "gpu");
  rendEl.option("CPU (процессор)", "cpu");
  rendEl.selected(gpuInit() ? "gpu" : "cpu");
  GPU.enabled = rendEl.value() === "gpu";
  rendEl.changed(() => { GPU.enabled = rendEl.value() === "gpu"; });

  buildObstacleUI();
  buildKinectUI();
  if (typeof buildPoseUI === "function") buildPoseUI();
  if (dwHas("gamepad")) buildGamepadUI();

  section("Waves & Rhythm");

  // Wave Epicenters
  const { element: epicenterEl } = addRow("Wave Epicenters", createSelect());
  epicenterSelect = epicenterEl;
  ["Central", "Sides", "All"].forEach(e => epicenterSelect.option(e));

  // Wave Mode
  const { element: waveModeEl } = addRow("Wave Mode", createSelect());
  waveModeSelect = waveModeEl;
  waveModeSelect.option("Infinite Loop", "infinite");
  waveModeSelect.option("Finite Waves", "finite");
  waveModeSelect.selected(waveMode);
  // Отключаем Wave Count в режиме infinite
  const syncWaveCountUI = () => {
    if (waveMode === "infinite") {
      waveCountSlider.attribute("disabled", "true");
      labels.waveCount.html("♾️ Infinite");
    } else {
      waveCountSlider.removeAttribute("disabled");
      labels.waveCount.html(waveCount.toString());
    }
  };
  waveModeSelect.changed(() => {
    waveMode = waveModeSelect.value();
    syncWaveCountUI();
  });

  // Wave Count
  const waveCountRow = addRow("Wave Count", createSlider(1, 40, waveCount, 1), true);
  waveCountSlider = waveCountRow.element;
  labels.waveCount = waveCountRow.valueSpan;
  labels.waveCount.html(waveCount.toString());
  waveCountSlider.input(() => {
    waveCount = waveCountSlider.value();
    labels.waveCount.html(waveCount.toString());
  });
  syncWaveCountUI();

  // Wave Power
  const wavePowerRow = addRow("Wave Power", createSlider(0, 400, wavePower * 100, 1), true);
  wavePowerSlider = wavePowerRow.element;
  labels.wavePower = wavePowerRow.valueSpan;
  labels.wavePower.html(`${wavePower.toFixed(2)}×`);
  wavePowerSlider.input(() => {
    wavePower = wavePowerSlider.value() / 100;
    labels.wavePower.html(`${wavePower.toFixed(2)}×`);
  });

  // Music BPM
  const bpmRow = addRow("Music BPM", createSlider(40, 240, targetBPM, 0.1), true);
  bpmSlider = bpmRow.element;
  labels.bpm = bpmRow.valueSpan;
  labels.bpm.html(fmtBPM(targetBPM));
  bpmSlider.input(() => {
    targetBPM = Math.round(bpmSlider.value() * 10) / 10;
    labels.bpm.html(fmtBPM(targetBPM));
  });

  // Beat Sync
  const { element: bpmSyncEl } = addRow("Beat Sync", createSelect());
  bpmSyncSelect = bpmSyncEl;
  [
    ["1 Wave / Beat (Normal)", 1],
    ["2 Waves / Beat (Double)", 2],
    ["1 Wave / 2 Beats (Half)", 0.5],
    ["1 Wave / Bar (4 Beats)", 0.25]
  ].forEach(([k, v]) => bpmSyncSelect.option(k, v));
  bpmSyncSelect.changed(() => {
    bpmMultiplier = parseFloat(bpmSyncSelect.value());
  });

  buildTempoUI();

  // Wave Spacing
  const waveSpacingRow = addRow("Wave Spacing", createSlider(10, 600, waveSpacing, 1), true);
  waveSpacingSlider = waveSpacingRow.element;
  labels.waveSpacing = waveSpacingRow.valueSpan;
  labels.waveSpacing.html(`${waveSpacing}px`);
  waveSpacingSlider.input(() => {
    waveSpacing = waveSpacingSlider.value();
    labels.waveSpacing.html(`${waveSpacing}px`);
  });

  // Линии волн: фронты рисуются кольцами поверх точек (попадают в экспорт)
  const wlChk = presetTag(createCheckbox(" Wave lines", WAVE_LINES.on).addClass("check").parent(ui), "Wave Lines");
  wlChk.changed(() => { WAVE_LINES.on = wlChk.checked(); });
  const wlMove = presetTag(createCheckbox(" Dots move with waves", WAVE_LINES.moveDots).addClass("check").parent(ui), "Wave Lines Move Dots");
  wlMove.changed(() => { WAVE_LINES.moveDots = wlMove.checked(); });
  const wlColorRow = addRow("Wave Line Color", createColorPicker(WAVE_LINES.color));
  wlColorRow.element.input(() => { WAVE_LINES.color = wlColorRow.element.value(); });
  const wlWidth = addRow("Wave Line Width", createSlider(1, 16, WAVE_LINES.width, 0.5), true);
  wlWidth.valueSpan.html(`${WAVE_LINES.width}px`);
  wlWidth.element.input(() => { WAVE_LINES.width = +wlWidth.element.value(); wlWidth.valueSpan.html(`${WAVE_LINES.width}px`); });
  const wlAlpha = addRow("Wave Line Opacity", createSlider(5, 100, WAVE_LINES.opacity * 100, 1), true);
  wlAlpha.valueSpan.html(`${Math.round(WAVE_LINES.opacity * 100)}%`);
  wlAlpha.element.input(() => { WAVE_LINES.opacity = wlAlpha.element.value() / 100; wlAlpha.valueSpan.html(`${wlAlpha.element.value()}%`); });

  // Video Duration
  const { element: durationEl } = addRow("Video Duration", createSelect());
  durationSelect = durationEl;
  [
    ["15 Seconds", 15],
    ["30 Seconds", 30],
    ["60 Seconds", 60]
  ].forEach(([k, v]) => durationSelect.option(k, v));
  durationSelect.changed(() => {
    renderDurationSec = int(durationSelect.value());
    frameSlider.attribute("max", totalFrames());
    loopInfoUI();
    simFrame = 0;
    frameSlider.value(0);
  });

  // Seamless loop (Instagram): ролик подрезается до целого числа тактов/долей
  const loopGrid = createDiv().addClass("row two").parent(ui);
  const loopChk = presetTag(createCheckbox(" Seamless loop", LOOP.on).addClass("check").parent(loopGrid), "Seamless Loop");
  const loopSnap = presetTag(createSelect().parent(loopGrid), "Loop Snap");
  loopSnap.option("Whole bars", "bar");
  loopSnap.option("Whole beats", "beat");
  const loopChanged = () => {
    LOOP.on = loopChk.checked();
    LOOP.snap = loopSnap.value();
    frameSlider.attribute("max", totalFrames());
    simFrame = simFrame % totalFrames();
    loopInfoUI();
  };
  loopChk.changed(loopChanged);
  loopSnap.changed(loopChanged);
  LOOP.infoEl = createDiv("").parent(ui).style("font-size", "11px").style("opacity", ".8").style("margin", "-4px 0 8px").elt;
  loopInfoUI();

  // Timeline
  const frameRow = addRow("Timeline", createSlider(0, totalFrames(), 0, 1), true);
  frameSlider = frameRow.element;
  labels.frame = frameRow.valueSpan;
  labels.frame.html(`Frame: 0/${totalFrames()}`);
  frameSlider.input(() => {
    if (!isRecording) {
      isPlaying = false;
      playBtn.html("Play");
      simFrame = frameSlider.value();
    }
  });

  if (typeof buildPlayerUI === "function") buildPlayerUI();
  buildAudioUI();
  if (typeof buildMidiOutUI === "function") buildMidiOutUI();
  if (typeof buildRemoteUI === "function" && dwHas("guests")) buildRemoteUI();
  if (dwHas("layout")) buildLayoutUI();

  section("Playback & Export");

  // Playback Controls
  const controlsRow = createDiv().addClass("row-flex").parent(ui);
  
  playBtn = createButton(isPlaying ? "Pause" : "Play").addClass("btn-play").parent(controlsRow);
  playBtn.mousePressed(() => {
    if (!isRecording) {
      isPlaying = !isPlaying;
      playBtn.html(isPlaying ? "Pause" : "Play");
    }
  });

  regenBtn = createButton("Regenerate").parent(controlsRow);
  regenBtn.mousePressed(() => {
    if (img && !isRecording) generateParticles();
  });

  // Export Controls
  const exportRow1 = createDiv().addClass("row-flex").parent(ui);

  saveBtn = createButton("Save PNG").parent(exportRow1);
  saveBtn.mousePressed(() => {
    if (!isRecording) {
      saveCanvas(`waves_BPM${targetBPM}_f${floor(simFrame)}`, "png");
    }
  });

  recordBtn = createButton("Render WebM (60fps)").addClass("btn-record").parent(exportRow1);
  recordBtn.mousePressed(startVideoRecording);

  mp4Btn = createButton("Render MP4 (60fps)").addClass("btn-record").parent(createDiv().addClass("row").parent(ui));
  mp4Btn.mousePressed(startMp4Export);

  // PNG Export Method
  const { element: exportMethodEl } = addRow("PNG Export Method", createSelect());
  exportMethodSelect = exportMethodEl;
  exportMethodSelect.option("Save to Folder (Modern)", "folder");
  exportMethodSelect.option("Save as ZIP Archive", "zip");
  exportMethodSelect.selected("folder");

  // PNG Sequence Export
  const exportRow2 = createDiv().addClass("row").parent(ui);
  sequenceBtn = createButton(`Export PNG Sequence (${EXPORT_FPS}fps)`).addClass("btn-seq").parent(exportRow2);
  sequenceBtn.mousePressed(startPNGSequenceExport);

  // Проектор: только холст на весь экран (F — вкл/выкл, Esc — выход)
  createButton("Projector mode (F)").addClass("btn-play").parent(createDiv().addClass("row").parent(ui))
    .mousePressed(toggleShowMode);

  // Hint
  createDiv(`
    <div class="hint">
      <b>💡 BPM Синхронизация:</b><br/>
      Волны автоматически синхронизируются с музыкой. Изменение Wave Spacing подстраивает скорость для сохранения ритма.<br/><br/>
      <b>🌊 Wave Mode:</b><br/>
      • <b>Finite</b> — заданное количество волн<br/>
      • <b>Infinite</b> — бесконечный цикл волн на весь экран<br/><br/>
      <b>📁 Экспорт PNG:</b><br/>
      • <b>Folder</b> — сохранение напрямую в папку (Chrome 86+)<br/>
      • <b>ZIP</b> — архив с кадрами (все браузеры)<br/><br/>
      <b>🎬 MP4:</b> H.264, 60fps, покадровый рендер — сразу годится для Instagram/Telegram. Нужен Chrome/Edge или Safari 16.4+.<br/><br/>
      <b>🖼 Прозрачный фон:</b> выбери Background → Transparent и экспортируй PNG (кадр или секвенцию). WebM и MP4 прозрачность не сохраняют.<br/><br/>
      <b>🟩 Колонки:</b> Brush / Rect рисуют препятствия прямо на холсте, Erase стирает, ⌘/Ctrl+Z — отмена. Зелёный #00FF2B в картинке тоже работает.<br/><br/>
      <b>🔤 Макет NL</b> — только превью поверх холста, в экспорт не попадает.<br/><br/>
      <b>🥁 Темп:</b> волны идут по реальным часам — 1 волна = 1 доля при любом fps. Сверяй по точкам-долям и Metronome click.
      <b>Tap (T)</b>: стучи в такт, первый тап = «раз».
      <b>MIDI Clock из Ableton:</b> Audio MIDI Setup → окно MIDI → IAC Driver → «Device is online»;
      в Live: Settings → Link/Tempo/MIDI → Output «IAC Driver» → включи <b>Sync</b>. Тогда темп и «раз» берутся из трека.<br/><br/>
      <b>⌨️ Числа:</b> у каждого ползунка можно вписать значение и нажать Enter.
    </div>
  `).parent(ui);

  enhanceSliderInputs();
}

// Поле для ввода числа рядом с каждым ползунком, у которого есть подпись-значение.
// Поле показывает то же, что подпись (с единицами), и понимает её масштаб:
// «1.00×» у Particle Size = 100 на ползунке, «0.80 m» у Near = 800 мм и т.п.
function enhanceSliderInputs() {
  document.querySelectorAll("#ui .label-value").forEach(lv => {
    const span = lv.querySelector("span:last-child");
    const range = lv.parentElement.querySelector('input[type="range"]');
    const name = (lv.querySelector("label") || {}).textContent || "";
    if (!span || !range || name === "Timeline" || lv.querySelector(".num-in")) return;

    const box = document.createElement("input");
    box.type = "text";
    box.className = "num-in";
    box.inputMode = "decimal";
    box.title = "Впиши число и нажми Enter";
    span.style.display = "none";
    lv.appendChild(box);

    let factor = null;  // во сколько раз значение ползунка больше показанного числа
    const shown = () => parseFloat(span.textContent.replace(",", "."));
    const sync = () => {
      box.disabled = range.disabled;
      const d = shown(), raw = parseFloat(range.value);
      if (isFinite(d) && d !== 0 && raw !== 0) {
        let f = raw / d;
        const lg = Math.log10(Math.abs(f)), r = Math.round(lg);
        if (Math.abs(lg - r) < 0.02) f = Math.pow(10, r);  // масштабы бывают 1, 100, 1000
        factor = f;
      }
      if (document.activeElement !== box) box.value = span.textContent;
    };
    const commit = () => {
      const v = parseFloat(box.value.replace(",", "."));
      if (isFinite(v)) {
        range.value = String(v * (factor || 1));
        range.dispatchEvent(new Event("input", { bubbles: true }));
      }
      sync();
    };

    new MutationObserver(sync).observe(span, { childList: true, characterData: true, subtree: true });
    new MutationObserver(sync).observe(range, { attributes: true, attributeFilter: ["disabled"] });
    box.addEventListener("focus", () => { box.value = isFinite(shown()) ? String(shown()) : ""; box.select(); });
    box.addEventListener("keydown", e => {
      e.stopPropagation();  // T / F / ⌘Z не срабатывают, пока печатаешь
      if (e.key === "Enter") { commit(); box.blur(); }
      if (e.key === "Escape") { box.blur(); sync(); }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const step = (parseFloat(range.step) || 1) * (e.shiftKey ? 10 : 1);
        range.value = String(parseFloat(range.value) + (e.key === "ArrowUp" ? step : -step));
        range.dispatchEvent(new Event("input", { bubbles: true }));
        box.value = String(shown());
      }
    });
    box.addEventListener("blur", () => { if (box.value !== span.textContent) commit(); });
    sync();
  });
}

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function drawPlaceholder() {
  noStroke();
  fill(255, 30);
  rect(40, 40, W - 80, H - 80, 24);

  fill(255, 180);
  textAlign(CENTER, CENTER);
  textSize(22);
  text("📸 Upload an Image", W / 2, H / 2 - 10);

  textSize(14);
  fill(255, 120);
  text(`Canvas: ${W}×${H}`, W / 2, H / 2 + 18);
}

// Быстрая копия p5 noise(): тот же алгоритм (4 октавы, затухание 0.5),
// но без обёрток и с полиномиальной интерполяцией вместо косинуса — в ~3–4 раза быстрее
const FN_PERLIN = new Float32Array(4096).map(() => Math.random());
function fastNoise(x, y, z) {
  if (x < 0) x = -x;
  if (y < 0) y = -y;
  if (z < 0) z = -z;
  let xi = x | 0, yi = y | 0, zi = z | 0;
  let xf = x - xi, yf = y - yi, zf = z - zi;
  let r = 0, ampl = 0.5;
  const P = FN_PERLIN;
  for (let o = 0; o < 4; o++) {
    let of = xi + (yi << 4) + (zi << 8);
    const rxf = xf * xf * (3 - 2 * xf);
    const ryf = yf * yf * (3 - 2 * yf);
    const rzf = zf * zf * (3 - 2 * zf);
    let n1 = P[of & 4095]; n1 += rxf * (P[(of + 1) & 4095] - n1);
    let n2 = P[(of + 16) & 4095]; n2 += rxf * (P[(of + 17) & 4095] - n2);
    n1 += ryf * (n2 - n1);
    of += 256;
    n2 = P[of & 4095]; n2 += rxf * (P[(of + 1) & 4095] - n2);
    let n3 = P[(of + 16) & 4095]; n3 += rxf * (P[(of + 17) & 4095] - n3);
    n2 += ryf * (n3 - n2);
    n1 += rzf * (n2 - n1);
    r += n1 * ampl;
    ampl *= 0.5;
    xi <<= 1; xf *= 2; yi <<= 1; yf *= 2; zi <<= 1; zf *= 2;
    if (xf >= 1) { xi++; xf--; }
    if (yf >= 1) { yi++; yf--; }
    if (zf >= 1) { zi++; zf--; }
  }
  return r;
}

function smoothstep(a, b, x) {
  const t = constrain((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

let debugEl = null, debugText = "";
function updateDebug() {
  // плашка параметров: только когда она видна, 4 раза в секунду и только если текст изменился
  if (frameCount % 15 !== 0) return;
  if (!debugEl) debugEl = select("#debug");
  if (!debugEl || debugEl.elt.style.display === "none" || debugEl.elt.offsetParent === null && getComputedStyle(debugEl.elt).position !== "fixed") return;

  const lines = [
    `canvas: ${W}×${H} | mode: ${modeSelect ? modeSelect.value() : "?"} | render: ${GPU.enabled && GPU.ok ? "GPU" : "CPU"}`,
    `particles: ${particles.length} | obstacles: ${obsCount}`,
    img ? `source: ${img.width}×${img.height}` : "source: none",
    `waves: ${waveMode === "infinite" ? "♾️" : `count=${waveCount}`} spacing=${waveSpacing}px power=${wavePower.toFixed(2)}×${AUD.on ? ` → ${wavePowerNow.toFixed(2)}× (mic)` : ""}`,
    `bpm: ${targetBPM} | sync: ${bpmMultiplier}× | duration: ${renderDurationSec}s`,
    KINECT.enabled
      ? `kinect: ${KINECT.connected ? `${KINECT.fps}fps` : "offline"} | people cells: ${KINECT.personCells} | ${KINECT.ms.toFixed(1)}ms`
      : "kinect: off",
    isRecording
      ? `🔴 EXPORT: ${exportMode} [${simFrame}/${totalFrames()}]`
      : isPlaying
      ? `▶ FPS: ${round(frameRate())}`
      : `⏸ PAUSED`
  ];

  const t = lines.join("\n");
  if (t !== debugText) { debugText = t; debugEl.html(t); }
}