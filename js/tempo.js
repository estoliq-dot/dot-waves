// =====================================================
// TEMPO — волны по реальным часам, а не по числу кадров
//   • Manual / Tap: BPM ползунком, числом или тапом (кнопка / клавиша T, первый тап = «раз»)
//   • MIDI Clock: темп и фаза из Ableton (или любого DAW / пульта) через Web MIDI
//   • Индикатор долей + метроном, чтобы сверить с треком
// Фаза хранится в долях (beatPos): 1 доля = волна проходит waveSpacing × Beat Sync пикселей.
// =====================================================

let beatPos = 0;      // текущая позиция в долях
let waveT = 0;        // смещение волн в px — его читают applyWaveSim() и GPU
let loopT = 0;        // длина бесшовного цикла в px волны (0 = цикл выключен) — для Finite-повторов
let timeScale = 1;    // замедление вживую (левый курок геймпада): 1 = норма, 0 = стоп-кадр

// ----- Бесшовный цикл (для Instagram): длина ролика = целое число тактов/долей -----
// Конец ролика подрезается так, чтобы последний кадр переходил в первый без скачка фазы.
const LOOP = { on: true, snap: "bar", infoEl: null };

function loopInfo() {
  if (!LOOP.on) return null;
  const beatFrames = 3600 / targetBPM;                       // кадров (60 fps) на долю
  // единица: доля или такт, но не короче одного периода волны (Beat Sync 1/2, 1/4)
  const unitBeats = Math.max(LOOP.snap === "bar" ? 4 : 1, 1 / bpmMultiplier);
  const maxFrames = renderDurationSec * EXPORT_FPS;
  const k = Math.max(1, Math.floor(maxFrames / (unitBeats * beatFrames) + 1e-9));
  const beats = k * unitBeats;
  const frames = Math.max(1, Math.round(beats * beatFrames));
  return { frames, beats, bars: beats / 4, sec: frames / EXPORT_FPS, Lt: beats * waveSpacing * bpmMultiplier };
}

// Сколько кадров в таймлайне / экспорте
function totalFrames() {
  const L = loopInfo();
  return L ? L.frames : renderDurationSec * EXPORT_FPS;
}

function ruPlural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}

function loopInfoUI() {
  if (!LOOP.infoEl) return;
  const L = loopInfo();
  const s = !L ? `без цикла: ${renderDurationSec} с, ${renderDurationSec * EXPORT_FPS} кадров`
    : `цикл: ${Number.isInteger(L.bars) ? `${L.bars} ${ruPlural(L.bars, "такт", "такта", "тактов")}` : `${L.beats} ${ruPlural(L.beats, "доля", "доли", "долей")}`}`
      + ` = ${L.sec.toFixed(2)} с · ${L.frames} кадров`
      + (L.frames > renderDurationSec * EXPORT_FPS ? " (длиннее Duration — такт не влезает)" : "");
  if (LOOP.infoEl.textContent !== s) LOOP.infoEl.textContent = s;
}

const TEMPO = {
  source: "manual",   // manual | midi
  last: 0,            // performance.now() прошлого кадра
  taps: [],
  click: false,
  lastBeatInt: -1,
  dots: [], statusEl: null,
  audio: null
};

const MIDI = {
  access: null, inputs: [],
  ticks: 0, lastTick: 0, iv: 0,   // iv — сглаженный интервал между тиками (мс), 24 тика на долю
  running: false, lastUI: 0
};

// ----- основной шаг: вызывается из draw() -----
function tempoUpdate(MAX_FRAMES, live) {
  const now = performance.now();
  const L = loopInfo();
  const midi = live && midiActive(now);

  if (live) {
    // timeScale — замедление с геймпада; под MIDI clock из Ableton время не трогаем
    const dt = (TEMPO.last ? Math.min((now - TEMPO.last) / 1000, 0.1) : 1 / EXPORT_FPS) * (midi ? 1 : timeScale);
    TEMPO.last = now;
    const prev = simFrame;
    simFrame = (simFrame + dt * EXPORT_FPS) % MAX_FRAMES;

    if (midi) {
      beatPos = midiBeats(now);
      midiPushBPM(now);
    } else {
      beatPos += dt * targetBPM / 60;
      // без цикла: в режиме Finite пачка волн перезапускается вместе с таймлайном
      if (!L && waveMode !== "infinite" && simFrame < prev) beatPos = simFrame * targetBPM / 3600;
    }
  } else {
    // пауза / экспорт: всё детерминировано от кадра таймлайна
    TEMPO.last = 0;
    beatPos = simFrame * targetBPM / 3600;
  }

  waveT = beatPos * waveSpacing * bpmMultiplier;

  // Бесшовный цикл (Seamless loop): фаза сворачивается по длине цикла — целому числу тактов,
  // так что кадр N ≡ кадр 0. Живой MIDI clock из Ableton важнее — с ним цикл не навязываем.
  loopT = 0;
  if (L && !midi) {
    if (live) {
      // вживую фаза идёт от часов (Tap и смена BPM не ломают картинку), только сворачивается по циклу
      const b = ((beatPos % L.beats) + L.beats) % L.beats;
      waveT = b / L.beats * L.Lt;
    } else {
      // экспорт / пауза: фаза строго от кадра, скорость подогнана к целому числу долей (< 0.5 кадра)
      const ph = (simFrame % L.frames) / L.frames;
      beatPos = ph * L.beats;
      waveT = ph * L.Lt;
    }
    loopT = L.Lt;                 // Finite: пачка волн повторяется каждые loopT px
  }

  if (waveMode === "infinite") {
    // сворачиваем в период узора, чтобы не терять точность за часы работы
    const it = r => Math.ceil(r / waveSpacing) + 2;
    const period = waveSpacing * lcm(lcm(it(maxR_C), it(maxR_L)), it(maxR_R));
    waveT = ((waveT % period) + period) % period;
  }

  tempoBeatUI();
}

function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }
function lcm(a, b) { return a / gcd(a, b) * b; }

// ----- BPM -----
function setBPM(v) {
  v = Math.round(Math.min(240, Math.max(40, v)) * 10) / 10;
  if (v === targetBPM) return;
  targetBPM = v;
  if (bpmSlider) bpmSlider.value(v);
  if (labels.bpm) labels.bpm.html(fmtBPM(v));
}
function fmtBPM(v) { return Number.isInteger(v) ? String(v) : v.toFixed(1); }

// ----- Tap tempo -----
function tapTempo() {
  const now = performance.now();
  const T = TEMPO.taps;
  if (T.length && now - T[T.length - 1] > 2000) T.length = 0;
  const first = T.length === 0;
  T.push(now);
  if (T.length > 9) T.shift();

  if (T.length >= 2) {
    let sum = 0;
    for (let i = 1; i < T.length; i++) sum += T[i] - T[i - 1];
    setBPM(60000 / (sum / (T.length - 1)));
  }
  if (isPlaying) {
    // первый тап серии = «раз» такта, следующие подтягивают фазу к ближайшей доле
    beatPos = first ? Math.ceil(beatPos / 4 - 0.5) * 4 : Math.round(beatPos);
    if (beatPos < 0) beatPos = 0;
  }
  TEMPO.lastBeatInt = Math.floor(beatPos) - 1;
}

// ----- MIDI Clock -----
async function midiEnable() {
  if (MIDI.access) { midiAttach(); return; }
  if (!navigator.requestMIDIAccess) { tempoStatus("Web MIDI недоступен — нужен Chrome / Edge"); return; }
  try {
    MIDI.access = await navigator.requestMIDIAccess({ sysex: false });
    MIDI.access.onstatechange = midiAttach;
    midiAttach();
  } catch (e) {
    tempoStatus("Нет доступа к MIDI (разреши в браузере)");
  }
}

function midiAttach() {
  if (!MIDI.access) return;
  MIDI.inputs = [];
  MIDI.access.inputs.forEach(inp => {
    inp.onmidimessage = TEMPO.source === "midi" ? midiMessage : null;
    MIDI.inputs.push(inp.name);
  });
}

function midiMessage(e) {
  const s = e.data[0], t = e.timeStamp || performance.now();
  if (s === 0xF8) {                       // clock tick
    if (MIDI.lastTick) {
      const iv = t - MIDI.lastTick;
      if (iv > 4 && iv < 250) MIDI.iv = MIDI.iv ? MIDI.iv * 0.92 + iv * 0.08 : iv;
    }
    MIDI.lastTick = t;
    MIDI.ticks++;
  } else if (s === 0xFA) {                // start — следующий тик = доля 0
    MIDI.ticks = -1; MIDI.running = true;
  } else if (s === 0xFB) {                // continue
    MIDI.running = true;
  } else if (s === 0xFC) {                // stop
    MIDI.running = false;
  } else if (s === 0xF2) {                // song position (в шестнадцатых)
    MIDI.ticks = ((e.data[1] | (e.data[2] << 7)) * 6) - 1;
  }
}

function midiActive(now) {
  return TEMPO.source === "midi" && MIDI.iv > 0 && MIDI.lastTick && now - MIDI.lastTick < 400;
}

function midiBeats(now) {
  const frac = Math.min(1, (now - MIDI.lastTick) / MIDI.iv);   // плавно между тиками
  return Math.max(0, (MIDI.ticks + frac) / 24);
}

function midiPushBPM(now) {
  if (now - MIDI.lastUI < 250) return;
  MIDI.lastUI = now;
  setBPM(60000 / (MIDI.iv * 24));
}

// ----- индикатор долей, метроном, статус -----
function tempoBeatUI() {
  const b = Math.floor(beatPos), frac = beatPos - b;
  const inBar = ((b % 4) + 4) % 4;
  TEMPO.dots.forEach((d, i) => d.classList.toggle("on", i === inBar && frac < 0.18));

  if (b !== TEMPO.lastBeatInt) {
    if (TEMPO.click && isPlaying && !isRecording && TEMPO.lastBeatInt >= 0) tempoClick(inBar === 0);
    TEMPO.lastBeatInt = b;
  }

  if (TEMPO.statusEl && frameCount % 15 === 0) {
    const now = performance.now();
    if (TEMPO.source === "midi") {
      if (midiActive(now)) tempoStatus(`● MIDI clock · ${fmtBPM(targetBPM)} BPM · ${MIDI.inputs.join(", ") || "?"}`);
      else tempoStatus(MIDI.inputs.length
        ? `ждём clock… входы: ${MIDI.inputs.join(", ")} (пока свой темп)`
        : "MIDI-входов нет — включи IAC Driver (см. подсказку внизу)");
    } else {
      tempoStatus(`Manual · ${fmtBPM(targetBPM)} BPM · T — тап (первый тап = «раз»)`);
    }
  }
}

function tempoStatus(s) { if (TEMPO.statusEl && TEMPO.statusEl.textContent !== s) TEMPO.statusEl.textContent = s; }

function tempoClick(accent) {
  try {
    const ac = TEMPO.audio || (TEMPO.audio = new (window.AudioContext || window.webkitAudioContext)());
    if (ac.state === "suspended") ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.frequency.value = accent ? 1760 : 1175;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.35 : 0.22, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(ac.destination);
    o.start(t); o.stop(t + 0.06);
  } catch (e) {}
}

// ----- UI (встраивается в секцию Waves & Rhythm) -----
function buildTempoUI() {
  const { element: srcSel } = addRow("Tempo Source", createSelect());
  srcSel.option("Manual / Tap", "manual");
  srcSel.option("MIDI Clock (Ableton / DAW)", "midi");
  srcSel.changed(() => {
    TEMPO.source = srcSel.value();
    if (TEMPO.source === "midi") midiEnable(); else midiAttach();
  });

  const row = createDiv().addClass("row-flex tempo-row").parent(ui);
  createButton("Tap (T)").parent(row).style("flex", "0 0 92px").mousePressed(tapTempo);
  const dotsWrap = createDiv().addClass("beat-dots").parent(row);
  for (let i = 0; i < 4; i++) TEMPO.dots.push(createDiv("").addClass(i === 0 ? "beat-dot one" : "beat-dot").parent(dotsWrap).elt);

  const clk = presetTag(createCheckbox(" Metronome click", false).addClass("check").parent(ui), "Metronome");
  clk.changed(() => { TEMPO.click = clk.checked(); if (TEMPO.click) tempoClick(true); });

  TEMPO.statusEl = createDiv("").parent(ui).style("font-size", "11px").style("opacity", ".8").style("margin", "-4px 0 8px").elt;

  window.addEventListener("keydown", e => {
    const a = document.activeElement;
    const typing = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "range" && a.type !== "checkbox";
    if (!typing && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === "t") { e.preventDefault(); tapTempo(); }
  });
}
