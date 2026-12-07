// =====================================================
// PLAYER — плеер треков; волны реагируют прямо на его звук (без микрофона)
// Плейлист: tracks.json — локально его отдаёт tools/serve.py из папки tracks/ (или NAMELESS 4x4/audio),
// на сайте — файл, который кладёт сборка. Звук: <audio> → Web Audio → динамики + анализатор audio.js.
// С телефона (пульт): пауза / следующий / предыдущий / выбор трека.
// =====================================================

const PLAYER = {
  list: [], idx: -1, el: null, node: null, gain: null,
  waves: true,        // волны от плеера
  autoNext: true,     // по окончании — следующий
  shuffle: false,
  vol: 0.9,
  err: "",
  ui: {}
};

async function playerLoad() {
  try {
    const r = await fetch("tracks.json", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    PLAYER.list = j.tracks || [];
    PLAYER.dir = j.dir || "";
  } catch (e) {
    PLAYER.list = [];
  }
  playerFillSelect();
  playerUI();
  if (typeof remoteStateSoon === "function") remoteStateSoon();
  playerIntro();
}

function playerEl() {
  if (PLAYER.el) return PLAYER.el;
  const el = new Audio();
  el.preload = "auto";
  el.crossOrigin = "anonymous";
  el.addEventListener("play", playerSync);
  el.addEventListener("playing", playerBeatStart);
  el.addEventListener("pause", playerSync);
  el.addEventListener("ended", () => { if (PLAYER.autoNext) playerNext(); else playerSync(); });
  el.addEventListener("timeupdate", playerTimeUI);
  el.addEventListener("loadedmetadata", playerTimeUI);
  el.addEventListener("error", () => { PLAYER.err = "не открылся трек"; playerSync(); });
  PLAYER.el = el;
  return el;
}

// звук плеера → динамики, и (если «волны от плеера») → анализатор волн
function playerRoute() {
  const ctx = audioEnsure();
  if (!PLAYER.node) {
    PLAYER.node = ctx.createMediaElementSource(playerEl());
    PLAYER.gain = ctx.createGain();
    PLAYER.node.connect(PLAYER.gain);
    PLAYER.gain.connect(ctx.destination);
    PLAYER.waveLink = false;
  }
  PLAYER.gain.gain.value = PLAYER.vol;
  // анализатор слушает до громкости: тише в зале — волны те же
  if (PLAYER.waves && !PLAYER.waveLink) { PLAYER.node.connect(AUD.analyser); PLAYER.waveLink = true; }
  if (!PLAYER.waves && PLAYER.waveLink) { PLAYER.node.disconnect(AUD.analyser); PLAYER.waveLink = false; }
}

function playerPlaying() { return !!(PLAYER.el && !PLAYER.el.paused && !PLAYER.el.ended); }

function playerSync() {
  const on = playerPlaying() && PLAYER.waves;
  if (AUD.player !== on) { AUD.player = on; audioRecalcOn(); }
  playerUI();
  if (typeof remoteStateSoon === "function") remoteStateSoon();
}

async function playerPlay(i) {
  if (!PLAYER.list.length) return;
  const el = playerEl();
  if (i != null && i !== PLAYER.idx) {
    PLAYER.idx = (i + PLAYER.list.length) % PLAYER.list.length;
    el.src = PLAYER.list[PLAYER.idx].url;
  } else if (PLAYER.idx < 0) {
    PLAYER.idx = 0;
    el.src = PLAYER.list[0].url;
  }
  PLAYER.err = "";
  playerRoute();
  // play() и resume() — сразу, в том же касании: любой await перед ними iPhone считает автозапуском и не даёт звук
  const pr = el.play();
  if (AUD.ctx.state === "suspended") AUD.ctx.resume();
  try { await pr; } catch (e) { PLAYER.err = "браузер не дал включить звук — нажми ▶ ещё раз"; }
  playerSync();
}

function playerPause() { if (PLAYER.el) PLAYER.el.pause(); }
function playerToggle() { playerPlaying() ? playerPause() : playerPlay(); }
function playerNext() {
  if (!PLAYER.list.length) return;
  let i = PLAYER.idx + 1;
  if (PLAYER.shuffle && PLAYER.list.length > 1) { do { i = Math.floor(Math.random() * PLAYER.list.length); } while (i === PLAYER.idx); }
  playerPlay(i);
}
function playerPrev() {
  if (!PLAYER.list.length) return;
  // как в обычных плеерах: дальше 3 с от начала — в начало трека
  if (PLAYER.el && PLAYER.el.currentTime > 3) { PLAYER.el.currentTime = 0; return; }
  playerPlay(PLAYER.idx - 1);
}
function playerSetVol(v) { PLAYER.vol = Math.max(0, Math.min(1, v)); if (PLAYER.gain) PLAYER.gain.gain.value = PLAYER.vol; playerUI(); }

// для пульта на телефоне
function playerState() {
  const t = PLAYER.list[PLAYER.idx];
  return {
    tracks: PLAYER.list.map(x => x.title),
    idx: PLAYER.idx, title: t ? t.title : "", playing: playerPlaying(), vol: PLAYER.vol, waves: PLAYER.waves
  };
}

// ---------- панель ----------
const fmtTime = s => !isFinite(s) ? "0:00" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function playerFillSelect() {
  const sel = PLAYER.ui.sel;
  if (!sel) return;
  sel.innerHTML = "";
  if (!PLAYER.list.length) sel.add(new Option("нет треков — положи mp3 в папку tracks/", ""));
  PLAYER.list.forEach((t, i) => sel.add(new Option(`${i + 1}. ${t.title}`, String(i))));
  if (PLAYER.idx >= 0) sel.value = String(PLAYER.idx);
}

function playerUI() {
  const u = PLAYER.ui;
  playerChipsUI();
  if (!u.play) return;
  u.play.textContent = playerPlaying() ? "⏸" : "▶";
  if (u.sel && PLAYER.idx >= 0 && u.sel.value !== String(PLAYER.idx)) u.sel.value = String(PLAYER.idx);
  const t = PLAYER.list[PLAYER.idx];
  const s = PLAYER.err ? PLAYER.err
    : !PLAYER.list.length ? "треков нет: папка tracks/ в проекте или NAMELESS 4x4/audio"
    : t ? `${playerPlaying() ? "▶" : "⏸"} ${t.title}` : `${PLAYER.list.length} треков`;
  if (u.status.textContent !== s) u.status.textContent = s;
}

function playerTimeUI() {
  const u = PLAYER.ui, el = PLAYER.el;
  if (!u.seek || !el) return;
  const d = el.duration || 0;
  if (!u.seeking) u.seek.value = d ? String(Math.round(el.currentTime / d * 1000)) : "0";
  u.time.textContent = `${fmtTime(el.currentTime)} / ${fmtTime(d)}`;
}

function buildPlayerUI() {
  section("Player (треки)");
  const u = PLAYER.ui;

  u.status = createDiv("…").parent(ui).style("font-size", "12px").style("margin", "0 0 6px").style("white-space", "nowrap")
    .style("overflow", "hidden").style("text-overflow", "ellipsis").elt;

  const row = createDiv("").addClass("row").parent(ui).style("display", "flex").style("gap", "6px");
  createButton("⏮").parent(row).style("flex", "0 0 44px").mousePressed(playerPrev);
  u.play = createButton("▶").parent(row).style("flex", "1").mousePressed(playerToggle).elt;
  createButton("⏭").parent(row).style("flex", "0 0 44px").mousePressed(playerNext);

  const seekRow = createDiv("").addClass("row").parent(ui).style("display", "flex").style("gap", "8px").style("align-items", "center");
  u.seek = createSlider(0, 1000, 0, 1).parent(seekRow).style("flex", "1").elt;
  u.time = createSpan("0:00 / 0:00").parent(seekRow).style("font-size", "11px").style("opacity", ".8").style("min-width", "78px").elt;
  u.seek.addEventListener("pointerdown", () => { u.seeking = true; });
  u.seek.addEventListener("change", () => {
    u.seeking = false;
    const el = PLAYER.el;
    if (el && el.duration) el.currentTime = (+u.seek.value / 1000) * el.duration;
  });

  const { element: sel } = addRow("Track", createSelect());
  u.sel = sel.elt;
  sel.changed(() => { if (sel.value() !== "") playerPlay(parseInt(sel.value(), 10)); });

  const vol = addRow("Player Volume", createSlider(0, 100, PLAYER.vol * 100, 1), true);
  vol.valueSpan.html(`${Math.round(PLAYER.vol * 100)}%`);
  vol.element.input(() => { playerSetVol(vol.element.value() / 100); vol.valueSpan.html(`${vol.element.value()}%`); });
  u.vol = vol.element.elt; u.volLabel = vol.valueSpan.elt;

  const waves = presetTag(createCheckbox(" Waves from player (волны от плеера)", PLAYER.waves).addClass("check").parent(ui), "Player Waves");
  waves.changed(() => { PLAYER.waves = waves.checked(); if (PLAYER.node) playerRoute(); playerSync(); });
  const auto = presetTag(createCheckbox(" Auto next", PLAYER.autoNext).addClass("check").parent(ui), "Player Auto Next");
  auto.changed(() => { PLAYER.autoNext = auto.checked(); });
  const shuf = presetTag(createCheckbox(" Shuffle", PLAYER.shuffle).addClass("check").parent(ui), "Player Shuffle");
  shuf.changed(() => { PLAYER.shuffle = shuf.checked(); });

  createDiv(`<div class="hint"><b>🎵 Плеер:</b> треки — из папки <b>tracks/</b> в проекте (или <b>NAMELESS 4x4/audio</b>).
    Волны реагируют прямо на звук трека — микрофон не нужен; настройки реакции — в «Реакция на звук»
    (сила, чувствительность, «волна улетает от центра»). Громкость плеера на волны не влияет.</div>`).parent(ui);

  playerLoad();
}

// ---------- кнопка плеера в верхней строке (чипы рядом с «Камера / Звук») ----------
function playerChips() {
  const mk = (cls, title) => { const c = document.createElement("span"); c.className = "chip pm " + cls; c.title = title; return c; };
  const play = mk("pm-play", "Плеер: пауза / играть"), next = mk("pm-next", "Следующий трек");
  next.textContent = "⏭";
  play.addEventListener("click", playerToggle);
  next.addEventListener("click", playerNext);
  PLAYER.chips = { play, next };
  playerChipsUI();
  return [play, next];
}

function playerChipsUI() {
  const c = PLAYER.chips;
  if (!c) return;
  const has = PLAYER.list.length > 0;
  c.play.hidden = c.next.hidden = !has;
  if (!has) return;
  const t = PLAYER.list[PLAYER.idx];
  const on = playerPlaying();
  c.play.className = "chip pm pm-play" + (on ? " on" : "");
  const label = `${on ? "⏸" : "▶"} ${t ? t.title : "Музыка"}`;
  if (c.play.textContent !== label) c.play.textContent = label;
}

// ---------- вход на сайт: музыка сразу ----------
// Браузеры не дают сайту включить звук до первого касания. Пробуем сразу; не вышло —
// фирменная заставка поверх живых волн: первое касание / клик / клавиша запускает трек.
// Только в публичном демо: в приложении на Маке музыкой рулит диджей, а полная (закрытая) версия —
// рабочий инструмент для постеров, там ни заставки, ни музыки сами по себе.
const dwShowcase = () => !!window.DW_DEMO;   // объект из js/demo.js — он есть только в демо

function playerIntro() {
  if (document.readyState !== "complete") { window.addEventListener("load", playerIntro, { once: true }); return; }
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || !dwShowcase() || !PLAYER.list.length || PLAYER.introDone) return;
  PLAYER.introDone = true;
  const first = Math.floor(Math.random() * PLAYER.list.length);
  const el = playerEl();
  PLAYER.idx = first;
  el.src = PLAYER.list[first].url;
  el.play().then(() => { playerRoute(); playerSync(); }).catch(() => { el.pause(); playerIntroShow(); });
}

function playerIntroShow() {
  const touch = matchMedia("(pointer: coarse)").matches;
  const css = document.createElement("style");
  css.textContent = `
    #dw-intro{position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
      background:radial-gradient(ellipse at 50% 55%,rgba(15,15,15,.25),rgba(15,15,15,.82) 70%);cursor:pointer;
      -webkit-user-select:none;user-select:none;transition:opacity .45s ease}
    #dw-intro.out{opacity:0;pointer-events:none}
    #dw-intro svg.nl{height:34px;width:auto;color:#F7343D}
    #dw-intro .t{font:900 15px 'Arial Black',Arial,sans-serif;letter-spacing:-.07em;color:#fff;transform:scaleX(1.5);opacity:.85}
    #dw-intro .go{width:92px;height:92px;border-radius:50%;border:2px solid #fff;display:flex;align-items:center;justify-content:center;
      font-size:30px;color:#fff;padding-left:6px;box-sizing:border-box;position:relative}
    #dw-intro .go::before,#dw-intro .go::after{content:"";position:absolute;inset:-2px;border-radius:50%;border:2px solid #F7343D;
      animation:dwRing 2.4s ease-out infinite;opacity:0}
    #dw-intro .go::after{animation-delay:1.2s}
    @keyframes dwRing{0%{transform:scale(1);opacity:.9}100%{transform:scale(2.4);opacity:0}}
    #dw-intro .s{font:700 15px system-ui,-apple-system,sans-serif;color:#fff;text-align:center}
    #dw-intro .s small{display:block;margin-top:6px;font-weight:500;font-size:12px;opacity:.6}`;
  document.head.appendChild(css);
  const nl = typeof NL_LOGO_PATHS !== "undefined" && NL_LOGO_PATHS.length
    ? `<svg class="nl" viewBox="0 0 1080 194"><g fill="currentColor">${NL_LOGO_PATHS.map(d => `<path d="${d}"/>`).join("")}</g></svg>` : "";
  const box = document.createElement("div");
  box.id = "dw-intro";
  box.innerHTML = `${nl}<div class="t">DOT WAVES</div><div class="go"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M8 5.5v13l10.5-6.5z" fill="#fff"/></svg></div>
    <div class="s">${touch ? "Коснись" : "Кликни"} — включится звук<small>волны играют под музыку${touch ? " · води пальцем по волнам" : ""}</small></div>`;
  document.body.appendChild(box);
  const start = e => {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    window.removeEventListener("keydown", start, true);
    box.classList.add("out");
    setTimeout(() => box.remove(), 500);
    playerPlay();
    if (touch && typeof window.dwSay === "function") setTimeout(() => window.dwSay("Проведи пальцем по волнам"), 900);
  };
  box.addEventListener("click", start, { once: true });
  window.addEventListener("keydown", start, true);
}

// ---------- волны в такт треку ----------
// При запуске трека анализируем сам файл (первые ~2 МБ ≈ минута музыки): низкие частоты → огибающая →
// автокорреляция даёт BPM, сетка долей — момент сильной доли. Ставим темп волнам и выравниваем фазу
// по текущей позиции трека. Не зависит от FPS. Только на сайте и при ручном темпе
// (в приложении на сете темпом рулит диджей: Tap / MIDI Clock).
const BEAT = { cache: {}, busy: {} };

function playerBeatStart() {
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  if (typeof TEMPO !== "undefined" && TEMPO.source !== "manual") return;
  const idx = PLAYER.idx, t = PLAYER.list[idx];
  if (!t) return;
  if (BEAT.cache[t.url]) return playerBeatApply(BEAT.cache[t.url], idx);
  if (BEAT.busy[t.url]) return;
  BEAT.busy[t.url] = true;
  playerBeatAnalyze(t.url).then(r => {
    BEAT.busy[t.url] = false;
    if (!r) return;
    BEAT.cache[t.url] = r;
    if (PLAYER.idx === idx && playerPlaying()) playerBeatApply(r, idx);
  }).catch(() => { BEAT.busy[t.url] = false; });
}

async function playerBeatAnalyze(url) {
  const res = await fetch(url, { headers: { Range: "bytes=0-2400000" } });
  const raw = await res.arrayBuffer();
  const ctx = audioEnsure();
  const buf = await new Promise((ok, no) => ctx.decodeAudioData(raw.slice(0), ok, no));
  const sr = buf.sampleRate, len = Math.min(buf.length, sr * 70);
  // низкие частоты (бочка, бас) — через офлайн-фильтр
  const off = new OfflineAudioContext(1, len, sr);
  const src = off.createBufferSource();
  const mono = off.createBuffer(1, len, sr), m = mono.getChannelData(0);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) m[i] += d[i] / buf.numberOfChannels; }
  src.buffer = mono;
  const lp = off.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 160;
  src.connect(lp); lp.connect(off.destination); src.start();
  const low = (await off.startRendering()).getChannelData(0);
  // огибающая 100 раз в секунду и «насколько выросла» (onset)
  const hop = Math.round(sr / 100), n = Math.floor(len / hop);
  const env = new Float32Array(n), on = new Float32Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let j = i * hop, k = j + hop; j < k; j++) e += low[j] * low[j]; env[i] = Math.sqrt(e / hop); }
  for (let i = 1; i < n; i++) on[i] = Math.max(0, env[i] - env[i - 1]);
  // автокорреляция: лаги 80…170 BPM (35…75 кадров), лёгкий приоритет середине
  let bestL = 0, bestV = -1;
  const score = L => { let v = 0; for (let i = L; i < n; i++) v += on[i] * on[i - L]; return v / (n - L); };
  const sc = {};
  for (let L = 35; L <= 75; L++) { sc[L] = score(L); const bpm = 6000 / L, w = 1 - Math.abs(bpm - 125) / 300; if (sc[L] * w > bestV) { bestV = sc[L] * w; bestL = L; } }
  if (!bestL) return null;
  // уточнение между кадрами (парабола по соседям)
  const a = sc[bestL - 1] || sc[bestL], b = sc[bestL], c = sc[bestL + 1] || sc[bestL];
  const shift = (a - 2 * b + c) ? 0.5 * (a - c) / (a - 2 * b + c) : 0;
  const lag = bestL + Math.max(-0.5, Math.min(0.5, shift));
  const bpm = Math.round(6000 / lag * 10) / 10;
  // фаза: сдвиг сетки долей, на который приходится больше всего ударов
  let bestO = 0, bestS = -1;
  for (let o = 0; o < Math.ceil(lag); o++) {
    let sum = 0; for (let t = o; t < n; t += lag) sum += on[Math.round(t)] || 0;
    if (sum > bestS) { bestS = sum; bestO = o; }
  }
  return { bpm, first: bestO / 100 };     // first — время первой доли в треке, с
}

function playerBeatApply(r, idx) {
  if (typeof setBPM === "function") setBPM(r.bpm);
  // фаза по тому, где сейчас трек: сколько долей прошло от первой
  const el = PLAYER.el, beat = 60 / r.bpm;
  const pos = (el.currentTime - r.first) / beat;
  beatPos = Math.floor(beatPos) + (((pos % 1) + 1) % 1);
  if (typeof window.dwSay === "function") window.dwSay(`Волны в такт: ${Math.round(r.bpm)} BPM`);
  if (typeof remoteStateSoon === "function") remoteStateSoon();
}

// Вернулись в приложение (iPhone свернули / заблокировали): звук мог «уснуть» — будим, если трек играет
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !AUD.ctx) return;
  if (AUD.ctx.state !== "running") AUD.ctx.resume().catch(() => {});
});
