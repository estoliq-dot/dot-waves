// =====================================================
// ТЕЛЕФОНЫ — проектор отдаёт картинку и пульт на телефоны гостей (remote.html)
// Связь: ws://localhost:<порт>/ws?role=stage → tools/dwhub.py → телефоны в той же Wi‑Fi.
//   • превью: кадр холста JPEG ~8 раз в секунду, только пока кто-то смотрит;
//   • фото: телефон просит → полный кадр с рамкой NL сохраняется в NAMELESS 4x4/Dot Waves
//     и уходит на телефон (сохранить — долгим нажатием на фото);
//   • пульт: только после PIN (его проверяет сервер). Меняет те же контролы, что панель справа.
// Работает только в локальном инструменте (приложение Dot Waves), не на сайте.
// =====================================================

const REMOTE = {
  on: true, ws: null, connected: false,
  pin: "", url: "", urlHost: "",
  viewers: 0, ctl: 0,
  fps: 8, previewW: 540, quality: 0.62,
  busy: false, frameT: 0,
  stateTimer: 0, lastState: "",
  cv: null, ctx: null,
  ui: {}
};

// раздел «Kinect / Live» на пульте; третье поле — показывать только для этого источника
const REMOTE_LIVE = [
  ["Live Source", "Источник"],
  ["Near", "Ближняя граница", "kinect"],
  ["Far", "Дальняя граница", "kinect"],
  ["Kinect Tilt", "Наклон Kinect", "kinect"],
  ["Webcam Sensitivity", "Чувствительность камеры", "webcam"],
  ["Kinect Zoom", "Масштаб кадра"],
  ["Kinect Offset X", "Сдвиг X"],
  ["Kinect Offset Y", "Сдвиг Y"],
  ["Smoothing", "Сглаживание"],
  ["Kinect Mirror", "Зеркально"],
  ["Kinect Hide Inside", "Прятать точки внутри людей"],
  ["Pose On", "Скелет (7 точек)"],
  ["Pose Follow", "Волны идут от человека"],
  ["Pose Draw", "Рисовать скелет"],
  ["Gesture sensitivity", "Чувствительность к жестам"]
];

// что видно на пульте: ключ контрола (data-preset) → подпись
const REMOTE_CONTROLS = [
  ["Wave Power", "Сила волн"],
  ["Wave Spacing", "Шаг волн"],
  ["Music BPM", "Темп, BPM"],
  ["Beat Sync", "Волн на долю"],
  ["Wave Epicenters", "Откуда идут волны"],
  ["Wave Lines", "Линии волн"],
  ["Particle Size", "Размер точек"],
  ["Mic Amount", "Сила реакции на звук"],
  ["Mic Wave Speed", "Скорость волны от звука"]
];

function remoteLocal() { return dwHas("guests") && /^(localhost|127\.0\.0\.1)$/.test(location.hostname); }

function remoteConnect() {
  if (!REMOTE.on || !remoteLocal() || REMOTE.ws) return;
  let ws;
  try { ws = new WebSocket(`ws://${location.host}/ws?role=stage`); } catch (e) { return remoteRetry(); }
  ws.binaryType = "arraybuffer";
  REMOTE.ws = ws;
  ws.onopen = () => { REMOTE.connected = true; remoteStateNow(); remoteUI(); };
  ws.onmessage = e => { if (typeof e.data === "string") remoteMessage(JSON.parse(e.data)); };
  ws.onclose = () => {
    REMOTE.ws = null; REMOTE.connected = false; REMOTE.viewers = REMOTE.ctl = 0;
    remoteUI();
    remoteRetry();
  };
  ws.onerror = () => {};
}
function remoteRetry() { setTimeout(remoteConnect, 2000); }
function remoteSend(obj) { if (REMOTE.ws && REMOTE.ws.readyState === 1) REMOTE.ws.send(JSON.stringify(obj)); }

function remoteMessage(m) {
  if (m.t === "hello") {
    REMOTE.pin = m.pin; REMOTE.url = m.url || ""; REMOTE.urlHost = m.url_host || "";
    remoteUI(true);
  } else if (m.t === "viewers") {
    REMOTE.viewers = m.n; REMOTE.ctl = m.ctl;
    remoteUI();
  } else if (m.t === "photo") {
    remotePhoto(m.from);
  } else if (m.t === "set") {
    remoteSet(m.key, m.value);
  } else if (m.t === "act") {
    remoteAct(m.name, m.arg);
  }
}

// ---------- команды с пульта ----------
function remoteSet(key, value) {
  if (!REMOTE_CONTROLS.some(([k]) => k === key) && !REMOTE_LIVE.some(([k]) => k === key)) return;
  const n = document.querySelector(`[data-preset="${key}"]`);
  if (!n) return;
  if (n.type === "checkbox") {
    const v = !!value;
    if (n.checked !== v) { n.checked = v; n.dispatchEvent(new Event("change", { bubbles: true })); }
  } else if (n.tagName === "SELECT") {
    if (n.value !== String(value)) { n.value = String(value); n.dispatchEvent(new Event("change", { bubbles: true })); }
  } else {
    n.value = String(value);
    n.dispatchEvent(new Event("input", { bubbles: true }));
  }
  remoteStateSoon();
}

function remoteAct(name, arg) {
  switch (name) {
    case "pulse": if (typeof gpTestPulse === "function") gpTestPulse(); break;
    case "tap": if (typeof tapTempo === "function") tapTempo(); break;
    case "color": {
      const hex = String(arg || "");
      if (!/^#[0-9a-f]{6}$/i.test(hex)) break;
      const pick = document.querySelector('[data-preset="Dot Picker"]');
      if (pick) { pick.value = hex; pick.dispatchEvent(new Event("input", { bubbles: true })); }
      else dotColor = hex;
      break;
    }
    case "scene": {
      const store = typeof presetReadStore === "function" ? presetReadStore() : {};
      if (store[arg]) { presetApply(store[arg]); remoteToast(`Сцена: ${arg}`); }
      break;
    }
    case "live": {                                  // люди = препятствия: вкл / выкл
      const n = KINECT.onEl;
      if (n && n.checked !== !!arg) { n.checked = !!arg; n.dispatchEvent(new Event("change", { bubbles: true })); }
      break;
    }
    case "bg":                                      // снять фон пустой сцены
      if (KINECT.source === "kinect") kinectStartCalib(); else if (typeof webcamStartCalib === "function") webcamStartCalib();
      remoteToast("Снимаю фон — уйди из кадра");
      break;
    case "bgClear": KINECT.bg = null; if (typeof CAM !== "undefined") CAM.bg = null; kinectStatus(); break;
    case "monitor": if (typeof monToggle === "function") monToggle(); break;
    case "play": playerToggle(); break;
    case "next": playerNext(); break;
    case "prev": playerPrev(); break;
    case "track": playerPlay(parseInt(arg, 10)); break;
    case "vol": {
      playerSetVol(+arg);
      if (PLAYER.ui.vol) { PLAYER.ui.vol.value = String(Math.round(PLAYER.vol * 100)); PLAYER.ui.volLabel.textContent = `${Math.round(PLAYER.vol * 100)}%`; }
      break;
    }
  }
  remoteStateSoon();
}

function remoteToast(text) {
  if (typeof gpToast === "function") gpToast(text);
  remoteSend({ t: "toast", text });
}

// ---------- состояние пульта ----------
function remoteControls(list) {
  const controls = [];
  for (const [key, label, only] of list) {
    const n = document.querySelector(`[data-preset="${key}"]`);
    if (!n) continue;
    if (n.type === "checkbox") controls.push({ key, label, only, type: "check", value: n.checked });
    else if (n.tagName === "SELECT") {
      controls.push({ key, label, only, type: "select", value: n.value, options: [...n.options].map(o => [o.value, o.textContent]) });
    } else if (n.type === "range") {
      const row = n.closest(".row");
      const shown = row && row.querySelector(".label-value span");
      controls.push({ key, label, only, type: "range", value: +n.value, min: +n.min, max: +n.max, step: +n.step || 1,
        shown: shown ? shown.textContent : "" });
    }
  }
  return controls;
}

function remoteLiveState() {
  if (typeof KINECT === "undefined") return null;
  const st = typeof kinectStatusEl !== "undefined" && kinectStatusEl ? kinectStatusEl.elt.textContent : "";
  return {
    on: KINECT.enabled,
    source: KINECT.source,
    status: KINECT.enabled ? `${st}${KINECT.fps ? ` · ${KINECT.fps} к/с` : ""}${KINECT.personCells > 0 ? " · люди в кадре" : ""}` : "выкл",
    monitor: typeof MON !== "undefined" ? !!MON.on : false,
    controls: remoteControls(REMOTE_LIVE)
  };
}

function remoteState() {
  const controls = remoteControls(REMOTE_CONTROLS);
  let scenes = [];
  try { scenes = Object.keys(presetReadStore()).sort((a, b) => a.localeCompare(b, "ru")); } catch (e) {}
  return {
    t: "state", controls, scenes,
    palette: typeof GP_PALETTE !== "undefined" ? GP_PALETTE : [], color: dotColor,
    bpm: targetBPM,
    player: typeof playerState === "function" ? playerState() : null,
    live: remoteLiveState(),
    aspect: W / H
  };
}

function remoteStateNow() {
  clearTimeout(REMOTE.stateTimer);
  if (!REMOTE.connected) return;
  const s = JSON.stringify(remoteState());
  if (s === REMOTE.lastState) return;
  REMOTE.lastState = s;
  REMOTE.ws.send(s);
}
function remoteStateSoon() {
  clearTimeout(REMOTE.stateTimer);
  REMOTE.stateTimer = setTimeout(remoteStateNow, 120);
}

// ---------- превью и фото ----------
function remoteCanvas() { return document.querySelector("#canvas-wrap canvas.p5Canvas"); }

async function remoteFrame() {
  if (!REMOTE.connected || !REMOTE.viewers || REMOTE.busy || document.hidden) return;
  if (REMOTE.ws.bufferedAmount > 400000) return;          // сеть не успевает — пропускаем кадр
  const src = remoteCanvas();
  if (!src || !src.width) return;
  REMOTE.busy = true;
  try {
    const w = Math.min(REMOTE.previewW, src.width), h = Math.round(src.height * w / src.width);
    if (!REMOTE.cv) { REMOTE.cv = document.createElement("canvas"); REMOTE.ctx = REMOTE.cv.getContext("2d"); }
    if (REMOTE.cv.width !== w || REMOTE.cv.height !== h) { REMOTE.cv.width = w; REMOTE.cv.height = h; }
    const c = REMOTE.ctx;
    c.fillStyle = bgColor === "transparent" ? "#0F0F0F" : bgColor;
    c.fillRect(0, 0, w, h);
    c.drawImage(src, 0, 0, w, h);
    const blob = await new Promise(r => REMOTE.cv.toBlob(r, "image/jpeg", REMOTE.quality));
    if (blob && REMOTE.connected) REMOTE.ws.send(await blob.arrayBuffer());
  } catch (e) {}
  REMOTE.busy = false;
}

// полный кадр + рамка NL (как фотобудка) → сервер → телефону
async function remotePhoto(to) {
  const src = remoteCanvas();
  if (!src) return remoteSend({ t: "photo", to, err: "нет кадра" });
  try {
    await new Promise(r => setTimeout(r, 0));             // дождаться конца текущего кадра
    const cv = document.createElement("canvas");
    cv.width = src.width; cv.height = src.height;
    const c = cv.getContext("2d");
    c.fillStyle = bgColor === "transparent" ? "#0F0F0F" : bgColor;
    c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(src, 0, 0);
    if (typeof BOOTH !== "undefined" && BOOTH.frame && typeof boothFrame === "function") boothFrame(c, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.92));
    const r = await fetch("/photo", { method: "POST", body: blob, headers: { "Content-Type": "image/jpeg" } });
    const j = await r.json();
    if (!j.ok) throw new Error("сервер");
    remoteSend({ t: "photo", to, url: j.url });
    remoteToast("📱 Фото ушло на телефон");
  } catch (e) {
    remoteSend({ t: "photo", to, err: "не получилось снять фото" });
  }
}

// ---------- панель: QR, ссылка, PIN ----------
function remoteUI(redrawQR) {
  const u = REMOTE.ui;
  if (!u.status) return;
  const s = !remoteLocal() ? "только в приложении Dot Waves (не на сайте)"
    : !REMOTE.on ? "выкл"
    : !REMOTE.connected ? "нет связи с сервером…"
    : `● смотрят: ${REMOTE.viewers}` + (REMOTE.ctl ? ` · с пультом: ${REMOTE.ctl}` : "");
  if (u.status.textContent !== s) u.status.textContent = s;
  u.pin.textContent = REMOTE.connected ? REMOTE.pin : "—";
  u.link.textContent = REMOTE.url || "нет Wi‑Fi — телефоны не подключатся";
  u.link.title = REMOTE.urlHost ? `или ${REMOTE.urlHost}` : "";
  if (redrawQR) remoteQR(u.qr, REMOTE.url);
}

// ---------- QR в стиле Dot Waves ----------
// Модули — круглые точки (как поле точек), светлые на графите; «глаза» скруглённые, центр — красный NL.
// Светлое на тёмном читают камеры iPhone и Android; поле вокруг (3 модуля) — тот же графит.
const QR_STYLE = { bg: "#0F0F0F", dot: "#FFFFFF", eye: "#FFFFFF", eyeCore: "#F7343D", quiet: 3, r: 0.43 };

function remoteQRSvg(url, st = QR_STYLE) {
  const q = qrcode(0, "Q");                    // запас по ошибкам: точки меньше квадратов
  q.addData(url);
  q.make();
  const n = q.getModuleCount(), m = st.quiet, size = n + m * 2;
  const inEye = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  let dots = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!q.isDark(r, c) || inEye(r, c)) continue;
    dots += `<circle cx="${c + m + 0.5}" cy="${r + m + 0.5}" r="${st.r}"/>`;
  }
  const eye = (r0, c0) => {
    const x = c0 + m, y = r0 + m;
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.7" fill="none" stroke="${st.eye}" stroke-width="1"/>` +
      `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.9" fill="${st.eyeCore}"/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="geometricPrecision" style="display:block;width:100%;height:auto">` +
    `<rect width="${size}" height="${size}" fill="${st.bg}"/>` +
    `<g fill="${st.dot}">${dots}</g>${eye(0, 0)}${eye(0, n - 7)}${eye(n - 7, 0)}</svg>`;
}

function remoteQR(box, url) {
  box.innerHTML = "";
  if (!url) return;
  if (typeof qrcode !== "function") { box.textContent = "QR не загрузился (нет интернета) — вбей ссылку руками"; return; }
  box.innerHTML = remoteQRSvg(url);
}

// логотип NL красным (те же контуры, что в рамке фотобудки)
function remoteLogoSvg() {
  return `<svg class="nl" xmlns="http://www.w3.org/2000/svg" style="display:block;height:100%;width:auto;overflow:visible">` +
    `<g fill="${NL_RED}">${NL_LOGO_PATHS.map(d => `<path d="${d}"/>`).join("")}</g></svg>`;
}

// QR крупно на холсте — чтобы гости отсканировали с экрана проектора. Плашки как на постерах NAMELESS.
function remoteShowBigQR(on) {
  let el = document.getElementById("remote-bigqr");
  if (!on) { if (el) el.remove(); return; }
  if (!REMOTE.url) return;
  if (!document.getElementById("remote-bigqr-css")) {
    const css = document.createElement("style");
    css.id = "remote-bigqr-css";
    css.textContent = `
      #remote-bigqr{position:fixed;right:28px;bottom:28px;z-index:70;width:236px;background:#0F0F0F;padding:16px 16px 14px;
        cursor:pointer;box-shadow:0 12px 40px rgba(0,0,0,.45)}
      #remote-bigqr .top{display:flex;align-items:center;justify-content:space-between;height:22px;margin-bottom:12px}
      #remote-bigqr .tag{font:900 10px 'Arial Black',Arial,sans-serif;letter-spacing:-.07em;color:#fff;opacity:.55;
        display:inline-block;transform:scaleX(1.5);transform-origin:right;white-space:nowrap}
      #remote-bigqr .cap{margin-top:12px;overflow:hidden}
      #remote-bigqr .cap b{display:block;width:66.7%;transform:scaleX(1.5);transform-origin:left;white-space:nowrap;
        font:900 19px/1.05 'Arial Black',Arial,sans-serif;letter-spacing:-.07em;color:#fff;text-transform:uppercase}
      #remote-bigqr .cap span{display:block;width:66.7%;transform:scaleX(1.5);transform-origin:left;white-space:nowrap;
        margin-top:6px;font:900 9px 'Arial Black',Arial,sans-serif;letter-spacing:-.05em;color:#fff;opacity:.5;text-transform:uppercase}
      #remote-bigqr .cap span i{font-style:normal;color:${NL_RED};opacity:1}`;
    document.head.appendChild(css);
  }
  if (!el) {
    el = document.createElement("div");
    el.id = "remote-bigqr";
    el.title = "клик — спрятать";
    el.addEventListener("click", () => { remoteShowBigQR(false); if (REMOTE.ui.big) REMOTE.ui.big.checked = false; });
    document.body.appendChild(el);
  }
  el.innerHTML = `<div class="top">${remoteLogoSvg()}<span class="tag">DOT WAVES</span></div>
    <div class="qr"></div>
    <div class="cap"><b>Смотри и снимай</b><span><i>●</i> Wi‑Fi этого места · наведи камеру</span></div>`;
  remoteQR(el.querySelector(".qr"), REMOTE.url);
  // растянутый шрифт (×1.5): строку уменьшаем, пока не влезет в ширину плашки
  el.querySelectorAll(".cap b, .cap span").forEach(line => {
    const avail = line.parentElement.clientWidth / 1.5;
    let fs = parseFloat(getComputedStyle(line).fontSize);
    for (let i = 0; i < 20 && line.scrollWidth > avail + 0.5; i++) { fs *= Math.max(0.8, avail / line.scrollWidth); line.style.fontSize = fs.toFixed(2) + "px"; }
  });
  // логотип: viewBox по реальным границам контуров
  const nl = el.querySelector("svg.nl");
  try { const b = nl.getBBox(); nl.setAttribute("viewBox", `${b.x} ${b.y} ${b.width} ${b.height}`); } catch (e) {}
}

function buildRemoteUI() {
  if (!remoteLocal()) return;   // на сайте телефонам не к чему подключаться — раздела нет
  section("Phones (телефоны гостей)");
  const u = REMOTE.ui;
  const on = presetTag(createCheckbox(" Phones on (картинка и фото на телефон)", REMOTE.on).addClass("check").parent(ui), "Phones On");
  on.changed(() => {
    REMOTE.on = on.checked();
    if (REMOTE.on) remoteConnect(); else if (REMOTE.ws) REMOTE.ws.close();
    remoteUI();
  });
  u.status = createDiv("").parent(ui).style("font-size", "11px").style("opacity", ".8").style("margin", "-4px 0 8px").elt;

  const box = createDiv("").addClass("row").parent(ui).style("display", "flex").style("gap", "10px").style("align-items", "center");
  u.qr = createDiv("").parent(box).style("flex", "0 0 112px").elt;
  const info = createDiv("").parent(box).style("flex", "1").style("font-size", "12px").style("line-height", "1.5").elt;
  info.innerHTML = `<div style="opacity:.7">Ссылка для телефона</div><div class="rm-link" style="font-weight:700;word-break:break-all"></div>
    <div style="opacity:.7;margin-top:6px">PIN пульта (только тебе)</div><div class="rm-pin" style="font:900 22px 'Arial Black',Arial,sans-serif;letter-spacing:3px"></div>`;
  u.link = info.querySelector(".rm-link");
  u.pin = info.querySelector(".rm-pin");

  const btnRow = createDiv("").addClass("row").parent(ui).style("display", "flex").style("gap", "6px");
  createButton("New PIN").parent(btnRow).mousePressed(() => remoteSend({ t: "newpin" }));
  const big = createCheckbox(" Big QR on screen", false).addClass("check").parent(ui);
  u.big = big.elt.querySelector("input");
  big.changed(() => remoteShowBigQR(big.checked()));

  createDiv(`<div class="hint"><b>📱 Телефоны:</b> гость наводит камеру на QR (телефон и этот Мак — в одной Wi‑Fi) →
    видит картинку с проектора и жмёт «Фото» — кадр с рамкой NL приходит на телефон (сохранить — долгим нажатием),
    копия ложится в NAMELESS 4x4/Dot Waves. Пульт (волны, темп, цвет, сцены, плеер) — после ввода PIN; PIN знаешь только ты,
    «New PIN» — выкинуть всех с пульта. Если не открывается: Wi‑Fi места может не пускать устройства друг к другу —
    раздай интернет с телефона и подключи к нему Мак. macOS может спросить «разрешить входящие подключения для python3» — разреши.</div>`).parent(ui);

  remoteUI();
  remoteConnect();
  setInterval(remoteFrame, 1000 / REMOTE.fps);
  setInterval(remoteStateNow, 2000);                       // темп с Tap / геймпада, сцены и т.п.
  document.addEventListener("input", remoteStateSoon, true);
  document.addEventListener("change", remoteStateSoon, true);
}
