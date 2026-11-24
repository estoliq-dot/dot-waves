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
}

function playerEl() {
  if (PLAYER.el) return PLAYER.el;
  const el = new Audio();
  el.preload = "auto";
  el.crossOrigin = "anonymous";
  el.addEventListener("play", playerSync);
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
  if (AUD.ctx.state === "suspended") await AUD.ctx.resume();
  try { await el.play(); } catch (e) { PLAYER.err = "браузер не дал включить звук — нажми ▶ ещё раз"; }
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
