// =====================================================
// AUDIO REACTIVE — волны реагируют на звук с микрофона
// Энергия выбранной полосы частот → огибающая (быстрая атака, настраиваемый спад)
// «Waves fly out» (по умолчанию): каждый удар запускает из эпицентра отдельную волну-импульс,
// она улетает с постоянной силой и скоростью «Mic Wave Speed»; поле между ударами — спокойное.
// Иначе — wavePowerNow = Wave Power × ((1 − Amount) + Amount × 2 × уровень) для всего полотна разом.
// Тишина = спокойное поле, громко = волны сильнее. В покадровом экспорте не участвует.
// =====================================================

const AUD = {
  on: false, mic: false, player: false, ctx: null, stream: null, src: null, analyser: null, data: null,
  deviceId: "",          // "" = системный вход по умолчанию
  deviceSel: null,
  err: null,
  band: "full",          // full | bass | mid | high
  sens: 50,              // чувствительность 0…100
  amount: 0.8,           // сила реакции 0…1
  releaseMs: 250,        // спад огибающей
  auto: true,            // автоуровень
  every: 0,              // 0 = по громкости; N = толкать волну на каждом N-м ударе
  travel: true,          // звук рождает кольцо в эпицентре и оно улетает (false — всё полотно разом)
  speed: 1600,           // скорость волны от звука, px/с
  armed: true, hitCount: 0, lastHit: 0, hitFlash: 0, fireFlash: 0,
  raw: 0, env: 0, peak: 0.05, floor: 0, last: 0,
  meterEl: null, rawEl: null, statusEl: null, countEl: null, flashEl: null
};

// пороги детектора ударов (на нормированном уровне 0…1), с гистерезисом
const AUD_HIT_ON = 0.55, AUD_HIT_OFF = 0.35, AUD_HIT_MIN_MS = 90;

const AUD_BANDS = { full: [30, 12000], bass: [30, 150], mid: [150, 2000], high: [2000, 12000] };

// общий анализатор: в него идут микрофон и/или плеер (player.js)
function audioEnsure() {
  AUD.ctx = AUD.ctx || new (window.AudioContext || window.webkitAudioContext)();
  if (!AUD.analyser) {
    AUD.analyser = AUD.ctx.createAnalyser();
    AUD.analyser.fftSize = 2048;
    AUD.analyser.smoothingTimeConstant = 0;   // сглаживаем сами, с быстрой атакой
    AUD.analyser.minDecibels = -95;
    AUD.analyser.maxDecibels = -15;
    AUD.data = new Uint8Array(AUD.analyser.frequencyBinCount);
  }
  return AUD.ctx;
}

// волны слушают, если включён микрофон или играет плеер с галкой «волны от плеера»
function audioRecalcOn() {
  const was = AUD.on;
  AUD.on = !!(AUD.mic || AUD.player);
  if (AUD.on && !was) { AUD.peak = 0.05; AUD.floor = 0; AUD.env = 0; AUD.last = 0; }
  if (!AUD.on) { AUD.env = AUD.raw = 0; audioMeter(); }
  audioStatus();
}

async function audioStart() {
  if (AUD.mic) return true;
  AUD.err = null;
  try {
    AUD.stream = await navigator.mediaDevices.getUserMedia({
      // для музыки шумодав и автоусиление только мешают
      audio: {
        echoCancellation: false, noiseSuppression: false, autoGainControl: false,
        ...(AUD.deviceId ? { deviceId: { exact: AUD.deviceId } } : {})
      }, video: false
    });
  } catch (e) {
    AUD.err = e.name === "NotAllowedError" ? "нет доступа к микрофону — разреши в браузере"
      : e.name === "OverconstrainedError" ? "выбранный вход пропал — выбери другой" : "микрофон не найден";
    audioStatus(); return false;
  }
  audioEnsure();
  if (AUD.ctx.state === "suspended") await AUD.ctx.resume();
  AUD.src = AUD.ctx.createMediaStreamSource(AUD.stream);
  AUD.src.connect(AUD.analyser);           // в динамики не выводим
  AUD.mic = true;
  AUD.inputName = (AUD.stream.getAudioTracks()[0] || {}).label || "";
  audioRecalcOn();
  audioListDevices();   // после разрешения браузер отдаёт названия входов
  return true;
}

function audioStop() {
  AUD.mic = false;
  if (AUD.src) AUD.src.disconnect();
  if (AUD.stream) AUD.stream.getTracks().forEach(t => t.stop());
  AUD.src = AUD.stream = null;
  audioRecalcOn();
}

// Вызывается из draw() каждый кадр; выставляет wavePowerNow
function audioUpdate() {
  pulsePowerNow = wavePower;   // фронт импульсов — всегда от полной силы волн
  if (!AUD.on || !AUD.analyser || isRecording) {
    wavePowerNow = wavePower;
    return;
  }
  const now = performance.now();
  const dt = AUD.last ? Math.min(0.1, (now - AUD.last) / 1000) : 1 / 60;
  AUD.last = now;

  // энергия полосы
  AUD.analyser.getByteFrequencyData(AUD.data);
  const hzPerBin = AUD.ctx.sampleRate / AUD.analyser.fftSize;
  const [lo, hi] = AUD_BANDS[AUD.band] || AUD_BANDS.full;
  const a = Math.max(1, Math.floor(lo / hzPerBin)), b = Math.min(AUD.data.length - 1, Math.ceil(hi / hzPerBin));
  let sum = 0;
  for (let i = a; i <= b; i++) sum += AUD.data[i];
  const raw = sum / ((b - a + 1) * 255);
  AUD.raw = raw;

  // нормировка: автоуровень следит за пиком и «полом» шума; без него — фиксированное усиление
  const gain = Math.pow(2, (AUD.sens - 50) / 20);
  let level;
  if (AUD.auto) {
    AUD.peak = Math.max(raw, AUD.peak * Math.pow(0.5, dt / 4));            // пик спадает вдвое за ~4 с
    AUD.floor = raw < AUD.floor ? raw : AUD.floor + (raw - AUD.floor) * (dt / 8);
    const range = Math.max(0.02, AUD.peak - AUD.floor);
    level = (raw - AUD.floor) / range * gain;
  } else {
    level = raw * 3 * gain;
  }
  level = Math.min(1, Math.max(0, level));
  const decay = 1 - Math.exp(-dt * 1000 / Math.max(20, AUD.releaseMs));

  // детектор ударов (с гистерезисом) — общий для обоих режимов
  let hit = false;
  if (AUD.armed && level > AUD_HIT_ON && now - AUD.lastHit > AUD_HIT_MIN_MS) {
    AUD.armed = false;
    AUD.lastHit = now;
    hit = true;
  } else if (!AUD.armed && level < AUD_HIT_OFF) {
    AUD.armed = true;
  }

  let fire = false;
  if (AUD.every > 0) {
    // режим ударов: считаем, толкаем волну на каждом N-м
    if (hit) {
      AUD.hitCount++;
      AUD.hitFlash = 1;
      if ((AUD.hitCount - 1) % AUD.every === 0) {
        AUD.env = Math.max(AUD.env, Math.max(level, 0.85));
        AUD.fireFlash = 1;
        fire = true;
      }
    }
    AUD.env -= AUD.env * decay;   // между срабатываниями — только спад
  } else {
    // по громкости: огибающая с мгновенной атакой и спадом Release; каждый всплеск — волна
    if (level > AUD.env) AUD.env += (level - AUD.env) * 0.7;
    else AUD.env += (level - AUD.env) * decay;
    fire = hit;
  }
  AUD.lastLevel = level;

  if (AUD.travel) {
    // звук запускает отдельную волну из эпицентра, она улетает со своей скоростью;
    // общее поле в это время спокойное (как в тишине)
    wavePowerNow = wavePower * (1 - AUD.amount);
    if (fire) audioFireWave(Math.max(level, 0.5));
  } else {
    // по старинке: всё полотно разом
    wavePowerNow = wavePower * ((1 - AUD.amount) + AUD.amount * 2 * AUD.env);
  }
  audioMeter();
  audioHitUI(dt);
}

// Волна от звука: импульс (как кнопка A, sketch.js) из каждого активного эпицентра.
// Сила постоянна на всём пути — кольцо не мигает; скорость — «Mic Wave Speed».
function audioFireWave(level) {
  const k = wavePower * AUD.amount * 2 * level;
  if (k <= 0.01) return;
  const mode = epicenterSelect.value();
  if (mode !== "Sides") firePulse(epC.x, epC.y, k, 0, 0, Math.PI, AUD.speed, true);
  if (mode !== "Central") {
    firePulse(epL.x, epL.y, k, 0, 0, Math.PI, AUD.speed, true);
    firePulse(epR.x, epR.y, k, 0, 0, Math.PI, AUD.speed, true);
  }
}

// следующий пойманный удар станет «первым» (выравнивание по сильной доле)
function audioSyncHits() {
  AUD.hitCount = 0;
  audioHitUI(0);
}

function audioHitUI(dt) {
  AUD.hitFlash = Math.max(0, AUD.hitFlash - dt * 8);
  AUD.fireFlash = Math.max(0, AUD.fireFlash - dt * 5);
  if (AUD.flashEl) {
    AUD.flashEl.style.background = AUD.fireFlash > 0.05 ? `rgba(247,52,61,${AUD.fireFlash})`
      : AUD.hitFlash > 0.05 ? `rgba(255,255,255,${AUD.hitFlash})` : "#1e1e1e";
  }
  if (AUD.countEl) {
    const n = AUD.every;
    const s = !n ? "по громкости" : AUD.hitCount === 0 ? `ждём удар 1 / ${n}` : `удар ${((AUD.hitCount - 1) % n) + 1} / ${n}`;
    if (AUD.countEl.textContent !== s) AUD.countEl.textContent = s;
  }
}

function audioMeter() {
  // индикатор громкости: только когда его видно (шторка открыта) и только если сдвинулся заметно
  const f = AUD.meterEl, r = AUD.rawEl;
  if (!f || f.offsetParent === null) return;
  const fw = `${Math.min(100, AUD.env * 100).toFixed(0)}%`, rl = `${Math.min(100, AUD.raw * 300).toFixed(0)}%`;
  if (f.style.width !== fw) f.style.width = fw;
  if (r && r.style.left !== rl) r.style.left = rl;
}

function audioStatus() {
  if (!AUD.statusEl) return;
  AUD.statusEl.textContent = AUD.err ? AUD.err
    : AUD.mic && AUD.player ? `● слушаю: ${AUD.inputName || "вход по умолчанию"} + плеер`
    : AUD.mic ? `● слушаю: ${AUD.inputName || "вход по умолчанию"}`
    : AUD.player ? "● волны от плеера"
    : "выкл";
}

// ----- выбор входа: встроенный мик, iPhone (Continuity), BlackHole / Loopback из Ableton… -----
async function audioListDevices() {
  if (!AUD.deviceSel || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  let list = [];
  try { list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput"); } catch (e) {}
  const sel = AUD.deviceSel.elt;
  const keep = AUD.deviceId;
  sel.innerHTML = "";
  const add = (v, t) => { const o = document.createElement("option"); o.value = v; o.textContent = t; sel.appendChild(o); };
  add("", "Системный вход по умолчанию");
  list.filter(d => d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications")
    .forEach((d, i) => add(d.deviceId, d.label || `Вход ${i + 1} (включи Mic, чтобы увидеть названия)`));
  sel.value = [...sel.options].some(o => o.value === keep) ? keep : "";
}

async function audioSelectDevice(id) {
  AUD.deviceId = id;
  if (AUD.mic) { audioStop(); await audioStart(); }
}

// ----- UI -----
function buildAudioUI() {
  section("Audio Reactive (Mic / Ableton / iPhone)");

  const on = createCheckbox(" Mic input on (волны от звука)", false).addClass("check").parent(ui);
  AUD.statusEl = createDiv("выкл").parent(ui).style("font-size", "11px").style("opacity", ".8").style("margin", "-4px 0 8px").elt;
  on.changed(async () => {
    if (on.checked()) { if (!(await audioStart())) on.checked(false); }
    else audioStop();
  });

  // источник звука: любой аудиовход macOS
  const { element: devSel } = addRow("Audio Input", createSelect());
  AUD.deviceSel = devSel;
  devSel.changed(() => audioSelectDevice(devSel.value()));
  audioListDevices();
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener("devicechange", audioListDevices);
  }

  // индикатор: заливка = огибающая (то, что идёт в волны), риска = сырой уровень
  const meter = createDiv("").addClass("row audio-meter").parent(ui).elt;
  meter.innerHTML = `<div class="audio-fill"></div><div class="audio-raw"></div>`;
  AUD.meterEl = meter.querySelector(".audio-fill");
  AUD.rawEl = meter.querySelector(".audio-raw");

  const { element: bandSel } = addRow("Mic Band", createSelect());
  bandSel.option("Весь звук", "full");
  bandSel.option("Бас / бочка (30–150 Гц)", "bass");
  bandSel.option("Середина (150 Гц–2 кГц)", "mid");
  bandSel.option("Верх / хэты (2–12 кГц)", "high");
  bandSel.changed(() => { AUD.band = bandSel.value(); AUD.peak = 0.05; AUD.floor = 0; });

  // как часто толкать волну: по громкости или на каждом N-м ударе
  const { element: trigSel } = addRow("Mic Trigger", createSelect());
  trigSel.option("Continuous — по громкости", "0");
  trigSel.option("Каждый удар", "1");
  trigSel.option("Каждый 2-й удар", "2");
  trigSel.option("Каждый 4-й удар", "4");
  trigSel.option("Каждый 8-й удар", "8");
  trigSel.option("Каждый 16-й удар", "16");
  trigSel.changed(() => { AUD.every = parseInt(trigSel.value(), 10); AUD.hitCount = 0; AUD.env = 0; audioHitUI(0); });

  const hitRow = createDiv().addClass("row-flex tempo-row").parent(ui);
  AUD.syncBtn = createButton("Sync (N)").parent(hitRow).style("flex", "0 0 92px").mousePressed(audioSyncHits);
  AUD.countEl = createDiv("по громкости").parent(hitRow).style("flex", "1 1 auto").style("font-size", "12px").style("opacity", ".85").elt;
  AUD.flashEl = createDiv("").addClass("beat-dot").parent(hitRow).elt;

  window.addEventListener("keydown", e => {
    const a = document.activeElement;
    const typing = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "range" && a.type !== "checkbox";
    if (!typing && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.code === "KeyN") { e.preventDefault(); audioSyncHits(); }
  });

  const slider = (name, min, max, val, step, fmt, set) => {
    const r = addRow(name, createSlider(min, max, val, step), true);
    r.valueSpan.html(fmt(val));
    r.element.input(() => { const v = r.element.value(); set(v); r.valueSpan.html(fmt(v)); });
  };
  slider("Mic Amount", 0, 100, AUD.amount * 100, 1, v => `${v}%`, v => AUD.amount = v / 100);
  slider("Mic Sensitivity", 0, 100, AUD.sens, 1, v => `${v}%`, v => AUD.sens = v);
  slider("Mic Release", 30, 1500, AUD.releaseMs, 10, v => `${v} ms`, v => AUD.releaseMs = v);

  const auto = presetTag(createCheckbox(" Auto level", AUD.auto).addClass("check").parent(ui), "Mic Auto Level");
  auto.changed(() => { AUD.auto = auto.checked(); AUD.peak = 0.05; AUD.floor = 0; });

  const travel = presetTag(createCheckbox(" Waves fly out (волна улетает от центра)", AUD.travel).addClass("check").parent(ui), "Mic Travel");
  travel.changed(() => { AUD.travel = travel.checked(); });
  slider("Mic Wave Speed", 300, 4000, AUD.speed, 50, v => `${v} px/s`, v => AUD.speed = v);
}
