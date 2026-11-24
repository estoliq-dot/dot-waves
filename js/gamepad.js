// =====================================================
// GAMEPAD — гость управляет картинкой с Xbox-геймпада (Gamepad API, без драйверов)
//
//   A  — импульс: волна из силуэта человека (или из источника волн)
//   RT — газ: сила волн (плавно)          LT — замедление времени, до стоп-кадра
//   Левый стик  — двигать источник волн   Правый стик — цвет по фирменной палитре
//   LB / RB     — сцены (твои пресеты)    X — линии волн вкл/выкл
//   Y — силуэт: вырезан / сплошной         B — эпицентры: центр → углы → все
//   ↑↓ — темп ±1 BPM   ←→ — шаг волн ±10   ☰ Menu — сброс   ⧉ View — схема кнопок
//
// Первое касание геймпада запоминает «хозяйскую» сцену; Menu или простой N секунд
// возвращают к ней. В покадровый экспорт ничего из этого не попадает.
// =====================================================

const GP = {
  enabled: true, rumbleBeat: false, idleSec: 45, pinned: false,
  connected: false, id: "", prev: [], active: false, lastInput: 0, lastFrame: 0,
  host: null, epOff: { x: 0, y: 0 }, sceneIdx: -1, repeat: {}, lastBar: -1,
  hud: null, legend: null, toast: null, toastT: 0, statusEl: null
};
const GP_DEAD = 0.18;
const GP_PALETTE = ["#F7343D", "#FFFFFF", "#FEF6D9", "#E1FFF9", "#C7A7FF", "#D3E4C9"];
// стандартная раскладка Chrome для Xbox
const B_A = 0, B_B = 1, B_X = 2, B_Y = 3, B_LB = 4, B_RB = 5, B_LT = 6, B_RT = 7, B_VIEW = 8, B_MENU = 9,
  B_RS = 11, B_UP = 12, B_DOWN = 13, B_LEFT = 14, B_RIGHT = 15, B_SHARE = 17;   // Share есть не у всех геймпадов/браузеров

function gpPad() {
  if (!navigator.getGamepads) return null;
  for (const p of navigator.getGamepads()) if (p && p.connected) return p;
  return null;
}

// ---------- главный шаг: из draw() после audioUpdate() ----------
function gamepadUpdate() {
  const now = performance.now();
  const dt = GP.lastFrame ? Math.min(0.1, (now - GP.lastFrame) / 1000) : 0;
  GP.lastFrame = now;
  const pad = GP.enabled && !isRecording ? gpPad() : null;

  if (!pad) {
    GP.connected = false;
    timeScale = 1;
    gpApplyEpicenter();   // источник волн всё равно может ехать за человеком (скелет)
    gpStatus();
    gpHud(now);
    return;
  }
  if (!GP.connected) { GP.connected = true; GP.id = pad.id; gpToast("Геймпад подключён"); }

  const b = i => !!(pad.buttons[i] && pad.buttons[i].pressed);
  const v = i => (pad.buttons[i] ? pad.buttons[i].value : 0);
  const edge = i => b(i) && !GP.prev[i];
  const ax = i => { const a = pad.axes[i] || 0; return Math.abs(a) < GP_DEAD ? 0 : (a - Math.sign(a) * GP_DEAD) / (1 - GP_DEAD); };
  const lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
  const lt = v(B_LT), rt = v(B_RT);

  // любое касание = гость играет
  const touched = pad.buttons.some(x => x.pressed || x.value > 0.08) || lx || ly || rx || ry;
  if (touched) {
    if (!GP.active) { GP.active = true; GP.host = gpSnapshot(); }
    GP.lastInput = now;
  }

  // --- плавные ---
  if (rt > 0.02) { wavePowerNow *= 1 + 2.2 * rt; pulsePowerNow *= 1 + 2.2 * rt; }   // газ
  timeScale = 1 - 0.97 * lt;                                // замедление
  if (lx || ly) {                                           // источник волн
    GP.epOff.x += lx * 900 * dt;
    GP.epOff.y += ly * 900 * dt;
    GP.epOff.x = Math.max(-W / 2, Math.min(W / 2, GP.epOff.x));
    GP.epOff.y = Math.max(-H, Math.min(0, GP.epOff.y));
  }
  gpApplyEpicenter();
  if (Math.hypot(rx, ry) > 0.55) {                          // цвет по кругу палитры
    const t = (Math.atan2(ry, rx) / (Math.PI * 2) + 1) % 1;
    const c = gpPaletteAt(t);
    dotColor = c;
    WAVE_LINES.color = c === GP_PALETTE[0] ? "#FFFFFF" : GP_PALETTE[0];
  }

  // --- кнопки ---
  if (edge(B_A)) {
    const c = gpPersonCenter() || { x: epC.x, y: Math.min(epC.y, H - 40) };
    firePulse(c.x, c.y, 1);
    gpRumble(pad, 0.9, 0.5, 140);
  }
  if (edge(B_X)) { gpSetCheck("Wave Lines", !WAVE_LINES.on); gpToast(WAVE_LINES.on ? "Линии волн: вкл" : "Линии волн: выкл"); }
  if (edge(B_Y)) { gpSetCheck("Kinect Hide Inside", !KINECT.hideInside); gpToast(KINECT.hideInside ? "Силуэт: вырезан из точек" : "Силуэт: точки поверх"); }
  if (edge(B_B)) {
    const s = gpQ('[data-preset="Wave Epicenters"]');
    const order = ["Central", "Sides", "All"];
    gpSetSelect("Wave Epicenters", order[(order.indexOf(s.value) + 1) % order.length]);
    gpToast({ Central: "Волны: из центра", Sides: "Волны: из углов", All: "Волны: отовсюду" }[epicenterSelect.value()]);
  }
  if (edge(B_LB)) gpScene(-1);
  if (edge(B_RB)) gpScene(+1);
  if (edge(B_MENU)) { gpReset(); gpToast("Сброс"); }
  if (edge(B_VIEW)) { GP.pinned = !GP.pinned; gpToast(GP.pinned ? "Схема кнопок закреплена" : "Схема кнопок: авто"); }
  // фото: Share или нажатие правого стика — фотобудка: фото в рамке NL (photobooth.js)
  if (edge(B_SHARE) || edge(B_RS)) {
    if (typeof photoBooth === "function") photoBooth();
    else if (typeof takeSnapshot === "function") { takeSnapshot(); gpRumble(pad, 0.3, 0.7, 90); }
  }

  // крестовина с автоповтором при удержании
  const rep = (i, fn) => {
    if (!b(i)) { GP.repeat[i] = 0; return; }
    if (!GP.repeat[i]) { fn(); GP.repeat[i] = now + 380; }
    else if (now >= GP.repeat[i]) { fn(); GP.repeat[i] = now + 90; }
  };
  rep(B_UP, () => { setBPM(targetBPM + 1); gpToast(`Темп ${fmtBPM(targetBPM)} BPM`); });
  rep(B_DOWN, () => { setBPM(targetBPM - 1); gpToast(`Темп ${fmtBPM(targetBPM)} BPM`); });
  rep(B_RIGHT, () => { gpSetRange("Wave Spacing", waveSpacing + 10); gpToast(`Шаг волн ${waveSpacing} px`); });
  rep(B_LEFT, () => { gpSetRange("Wave Spacing", waveSpacing - 10); gpToast(`Шаг волн ${waveSpacing} px`); });

  // вибрация на «раз» такта
  if (GP.rumbleBeat) {
    const bar = Math.floor(beatPos / 4);
    if (bar !== GP.lastBar) { if (GP.lastBar >= 0) gpRumble(pad, 0.35, 0.2, 70); GP.lastBar = bar; }
  }

  // простой — возвращаем хозяйскую сцену
  if (GP.active && GP.idleSec > 0 && now - GP.lastInput > GP.idleSec * 1000) {
    gpReset();
    GP.active = false;
    gpToast("Вернул исходную сцену");
  }

  GP.prev = pad.buttons.map(x => x.pressed);
  gpStatus();
  gpHud(now);
}

// ---------- помощники ----------
function gpQ(s) { return document.querySelector(s); }

function gpSetCheck(key, val) {
  const n = gpQ(`[data-preset="${key}"]`);
  if (n && n.checked !== val) { n.checked = val; n.dispatchEvent(new Event("change", { bubbles: true })); }
}
function gpSetSelect(key, val) {
  const n = gpQ(`[data-preset="${key}"]`);
  if (n && n.value !== val) { n.value = val; n.dispatchEvent(new Event("change", { bubbles: true })); }
}
function gpSetRange(key, val) {
  const n = gpQ(`[data-preset="${key}"]`);
  if (n) { n.value = String(val); n.dispatchEvent(new Event("input", { bubbles: true })); }
}

function gpPaletteAt(t) {
  const n = GP_PALETTE.length, f = t * n, i = Math.floor(f) % n, j = (i + 1) % n, k = f - Math.floor(f);
  const a = hexToRGB(GP_PALETTE[i]), c = hexToRGB(GP_PALETTE[j]);
  const h = x => Math.round(x * 255).toString(16).padStart(2, "0");
  return "#" + [0, 1, 2].map(q => h(a[q] + (c[q] - a[q]) * k)).join("");
}

// центр силуэта по маске Kinect / камеры
function gpPersonCenter() {
  if (!KINECT.enabled || !KINECT.mask || KINECT.personCells < 30) return null;
  let sx = 0, sy = 0, n = 0;
  const cols = KINECT.mCols, m = KINECT.mask;
  for (let i = 0; i < m.length; i++) if (m[i]) { sx += i % cols; sy += (i / cols) | 0; n++; }
  if (!n) return null;
  return { x: (sx / n + 0.5) * KINECT.CELL, y: (sy / n + 0.5) * KINECT.CELL };
}

// источник волн: центральный эпицентр смещается стиком
let gpEpMoved = false;
function gpApplyEpicenter() {
  if (typeof epC === "undefined") return;
  const follow = typeof poseFollowTarget === "function" ? poseFollowTarget() : null;
  // «волны от человека»: центр волн плавно едет за телом; иначе — смещение стиком
  const x = follow ? epC.x + (follow.x - epC.x) * 0.25 : W / 2 + GP.epOff.x;
  const y = follow ? epC.y + (follow.y - epC.y) * 0.25 : H + GP.epOff.y;
  if (Math.abs(epC.x - x) < 0.01 && Math.abs(epC.y - y) < 0.01) return;
  epC.x = x; epC.y = y;
  maxR_C = computeMaxR(epC);
  gpEpMoved = !!follow || GP.epOff.x !== 0 || GP.epOff.y !== 0;
  for (const p of particles) p._kb = undefined;   // кэш углов теней (CPU) — пересчитать
}

function gpSnapshot() {
  return { preset: presetCapture(false), dotColor, lineColor: WAVE_LINES.color };
}

function gpReset() {
  GP.epOff = { x: 0, y: 0 };
  gpApplyEpicenter();
  timeScale = 1;
  PULSES.length = 0;
  if (GP.host) {
    const h = GP.host;
    presetApply(h.preset).then(() => { dotColor = h.dotColor; WAVE_LINES.color = h.lineColor; });
  }
}

function gpScene(dir) {
  let store = {};
  try { store = presetReadStore(); } catch (e) {}
  const names = Object.keys(store).sort((a, b) => a.localeCompare(b, "ru"));
  if (!names.length) { gpToast("Сцен нет — сохрани пресеты, они станут сценами"); return; }
  GP.sceneIdx = (GP.sceneIdx + dir + names.length) % names.length;
  const name = names[GP.sceneIdx];
  presetApply(store[name]);
  gpToast(`Сцена: ${name}`);
}

function gpRumble(pad, strong, weak, ms) {
  try {
    const a = pad.vibrationActuator;
    if (a && a.playEffect) a.playEffect("dual-rumble", { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  } catch (e) {}
}

// ---------- подсказка на экране (не попадает в экспорт) ----------
function gpToast(text) { GP.toast = text; GP.toastT = performance.now(); }

function gpHud(now) {
  if (!GP.hud) return;
  const recent = now - GP.lastInput < 4000 || now - GP.toastT < 2500;
  const show = GP.enabled && (GP.pinned || (GP.connected && recent));
  GP.hud.classList.toggle("on", show);
  if (GP.toastEl) {
    const t = now - GP.toastT < 2500 ? GP.toast : "";
    if (GP.toastEl.textContent !== t) GP.toastEl.textContent = t;
    GP.toastEl.style.opacity = t ? 1 : 0;
  }
}

function gpStatus() {
  if (!GP.statusEl) return;
  const s = !GP.enabled ? "выкл"
    : GP.connected ? `● ${GP.id.replace(/\s*\(.*$/, "") || "геймпад"}${GP.active ? " · гость играет" : ""}`
    : "нажми любую кнопку на геймпаде (окно Dot Waves должно быть активным)";
  if (GP.statusEl.textContent !== s) GP.statusEl.textContent = s;
}

function gpBuildHud() {
  const css = document.createElement("style");
  css.textContent = `
    #gp-hud{position:fixed;left:50%;bottom:22px;transform:translateX(-50%) translateY(12px);z-index:60;pointer-events:none;
      opacity:0;transition:opacity .35s,transform .35s;font:600 12px system-ui,-apple-system,sans-serif;color:#fff;text-align:center}
    #gp-hud.on{opacity:1;transform:translateX(-50%)}
    #gp-hud .toast{font:900 20px 'Arial Black',Arial,sans-serif;letter-spacing:-.5px;margin-bottom:8px;transition:opacity .3s;
      text-shadow:0 2px 12px rgba(0,0,0,.8)}
    #gp-hud .legend{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;max-width:760px;padding:10px 16px;
      background:rgba(10,10,10,.78);border:1px solid #2a2a2a;border-radius:12px;backdrop-filter:blur(8px)}
    #gp-hud .k{display:inline-block;min-width:20px;padding:1px 6px;margin-right:5px;border-radius:5px;background:#F7343D;color:#fff;font-weight:800}
    #gp-hud .k.g{background:#2a2a2a}`;
  document.head.appendChild(css);
  const hud = document.createElement("div");
  hud.id = "gp-hud";
  const k = (key, text, grey) => `<span><span class="k${grey ? " g" : ""}">${key}</span>${text}</span>`;
  hud.innerHTML = `<div class="toast"></div><div class="legend">
    ${k("A", "волна из тебя")}${k("RT", "сила")}${k("LT", "замедлить")}
    ${k("L", "источник волн", 1)}${k("R", "цвет", 1)}${k("LB RB", "сцены", 1)}
    ${k("X", "линии", 1)}${k("Y", "силуэт", 1)}${k("B", "эпицентры", 1)}${k("↑↓", "темп", 1)}${k("←→", "шаг", 1)}${k("☰", "сброс", 1)}${k("R3", "фото")}</div>`;
  document.body.appendChild(hud);
  GP.hud = hud;
  GP.toastEl = hud.querySelector(".toast");
}

// ---------- панель ----------
function buildGamepadUI() {
  section("Gamepad");
  const on = presetTag(createCheckbox(" Gamepad on", GP.enabled).addClass("check").parent(ui), "Gamepad On");
  on.changed(() => { GP.enabled = on.checked(); if (!GP.enabled) { timeScale = 1; } });
  GP.statusEl = createDiv("").parent(ui).style("font-size", "11px").style("opacity", ".8").style("margin", "-4px 0 8px").elt;

  const rum = presetTag(createCheckbox(" Rumble on bar", GP.rumbleBeat).addClass("check").parent(ui), "Gamepad Rumble");
  rum.changed(() => { GP.rumbleBeat = rum.checked(); });

  const { element: idle } = addRow("Idle reset", createSelect());
  [["Off", "0"], ["30 s", "30"], ["45 s", "45"], ["60 s", "60"], ["2 min", "120"]].forEach(([t, v]) => idle.option(t, v));
  idle.selected(String(GP.idleSec));
  idle.changed(() => { GP.idleSec = parseInt(idle.value(), 10); });

  const row = createDiv().addClass("row-flex").parent(ui);
  createButton("Test pulse (W)").parent(row).mousePressed(gpTestPulse);
  createButton("Snapshot (P)").parent(row).mousePressed(() => { if (typeof takeSnapshot === "function") takeSnapshot(); });
  createButton("Show controls").parent(row).mousePressed(() => { GP.pinned = !GP.pinned; });

  if (typeof buildBoothUI === "function") buildBoothUI();
  gpBuildHud();
  window.addEventListener("gamepadconnected", () => gpToast("Геймпад подключён"));
  window.addEventListener("gamepaddisconnected", () => gpToast("Геймпад отключён"));
  window.addEventListener("keydown", e => {
    const a = document.activeElement;
    const typing = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "range" && a.type !== "checkbox";
    if (!typing && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.code === "KeyW") { e.preventDefault(); gpTestPulse(); }
  });
  gpStatus();
}

// импульс без геймпада (кнопка в панели / клавиша W) — для проверки и для ведущего
function gpTestPulse() {
  const c = gpPersonCenter() || { x: epC.x, y: Math.min(epC.y, H - 40) };
  firePulse(c.x, c.y, 1);
}
