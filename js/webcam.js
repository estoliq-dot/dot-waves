// =====================================================
// WEBCAM — источник «людей» вместо Kinect, если его нет
//   webcam-ai   : MediaPipe Image Segmenter (selfie_segmenter) — находит людей нейросетью,
//                 устойчив к смене света. Модель грузится из интернета один раз, видео не уходит никуда.
//   webcam-diff : вычитание фона — сними пустую сцену, всё отличающееся = человек. Без интернета.
// Выход тот же, что у Kinect: KINECT.camMask (1 = человек) → kinectBuildMask() → тени → волны.
// =====================================================

const MP_VER = "0.10.14";
const MP_BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`;
const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`;
const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

const CAM = {
  stream: null, video: null, cv: null, ctx: null,
  running: false, err: null,
  seg: null, segState: "idle",          // idle | loading | ready | error
  sens: 50,                             // чувствительность 5…95
  aiFps: 15, lastRun: 0,                // как часто гонять нейросеть
  bg: null, calib: null,                // фон для режима diff (Float32 RGB)
  lastTs: 0, timer: 0,
  facing: null                          // null = камера по умолчанию; mobile.html ставит "user"/"environment"
};

function camIsSource() { return KINECT.source === "webcam-ai" || KINECT.source === "webcam-diff"; }

async function webcamStart() {
  if (CAM.running) return;
  CAM.err = null;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    CAM.err = "браузер не даёт доступ к камере"; kinectStatus(); return;
  }
  try {
    CAM.stream = await navigator.mediaDevices.getUserMedia({
      // facingMode — только на телефоне (mobile.html): "user" = фронтальная, "environment" = задняя
      video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 },
        ...(CAM.facing ? { facingMode: { ideal: CAM.facing } } : {}) }, audio: false
    });
  } catch (e) {
    CAM.err = e.name === "NotAllowedError" ? "нет доступа к камере — разреши в браузере" : "камера не найдена";
    kinectStatus(); return;
  }
  // пока ждали разрешение, могли выключить
  if (!KINECT.enabled || !camIsSource()) { CAM.stream.getTracks().forEach(t => t.stop()); CAM.stream = null; return; }

  const v = CAM.video = document.createElement("video");
  v.muted = true; v.playsInline = true; v.srcObject = CAM.stream;
  await v.play();
  // ждём настоящий размер кадра (до первого кадра бывает 0×0 или 2×2)
  for (let i = 0; i < 40 && v.videoWidth < 16; i++) await new Promise(r => setTimeout(r, 50));
  if (v.videoWidth < 16) { CAM.err = "камера не отдаёт кадры"; webcamStop(); kinectStatus(); return; }
  const ar = v.videoWidth / v.videoHeight;
  KINECT.KW = 320;
  KINECT.KH = Math.max(120, Math.round(320 / ar));
  CAM.cv = document.createElement("canvas");
  CAM.cv.width = KINECT.KW; CAM.cv.height = KINECT.KH;
  CAM.ctx = CAM.cv.getContext("2d", { willReadFrequently: true });
  KINECT.camMask = new Uint8Array(KINECT.KW * KINECT.KH);
  KINECT.camGray = new Uint8Array(KINECT.KW * KINECT.KH);
  KINECT.depth = null;
  CAM.bg = null;

  CAM.running = true;
  KINECT.connected = true;
  if (KINECT.source === "webcam-ai") webcamLoadAI();
  kinectStatus();
  webcamLoop();
}

function webcamStop() {
  CAM.running = false;
  clearTimeout(CAM.timer);
  if (CAM.stream) CAM.stream.getTracks().forEach(t => t.stop());
  CAM.stream = null; CAM.video = null; CAM.calib = null;
  KINECT.camMask = null; KINECT.camGray = null;
  if (camIsSource()) KINECT.connected = false;
}

function webcamLoop() {
  if (!CAM.running) return;
  const v = CAM.video;
  const next = () => {
    if (!CAM.running) return;
    try { webcamFrame(); } catch (e) { console.warn("webcam frame:", e); }
    webcamLoop();
  };
  // по новому кадру камеры, если браузер умеет; иначе ~30 раз в секунду
  if (v && v.requestVideoFrameCallback) v.requestVideoFrameCallback(next);
  else CAM.timer = setTimeout(next, 33);
}

function webcamFrame() {
  // нейросеть занимает основной поток ~15–20 мс за прогон: 15 раз в секунду хватает для маски
  // (она ещё и сглаживается во времени), а визуалу остаётся время на 60 fps
  const now = performance.now();
  if (KINECT.source === "webcam-ai" && now - (CAM.lastRun || 0) < 1000 / CAM.aiFps) return;
  CAM.lastRun = now;

  const KW = KINECT.KW, KH = KINECT.KH, n = KW * KH;
  CAM.ctx.drawImage(CAM.video, 0, 0, KW, KH);
  const px = CAM.ctx.getImageData(0, 0, KW, KH).data;
  const gray = KINECT.camGray, mask = KINECT.camMask;
  for (let i = 0, o = 0; i < n; i++, o += 4) gray[i] = (px[o] * 77 + px[o + 1] * 150 + px[o + 2] * 29) >> 8;

  if (KINECT.source === "webcam-ai") {
    if (CAM.seg && CAM.segState === "ready") {
      const ts = Math.max(performance.now(), CAM.lastTs + 1);
      CAM.lastTs = ts;
      const thr = 1 - CAM.sens / 100;   // чувствительнее = ниже порог уверенности
      CAM.seg.segmentForVideo(CAM.cv, ts, res => {
        const conf = res.confidenceMasks && res.confidenceMasks[0];
        if (!conf || conf.width !== KW || conf.height !== KH) return;  // маска должна совпадать с кадром пиксель в пиксель
        const f = conf.getAsFloat32Array();
        for (let i = 0; i < n; i++) mask[i] = f[i] > thr ? 1 : 0;
      });
    } else {
      mask.fill(0);
    }
  } else {
    // вычитание фона
    if (CAM.calib) webcamCalibStep(px);
    if (CAM.bg) {
      const bg = CAM.bg, thr = (100 - CAM.sens) * 1.6;   // сумма |ΔR|+|ΔG|+|ΔB|
      for (let i = 0, o = 0; i < n; i++, o += 4) {
        const d = Math.abs(px[o] - bg[i * 3]) + Math.abs(px[o + 1] - bg[i * 3 + 1]) + Math.abs(px[o + 2] - bg[i * 3 + 2]);
        mask[i] = d > thr ? 1 : 0;
      }
    } else {
      mask.fill(0);
    }
  }
  liveProcessFrame();
  if (typeof poseOnCanvas === "function") poseOnCanvas(CAM.cv);
}

// ----- фон для режима diff -----
function webcamStartCalib() {
  if (!CAM.running) return;
  CAM.calib = { n: 0, sum: new Float32Array(KINECT.KW * KINECT.KH * 3) };
  kinectStatus();
}
function webcamCalibStep(px) {
  const c = CAM.calib, n = KINECT.KW * KINECT.KH;
  for (let i = 0, o = 0; i < n; i++, o += 4) { c.sum[i * 3] += px[o]; c.sum[i * 3 + 1] += px[o + 1]; c.sum[i * 3 + 2] += px[o + 2]; }
  if (++c.n >= 20) {
    for (let i = 0; i < c.sum.length; i++) c.sum[i] /= c.n;
    CAM.bg = c.sum;
    CAM.calib = null;
    kinectStatus();
  }
}

// ----- нейросеть -----
async function webcamLoadAI() {
  if (CAM.segState === "ready" || CAM.segState === "loading") return;
  CAM.segState = "loading"; kinectStatus();
  try {
    const vision = await import(MP_BUNDLE);
    const files = await vision.FilesetResolver.forVisionTasks(MP_WASM);
    const make = delegate => vision.ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: MP_MODEL, delegate },
      runningMode: "VIDEO",
      outputCategoryMask: false,
      outputConfidenceMasks: true
    });
    try { CAM.seg = await make("GPU"); } catch (e) { CAM.seg = await make("CPU"); }
    // прогрев: первый прогон компилирует шейдеры (секунды) — пусть это случится, пока висит «загружаю»
    const warm = document.createElement("canvas");
    warm.width = KINECT.KW; warm.height = KINECT.KH;
    CAM.lastTs = Math.max(performance.now(), CAM.lastTs + 1);
    CAM.seg.segmentForVideo(warm, CAM.lastTs, () => {});
    CAM.segState = "ready";
  } catch (e) {
    console.warn("MediaPipe:", e);
    CAM.segState = "error";
  }
  kinectStatus();
}

function webcamStatusText() {
  if (CAM.err) return CAM.err;
  if (!CAM.running) return "включаю камеру…";
  if (KINECT.source === "webcam-ai") {
    if (CAM.segState === "loading") return "загружаю нейросеть (один раз, ~250 КБ)…";
    if (CAM.segState === "error") return "нейросеть не загрузилась (нет интернета?) — переключись на «Webcam · фон»";
    return `● webcam · AI · ${KINECT.fps} fps`;
  }
  if (CAM.calib) return `снимаю фон… ${CAM.calib.n}/20 — уйди из кадра`;
  if (!CAM.bg) return "уйди из кадра и нажми Capture background";
  return `● webcam · фон снят · ${KINECT.fps} fps`;
}
