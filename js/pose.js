// =====================================================
// POSE — упрощённый скелет: 7 точек (голова, 2 локтя, 2 кисти, 2 колена)
// Нейросеть MediaPipe Pose (lite) по цветной картинке: камера Kinect (мост шлёт цвет по запросу)
// или веб-камера. Резкое движение точки → направленная волна из неё (по ходу движения).
// Опционально: обычные волны идут от человека («Waves follow body»), скелет рисуется линиями.
// Всё вживую — в покадровый экспорт не попадает.
// =====================================================

const POSE_MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task";

// 7 точек, от которых идут волны: [имя, индекс MediaPipe, множитель порога]
const POSE_JOINTS = [
  ["head", 0, 0.6],          // голова двигается медленнее — порог ниже
  ["elbowL", 13, 0.9], ["elbowR", 14, 0.9],
  ["handL", 15, 1], ["handR", 16, 1],
  ["kneeL", 25, 0.8], ["kneeR", 26, 0.8]
];
// опора для линий скелета (сами волн не пускают)
const POSE_ANCHORS = { shL: 11, shR: 12, hipL: 23, hipR: 24 };

const POSE = {
  on: false, draw: true, follow: false, sens: 50,
  state: "idle",          // idle | loading | ready | error
  model: null, cv: null, ctx: null, img: null,
  lastRun: 0, lastTs: 0, runs: 0, fps: 0, fpsT: 0,
  people: [],             // [{ joints: {name: {x,y,vx,vy,ok,last}}, center: {x,y}, seen }]
  statusEl: null, gotFrame: 0
};

// ---------- включение / выключение ----------
async function poseEnable(on) {
  POSE.on = on;
  poseRequestRGB();
  if (on) await poseLoad();
  if (!on) POSE.people = [];
  poseStatus();
}

// попросить у моста цвет (только когда скелет включён и источник — Kinect)
function poseRequestRGB() {
  const want = POSE.on && KINECT.source === "kinect";
  if (KINECT.ws && KINECT.ws.readyState === 1) KINECT.ws.send(want ? "rgb:1" : "rgb:0");
}

async function poseLoad() {
  if (POSE.state === "ready" || POSE.state === "loading") return;
  POSE.state = "loading"; poseStatus();
  try {
    const vision = await import(MP_BUNDLE);
    const files = await vision.FilesetResolver.forVisionTasks(MP_WASM);
    const make = delegate => vision.PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: POSE_MODEL, delegate },
      runningMode: "VIDEO", numPoses: 2,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5
    });
    try { POSE.model = await make("GPU"); } catch (e) { POSE.model = await make("CPU"); }
    POSE.cv = document.createElement("canvas");
    POSE.cv.width = 320; POSE.cv.height = 240;
    POSE.ctx = POSE.cv.getContext("2d", { willReadFrequently: true });
    POSE.img = POSE.ctx.createImageData(320, 240);
    // прогрев: первый прогон компилирует шейдеры
    POSE.lastTs = Math.max(performance.now(), POSE.lastTs + 1);
    POSE.model.detectForVideo(POSE.cv, POSE.lastTs);
    POSE.state = "ready";
  } catch (e) {
    console.warn("Pose:", e);
    POSE.state = "error";
  }
  poseStatus();
}

// ---------- входные кадры ----------
// Kinect: три плоскости R, G, B по 320×240
function poseOnKinectRGB(planar) {
  POSE.gotFrame = performance.now();
  if (!POSE.on || POSE.state !== "ready" || KINECT.source !== "kinect") return;
  if (!poseDue()) return;
  const n = 320 * 240, px = POSE.img.data;
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    px[o] = planar[i]; px[o + 1] = planar[n + i]; px[o + 2] = planar[2 * n + i]; px[o + 3] = 255;
  }
  POSE.ctx.putImageData(POSE.img, 0, 0);
  poseRun(POSE.cv, 320, 240);
}

// веб-камера: кадр уже нарисован в канвасе webcam.js
function poseOnCanvas(cv) {
  POSE.gotFrame = performance.now();
  if (!POSE.on || POSE.state !== "ready" || KINECT.source === "kinect") return;
  if (!poseDue()) return;
  poseRun(cv, cv.width, cv.height);
}

function poseDue() {
  const now = performance.now();
  if (now - POSE.lastRun < 1000 / 20) return false;   // скелету хватает 20 раз в секунду
  POSE.lastRun = now;
  return true;
}

// ---------- распознавание и движение ----------
function poseRun(source, sw, sh) {
  const now = performance.now();
  POSE.lastTs = Math.max(now, POSE.lastTs + 1);
  let res;
  try { res = POSE.model.detectForVideo(source, POSE.lastTs); } catch (e) { return; }
  POSE.runs++;
  if (now - POSE.fpsT > 1000) { POSE.fps = POSE.runs; POSE.runs = 0; POSE.fpsT = now; poseStatus(); }

  const m = kinectMapping();
  // картинка → холст: тот же маппинг и зеркало, что у силуэта
  const toCanvas = (lx, ly) => {
    let u = lx * KINECT.KW;
    if (KINECT.mirror) u = KINECT.KW - u;
    return { x: m.ox + u * m.s, y: m.oy + ly * KINECT.KH * m.s };
  };

  const found = (res && res.landmarks) || [];
  const next = [];
  for (const lm of found) {
    const ok = i => lm[i] && (lm[i].visibility == null || lm[i].visibility > 0.5);
    const P = i => toCanvas(lm[i].x, lm[i].y);
    const pts = {};
    POSE_JOINTS.forEach(([name, idx]) => { if (ok(idx)) pts[name] = P(idx); });
    // голова = центр носа и ушей, а не нос: нос уезжает от центра при поворотах и наклонах
    const headPts = [0, 7, 8].filter(ok).map(P);
    if (headPts.length) pts.head = { x: headPts.reduce((s, p) => s + p.x, 0) / headPts.length, y: headPts.reduce((s, p) => s + p.y, 0) / headPts.length };
    const anchors = {};
    Object.entries(POSE_ANCHORS).forEach(([k, idx]) => { if (ok(idx)) anchors[k] = P(idx); });
    const cpts = Object.values(anchors);
    if (!cpts.length) continue;
    const center = { x: cpts.reduce((s, p) => s + p.x, 0) / cpts.length, y: cpts.reduce((s, p) => s + p.y, 0) / cpts.length };
    // сопоставляем с человеком из прошлого кадра — по ближайшему центру
    let prev = null, best = 1e9;
    for (const q of POSE.people) {
      if (next.includes(q)) continue;
      const d = Math.hypot(q.center.x - center.x, q.center.y - center.y);
      if (d < best && d < 400) { best = d; prev = q; }
    }
    const person = prev || { joints: {}, center, anchors: {} };
    person.center = prev ? { x: prev.center.x * 0.5 + center.x * 0.5, y: prev.center.y * 0.5 + center.y * 0.5 } : center;
    person.anchors = anchors;
    person.seen = now;
    for (const [name] of POSE_JOINTS) {
      const p = pts[name], j = person.joints[name];
      if (!p) { if (j) j.ok = false; continue; }
      if (!j || !j.ok || now - j.t > 300) { person.joints[name] = { x: p.x, y: p.y, vx: 0, vy: 0, ok: true, t: now, fired: j ? j.fired : 0 }; continue; }
      const dt = Math.max(0.016, (now - j.t) / 1000);
      const nx = j.x * 0.35 + p.x * 0.65, ny = j.y * 0.35 + p.y * 0.65;   // сглаживаем дрожь
      j.vx = j.vx * 0.4 + ((nx - j.x) / dt) * 0.6;
      j.vy = j.vy * 0.4 + ((ny - j.y) / dt) * 0.6;
      j.x = nx; j.y = ny; j.t = now; j.ok = true;
    }
    next.push(person);
  }
  POSE.people = next;
  poseGestures(now);
}

// резкое движение точки → направленная волна из неё
function poseGestures(now) {
  if (isRecording) return;
  // чувствительность 0…100 → порог скорости (px холста в секунду)
  const base = 2600 - (POSE.sens / 100) * 1900;
  for (const person of POSE.people) {
    for (let ji = 0; ji < POSE_JOINTS.length; ji++) {
      const [name, , k] = POSE_JOINTS[ji];
      const j = person.joints[name];
      if (!j || !j.ok) continue;
      const speed = Math.hypot(j.vx, j.vy), T = base * k;
      if (speed > T && now - (j.fired || 0) > 320) {
        j.fired = now;
        const strength = Math.min(2.2, speed / T) * 0.8;
        firePulse(j.x, j.y, strength, j.vx / speed, j.vy / speed, 0.65);
        if (typeof midiOutGesture === "function") midiOutGesture(ji, strength);   // нота в Ableton (midi-out.js)
      }
    }
  }
}

// для gamepad.js: куда тянуть источник волн, если «волны идут от человека»
function poseFollowTarget() {
  if (!POSE.on || !POSE.follow) return null;
  const p = POSE.people[0];
  if (!p || performance.now() - p.seen > 600) return null;
  return { x: p.center.x, y: p.center.y };
}

// ---------- рисование скелета (поверх точек, только вживую) ----------
function drawPose() {
  if (!POSE.on || !POSE.draw || isRecording || !POSE.people.length) return;
  const now = performance.now();
  const ctx = drawingContext;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.strokeStyle = WAVE_LINES.color;
  ctx.fillStyle = WAVE_LINES.color;
  ctx.lineWidth = Math.max(2, WAVE_LINES.width);
  ctx.lineCap = "round";
  for (const p of POSE.people) {
    if (now - p.seen > 600) continue;
    const J = p.joints, A = p.anchors;
    const pt = n => (J[n] && J[n].ok ? J[n] : null);
    const mid = (a, b) => (a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a || b);
    const neck = mid(A.shL, A.shR), pelvis = mid(A.hipL, A.hipR);
    const line = (...ps) => {
      const q = ps.filter(Boolean);
      if (q.length < 2) return;
      ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y);
      for (let i = 1; i < q.length; i++) ctx.lineTo(q[i].x, q[i].y);
      ctx.stroke();
    };
    ctx.globalAlpha = 0.85;
    line(pt("head"), neck, pelvis);
    line(neck, pt("elbowL"), pt("handL"));
    line(neck, pt("elbowR"), pt("handR"));
    line(pelvis, pt("kneeL"));
    line(pelvis, pt("kneeR"));
    // 7 точек; кисти крупнее
    for (const [name] of POSE_JOINTS) {
      const j = pt(name);
      if (!j) continue;
      const r = name.startsWith("hand") ? 14 : name === "head" ? 18 : 9;
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(j.x, j.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// ---------- статус и панель ----------
function poseStatus() {
  if (!POSE.statusEl) return;
  const now = performance.now();
  let s;
  if (!POSE.on) s = "выкл";
  else if (POSE.state === "loading") s = "загружаю модель скелета (один раз, ~6 МБ)…";
  else if (POSE.state === "error") s = "модель не загрузилась (нет интернета?)";
  else if (!KINECT.enabled) s = "включи Live input выше — скелет берёт картинку оттуда";
  else if (now - POSE.gotFrame > 1500) s = KINECT.source === "kinect" ? "жду цветной кадр от Kinect…" : "жду кадр с камеры…";
  else s = POSE.people.length ? `● ${POSE.people.length === 1 ? "1 человек" : POSE.people.length + " человека"} · ${POSE.fps} к/с` : `в кадре никого · ${POSE.fps} к/с`;
  if (POSE.statusEl.textContent !== s) POSE.statusEl.textContent = s;
}

function buildPoseUI() {
  section("Skeleton (pose)");
  const on = presetTag(createCheckbox(" Skeleton on", POSE.on).addClass("check").parent(ui), "Pose On");
  on.changed(() => poseEnable(on.checked()));
  POSE.statusEl = createDiv("выкл").parent(ui).style("font-size", "11px").style("opacity", ".8").style("margin", "-4px 0 8px").elt;

  const draw = presetTag(createCheckbox(" Draw skeleton", POSE.draw).addClass("check").parent(ui), "Pose Draw");
  draw.changed(() => { POSE.draw = draw.checked(); });
  const follow = presetTag(createCheckbox(" Waves follow body", POSE.follow).addClass("check").parent(ui), "Pose Follow");
  follow.changed(() => { POSE.follow = follow.checked(); });

  const r = addRow("Gesture sensitivity", createSlider(0, 100, POSE.sens, 1), true);
  r.valueSpan.html(`${POSE.sens}%`);
  r.element.input(() => { POSE.sens = +r.element.value(); r.valueSpan.html(`${POSE.sens}%`); });

  createDiv(`<div class="hint"><b>🦴 Скелет:</b> 7 точек — голова, локти, кисти, колени. Резкое движение
    любой из них пускает волну из этой точки в сторону движения. Чувствительность выше — волну даёт
    движение помедленнее. <b>Waves follow body</b> — обычные волны идут от человека и ходят за ним.
    Нужен свет на человека (скелет ищется по обычной картинке; силуэт из глубины работает и в темноте).</div>`).parent(ui);

  setInterval(poseStatus, 500);
}
