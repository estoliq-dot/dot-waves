// =====================================================
// MIDI OUT — движения на экране играют в Ableton (или любой DAW / синт)
// Web MIDI (Chrome) → IAC Driver (macOS) → MIDI-дорожка в Ableton (вход IAC, Monitor: In).
//
// Ноты (канал «MIDI Channel»):
//   • Зоны пола: холст делится по ширине на N полос; человек в полосе — нота держится,
//     ушёл — отпускается. Ноты: Zone Base Note + 0…N−1 (по умолчанию 36… — пэды Drum Rack).
//   • Человек появился / ушёл: Enter Note / Enter Note + 1.
//   • Жесты скелета (резкое движение точки, pose.js): Gesture Base Note + 0…6
//     (голова, локоть Л, локоть П, кисть Л, кисть П, колено Л, колено П), сила = velocity.
//   • Волна задела человека: Wave Hit Note — фронт волны (или волны от звука) дошёл до силуэта.
// CC (тот же канал): CC Base + 0 = X человека, +1 = Y, +2 = скорость рук, +3 = сколько людей,
//   +4 = размер силуэта (насколько близко / сколько места занимает).
// Quantize — ноты ждут ближайшей 1/16 (1/8, доли) по темпу Dot Waves (с MIDI clock — по Ableton).
// Только вживую: при покадровом экспорте ничего не шлём.
// =====================================================

const MOUT = {
  on: false, access: null, outId: "", out: null,
  ch: 1,                 // 1…16
  quant: "16",           // off | 16 | 8 | 4
  zones: 4, zoneBase: 36,
  enterNote: 48,
  gestBase: 52,
  hitNote: 60,
  ccBase: 20,
  noteMs: 140,           // длина коротких нот (вход, жест, волна)
  useZones: true, useEnter: true, useGest: true, useHit: true, useCC: true,

  // состояние
  zoneOn: [], present: false, presentSince: 0, goneSince: 0,
  epDist: { C: Infinity, L: Infinity, R: Infinity },
  waveQ: { C: null, L: null, R: null }, pulseR: new WeakMap(), lastHit: 0,
  cc: [], ccT: 0, prevC: null,
  log: [], statusEl: null, logEl: null, outSel: null, err: ""
};

// ---------- доступ и выход ----------
async function midiOutEnable(on) {
  MOUT.on = on;
  if (!on) { midiOutPanic(); midiOutStatus(); return true; }
  if (!navigator.requestMIDIAccess) { MOUT.err = "Web MIDI недоступен — нужен Chrome"; MOUT.on = false; midiOutStatus(); return false; }
  try {
    if (!MOUT.access) {
      MOUT.access = await navigator.requestMIDIAccess({ sysex: false });
      MOUT.access.addEventListener("statechange", midiOutList);
    }
  } catch (e) {
    MOUT.err = "нет доступа к MIDI — разреши в браузере"; MOUT.on = false; midiOutStatus(); return false;
  }
  MOUT.err = "";
  midiOutList();
  midiOutStatus();
  return true;
}

function midiOutList() {
  if (!MOUT.access || !MOUT.outSel) return;
  const outs = [...MOUT.access.outputs.values()];
  const sel = MOUT.outSel;
  const keep = MOUT.outId;
  sel.innerHTML = "";
  if (!outs.length) {
    const o = document.createElement("option"); o.value = ""; o.textContent = "нет MIDI-выходов — включи IAC Driver";
    sel.appendChild(o);
  }
  outs.forEach(p => { const o = document.createElement("option"); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });
  // по умолчанию — IAC (шина в Ableton)
  const pick = outs.find(p => p.id === keep) || outs.find(p => /IAC|Dot Waves/i.test(p.name)) || outs[0];
  MOUT.outId = pick ? pick.id : "";
  MOUT.out = pick || null;
  if (pick) sel.value = pick.id;
  midiOutStatus();
}

function midiOutSelect(id) {
  midiOutPanic();
  MOUT.outId = id;
  MOUT.out = MOUT.access ? MOUT.access.outputs.get(id) || null : null;
  midiOutStatus();
}

// ---------- отправка ----------
// задержка до ближайшей сетки (мс) по текущему темпу
function midiOutQuantDelay() {
  if (MOUT.quant === "off" || !(targetBPM > 0)) return 0;
  const div = MOUT.quant === "16" ? 4 : MOUT.quant === "8" ? 2 : 1;   // долей на клетку сетки
  const x = beatPos * div;
  const frac = Math.ceil(x - 1e-6) - x;                               // 0…1 до следующей клетки
  return frac * 60000 / targetBPM / div;
}

function midiOutSend(bytes, delay = 0) {
  if (!MOUT.on || !MOUT.out || isRecording) return;
  try { MOUT.out.send(bytes, performance.now() + Math.max(0, delay)); } catch (e) { MOUT.err = "выход не отвечает"; }
}

function midiOutLog(s) {
  MOUT.log.unshift(s);
  if (MOUT.log.length > 4) MOUT.log.length = 4;
  if (MOUT.logEl) MOUT.logEl.textContent = MOUT.log.join("  ·  ");
}

const midiOutClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const midiOutStatusByte = s => s | (midiOutClamp(MOUT.ch, 1, 16) - 1);

function midiOutNoteOn(note, vel, delay) {
  note = midiOutClamp(Math.round(note), 0, 127);
  midiOutSend([midiOutStatusByte(0x90), note, midiOutClamp(Math.round(vel), 1, 127)], delay);
}
function midiOutNoteOff(note, delay) {
  note = midiOutClamp(Math.round(note), 0, 127);
  midiOutSend([midiOutStatusByte(0x80), note, 0], delay);
}
// короткая нота: on по сетке, off через noteMs
function midiOutHit(note, vel, label) {
  if (!MOUT.on || !MOUT.out) return;
  const d = midiOutQuantDelay();
  midiOutNoteOn(note, vel, d);
  midiOutNoteOff(note, d + MOUT.noteMs);
  midiOutLog(`${label} → ${note}·${Math.round(vel)}`);
}
function midiOutCC(n, v) {
  midiOutSend([midiOutStatusByte(0xB0), midiOutClamp(n, 0, 127), midiOutClamp(Math.round(v), 0, 127)]);
}

// все ноты выкл (при выключении, смене выхода / канала)
function midiOutPanic() {
  if (MOUT.out) {
    try {
      for (let c = 0; c < 16; c++) {
        MOUT.out.send([0xB0 | c, 123, 0]);
        MOUT.out.send([0xB0 | c, 120, 0]);
      }
    } catch (e) {}
  }
  MOUT.zoneOn = [];
  MOUT.present = false;
}

// ---------- кто где: из скелета или из силуэта Kinect / камеры ----------
function midiOutScene() {
  const now = performance.now();
  const sc = { count: 0, x: 0, y: 0, size: 0, hands: 0, zones: null };

  const kin = typeof KINECT !== "undefined" && KINECT.enabled && KINECT.mask && KINECT.personCells > 0;
  const total = kin ? KINECT.mCols * KINECT.mRows : 0;
  const nz = Math.max(1, MOUT.zones);

  if (kin) {
    // силуэт: центр масс, доля по полосам; через клетку — быстро и достаточно точно
    const cols = KINECT.mCols, rows = KINECT.mRows, m = KINECT.mask, c = KINECT.CELL;
    const zc = new Float32Array(nz);
    let n = 0, sx = 0, sy = 0;
    for (let y = 0; y < rows; y += 2) {
      const o = y * cols;
      for (let x = 0; x < cols; x += 2) {
        if (m[o + x] !== 1) continue;
        n++; sx += x; sy += y;
        zc[Math.min(nz - 1, Math.floor(x / cols * nz))]++;
      }
    }
    const frac = n * 4 / total;                     // доля холста под людьми
    if (frac > 0.004) {
      sc.count = 1;
      sc.x = (sx / n + 0.5) * c; sc.y = (sy / n + 0.5) * c;
      sc.size = frac;
      const perZone = total / 4 / nz;
      sc.zones = Array.from(zc, v => v / perZone);  // доля полосы, занятая человеком
    }
    // ближайшая к эпицентру клетка силуэта — для «волна задела человека»
    midiOutEpDist(cols, rows, m, c);
  } else {
    MOUT.epDist.C = MOUT.epDist.L = MOUT.epDist.R = Infinity;
  }

  // скелет точнее: число людей, центр, скорость кистей
  if (typeof POSE !== "undefined" && POSE.on && POSE.people.length) {
    const ppl = POSE.people.filter(p => now - p.seen < 600);
    if (ppl.length) {
      sc.count = ppl.length;
      if (!kin) {
        sc.x = ppl[0].center.x; sc.y = ppl[0].center.y;
        const zones = new Array(nz).fill(0);
        ppl.forEach(p => { zones[midiOutClamp(Math.floor(p.center.x / W * nz), 0, nz - 1)] = 1; });
        sc.zones = zones;
      }
      let hv = 0;
      ppl.forEach(p => ["handL", "handR"].forEach(k => {
        const j = p.joints[k];
        if (j && j.ok) hv = Math.max(hv, Math.hypot(j.vx, j.vy));
      }));
      sc.hands = hv;
    }
  }

  // без скелета «скорость рук» — как быстро движется сам силуэт
  if (!sc.hands && sc.count && MOUT.prevC) {
    const dt = Math.max(0.001, (now - MOUT.prevC.t) / 1000);
    sc.hands = Math.hypot(sc.x - MOUT.prevC.x, sc.y - MOUT.prevC.y) / dt * 3;
  }
  MOUT.prevC = sc.count ? { x: sc.x, y: sc.y, t: now } : null;
  return sc;
}

function midiOutEpDist(cols, rows, m, c) {
  const eps = { C: epC, L: epL, R: epR };
  const best = { C: Infinity, L: Infinity, R: Infinity };
  for (let y = 0; y < rows; y += 2) {
    const o = y * cols, py = (y + 0.5) * c;
    for (let x = 0; x < cols; x += 2) {
      if (m[o + x] !== 1) continue;
      const px = (x + 0.5) * c;
      for (const k in eps) {
        const e = eps[k], d = (px - e.x) * (px - e.x) + (py - e.y) * (py - e.y);
        if (d < best[k]) best[k] = d;
      }
    }
  }
  for (const k in best) MOUT.epDist[k] = Math.sqrt(best[k]);
}

// ---------- главный шаг: из draw() ----------
function midiOutUpdate() {
  if (!MOUT.on || !MOUT.out || isRecording) return;
  const now = performance.now();
  const sc = midiOutScene();

  // появился / ушёл (с задержкой, чтобы шум силуэта не дребезжал)
  if (sc.count) { MOUT.goneSince = 0; if (!MOUT.presentSince) MOUT.presentSince = now; }
  else { MOUT.presentSince = 0; if (!MOUT.goneSince) MOUT.goneSince = now; }
  if (!MOUT.present && MOUT.presentSince && now - MOUT.presentSince > 250) {
    MOUT.present = true;
    if (MOUT.useEnter) midiOutHit(MOUT.enterNote, 100, "вошёл");
  } else if (MOUT.present && MOUT.goneSince && now - MOUT.goneSince > 600) {
    MOUT.present = false;
    if (MOUT.useEnter) midiOutHit(MOUT.enterNote + 1, 90, "ушёл");
  }

  // зоны пола: нота держится, пока в полосе кто-то есть (гистерезис)
  const nz = Math.max(1, MOUT.zones);
  if (MOUT.zoneOn.length !== nz) { midiOutZonesOff(); MOUT.zoneOn = new Array(nz).fill(false); }
  for (let z = 0; z < nz; z++) {
    const v = MOUT.useZones && sc.zones ? sc.zones[z] : 0;
    const note = MOUT.zoneBase + z;
    if (!MOUT.zoneOn[z] && v > 0.04) {
      MOUT.zoneOn[z] = true;
      const d = midiOutQuantDelay();
      midiOutNoteOn(note, 70 + Math.min(57, v * 300), d);
      midiOutLog(`зона ${z + 1} → ${note}`);
    } else if (MOUT.zoneOn[z] && v < 0.015) {
      MOUT.zoneOn[z] = false;
      midiOutNoteOff(note, midiOutQuantDelay());
    }
  }

  if (MOUT.useHit) midiOutWaveHits(now);

  // CC ~30 раз в секунду и только если значение изменилось
  if (MOUT.useCC && now - MOUT.ccT > 33) {
    MOUT.ccT = now;
    const vals = sc.count ? [
      sc.x / W * 127,
      (1 - sc.y / H) * 127,                       // выше на экране — больше
      Math.min(127, sc.hands / 25),
      Math.min(127, sc.count * 32),
      Math.min(127, Math.sqrt(sc.size) * 400)
    ] : [MOUT.cc[0] ?? 64, MOUT.cc[1] ?? 0, 0, 0, 0];
    vals.forEach((v, i) => {
      const r = Math.round(v);
      if (MOUT.cc[i] !== r) { MOUT.cc[i] = r; midiOutCC(MOUT.ccBase + i, r); }
    });
  }
}

function midiOutZonesOff() {
  MOUT.zoneOn.forEach((on, z) => { if (on) midiOutNoteOff(MOUT.zoneBase + z, 0); });
}

// фронт волны прошёл через ближайшую к эпицентру точку силуэта
function midiOutWaveHits(now) {
  const mode = epicenterSelect.value();
  const active = { C: mode !== "Sides", L: mode !== "Central", R: mode !== "Central" };
  const eps = { C: epC, L: epL, R: epR };
  let fired = false;
  const vel = midiOutClamp(60 + wavePowerNow * 30, 40, 127);

  // обычные волны: кольцо i на радиусе waveT − i·шаг (+2); до человека дошло кольцо q = floor((waveT + 2 − d) / шаг)
  const ringExists = q => {
    if (waveMode === "infinite") return true;
    if (!(loopT > 0)) return q >= 0 && q < waveCount;
    const Lr = loopT / waveSpacing;                       // Finite + цикл: пачки повторяются каждые loopT
    for (let c = 0; c < 64; c++) { const i = q + c * Lr; if (i >= waveCount) break; if (i >= 0 && Math.abs(i - Math.round(i)) < 1e-6) return true; }
    return false;
  };
  for (const k of ["C", "L", "R"]) {
    const d = MOUT.epDist[k];
    if (!active[k] || !isFinite(d)) { MOUT.waveQ[k] = null; continue; }
    const q = Math.floor((waveT + 2 - d) / waveSpacing);
    const prev = MOUT.waveQ[k];
    MOUT.waveQ[k] = q;
    // 1–3 новых волны за кадр (просадка FPS) — да; больше или назад — прыжок темпа / свёртка, молчим
    if (prev !== null && q > prev && q - prev <= 3) {
      for (let i = prev + 1; i <= q; i++) if (ringExists(i)) { fired = true; break; }
    }
  }

  // импульсы (звук, кнопка A) из эпицентров
  for (const P of PULSES) {
    let k = null;
    for (const key in eps) if (Math.abs(P.x - eps[key].x) < 2 && Math.abs(P.y - eps[key].y) < 2) k = key;
    if (!k || !isFinite(MOUT.epDist[k])) continue;
    const d = MOUT.epDist[k], prev = MOUT.pulseR.get(P);
    MOUT.pulseR.set(P, P.r);
    if (prev !== undefined && prev < d && P.r >= d) fired = true;
  }

  if (fired && now - MOUT.lastHit > 90) {
    MOUT.lastHit = now;
    midiOutHit(MOUT.hitNote, vel, "волна");
  }
}

// жест скелета (pose.js): idx — номер точки 0…6, strength ~0.8…1.8
function midiOutGesture(idx, strength) {
  if (!MOUT.on || !MOUT.useGest) return;
  midiOutHit(MOUT.gestBase + idx, 60 + Math.min(67, strength * 40), "жест");
}

// ---------- статус и панель ----------
function midiOutStatus() {
  if (!MOUT.statusEl) return;
  const s = MOUT.err ? MOUT.err
    : !MOUT.on ? "выкл"
    : !MOUT.out ? "нет выхода — включи IAC Driver (Audio MIDI Setup)"
    : `● ${MOUT.out.name} · канал ${MOUT.ch}`;
  if (MOUT.statusEl.textContent !== s) MOUT.statusEl.textContent = s;
}

function buildMidiOutUI() {
  section("MIDI Out (Ableton)");

  const on = presetTag(createCheckbox(" MIDI out on (движения → Ableton)", MOUT.on).addClass("check").parent(ui), "MIDI Out On");
  on.changed(async () => { if (on.checked()) { if (!(await midiOutEnable(true))) on.checked(false); } else midiOutEnable(false); });
  MOUT.statusEl = createDiv("выкл").parent(ui).style("font-size", "11px").style("opacity", ".8").style("margin", "-4px 0 8px").elt;

  const { element: outSel } = addRow("MIDI Output", createSelect());
  MOUT.outSel = outSel.elt;
  outSel.option("включи MIDI out", "");
  outSel.changed(() => midiOutSelect(outSel.value()));

  const { element: chSel } = addRow("MIDI Channel", createSelect());
  for (let c = 1; c <= 16; c++) chSel.option(String(c), String(c));
  chSel.selected(String(MOUT.ch));
  chSel.changed(() => { midiOutPanic(); MOUT.ch = parseInt(chSel.value(), 10); midiOutStatus(); });

  const { element: qSel } = addRow("MIDI Quantize", createSelect());
  [["off", "без квантования"], ["16", "1/16"], ["8", "1/8"], ["4", "1/4 (доля)"]].forEach(([v, t]) => qSel.option(t, v));
  qSel.selected(MOUT.quant);
  qSel.changed(() => { MOUT.quant = qSel.value(); });

  const chk = (label, key, prop) => {
    const c = presetTag(createCheckbox(" " + label, MOUT[prop]).addClass("check").parent(ui), key);
    c.changed(() => { MOUT[prop] = c.checked(); if (prop === "useZones" && !c.checked()) { midiOutZonesOff(); MOUT.zoneOn = []; } });
  };
  chk("Floor zones (ноты по полосам)", "MIDI Zones On", "useZones");
  chk("Enter / exit notes", "MIDI Enter On", "useEnter");
  chk("Gesture notes (скелет)", "MIDI Gestures On", "useGest");
  chk("Wave hits person", "MIDI Wave Hit On", "useHit");
  chk("CC: position, speed, size", "MIDI CC On", "useCC");

  const num = (label, prop, min, max, onSet) => {
    const r = addRow(label, createSlider(min, max, MOUT[prop], 1), true);
    const fmt = v => (prop === "zones" || prop === "ccBase") ? String(v) : `${v} (${midiNoteName(v)})`;
    r.valueSpan.html(fmt(MOUT[prop]));
    r.element.input(() => { const v = +r.element.value(); if (onSet) onSet(); MOUT[prop] = v; r.valueSpan.html(fmt(v)); });
  };
  num("Floor Zones", "zones", 1, 8, () => { midiOutZonesOff(); MOUT.zoneOn = []; });
  num("Zone Base Note", "zoneBase", 0, 120, () => { midiOutZonesOff(); MOUT.zoneOn = []; });
  num("Enter Note", "enterNote", 0, 126);
  num("Gesture Base Note", "gestBase", 0, 120);
  num("Wave Hit Note", "hitNote", 0, 127);
  num("CC Base", "ccBase", 0, 122);

  const btnRow = createDiv("").addClass("row").parent(ui).style("display", "flex").style("gap", "6px");
  createButton("Test note").parent(btnRow).mousePressed(() => {
    if (!MOUT.on) { MOUT.err = "сначала включи MIDI out"; midiOutStatus(); MOUT.err = ""; return; }
    midiOutHit(MOUT.hitNote, 110, "тест");
  });
  createButton("All notes off").parent(btnRow).mousePressed(() => { midiOutPanic(); midiOutLog("всё выкл"); });

  MOUT.logEl = createDiv("").parent(ui).style("font-size", "11px").style("opacity", ".7").style("min-height", "14px").style("margin", "4px 0 8px").elt;

  createDiv(`<div class="hint"><b>🎹 В Ableton:</b> 1) Mac: Audio MIDI Setup → Window → Show MIDI Studio →
    IAC Driver → «Device is online». 2) Здесь: включи MIDI out, выход — IAC. 3) Ableton → Settings → Link, Tempo & MIDI:
    у IAC на входе включи <b>Track</b>. 4) MIDI-дорожка: MIDI From = IAC, Monitor = In, на дорожку — Drum Rack / синт.
    CC назначаются через MIDI Map (Cmd+M): подвигайся перед камерой — Ableton поймает CC.<br>
    Ноты по умолчанию: зоны 36… (пэды Drum Rack), вошёл/ушёл 48/49, жесты 52…58
    (голова, локти, кисти, колени), волна задела человека — 60. CC 20–24: X, Y, скорость рук, людей, размер силуэта.
    Нужен Kinect / камера в «Live» (зоны, волна, CC) или скелет (жесты).</div>`).parent(ui);

  setInterval(midiOutStatus, 500);
}

function midiNoteName(n) {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return names[n % 12] + (Math.floor(n / 12) - 2);   // как в Ableton: 60 = C3
}
