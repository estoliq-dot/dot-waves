// =====================================================
// MONITOR — «Линии»: Kinect глазами красных изолиний.
//   Глубина → красные линии, как горизонтали на карте; текут в такт волнам, человек обведён.
//   Плавающее окно поверх страницы: тянуть за заголовок, ⤢ — размер, M или ✕ — скрыть.
//   Только на экране: в экспорт, снимки и проектор не попадает. С веб-камерой — по яркости.
//   (Прежний вариант 2×2 с камерой/глубиной/точками лежит в _archive/monitor_2x2.js.)
// =====================================================

const MON_SIZES = [380, 560, 820];

const MON = {
  on: false,
  size: 1,
  x: null, y: null,                    // позиция окна (null — по умолчанию слева снизу)
  el: null, view: null, btn: null,
  // поле глубины (считается раз на новый кадр Kinect)
  KW: 0, KH: 0, near: null, person: null, gw: 0, gh: 0, grid: null, gridP: null, lastFrame: -1,
  raf: 0, lastDraw: 0
};

// ---------- сохранение раскладки (только удобство, может не работать в приватном окне) ----------
function monLoad() {
  try {
    const s = JSON.parse(localStorage.getItem("dw-monitor") || "null");
    if (!s) return null;
    if (s.size >= 0 && s.size < MON_SIZES.length) MON.size = s.size;
    if (typeof s.x === "number") { MON.x = s.x; MON.y = s.y; }
    return s;
  } catch (e) { return null; }
}
function monSave() {
  try { localStorage.setItem("dw-monitor", JSON.stringify({ size: MON.size, x: MON.x, y: MON.y, on: MON.on })); } catch (e) {}
}

// ---------- окно ----------
function monBuild() {
  if (MON.el) return;
  const css = document.createElement("style");
  css.textContent = `
    #mon{position:fixed;z-index:70;background:#0b0b0b;border:1px solid #2a2a2a;border-radius:10px;
      box-shadow:0 18px 50px rgba(0,0,0,.55);overflow:hidden;user-select:none;font:600 11px system-ui,-apple-system,sans-serif;color:#ddd}
    #mon[hidden]{display:none}
    body.show #mon{display:none!important}
    #mon .bar{display:flex;align-items:center;gap:6px;padding:6px 8px;cursor:grab;background:#151515;border-bottom:1px solid #222}
    #mon .bar:active{cursor:grabbing}
    #mon .bar b{font:900 11px 'Arial Black',Arial,sans-serif;letter-spacing:-.2px;flex:1;color:#fff}
    #mon .bar b::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:#F7343D;margin-right:7px;vertical-align:0}
    #mon .bar .st{opacity:.6;font-weight:500}
    #mon .bar button{all:unset;cursor:pointer;width:22px;height:22px;text-align:center;line-height:22px;border-radius:5px;color:#bbb;font-size:13px}
    #mon .bar button:hover{background:#2a2a2a;color:#fff}
    #mon .view{position:relative;background:#0F0F0F}
    #mon .view canvas{display:block;width:100%;height:auto}
    #mon .view .msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;
      padding:10px;color:#777;font-size:12px;pointer-events:none}`;
  document.head.appendChild(css);

  const el = document.createElement("div");
  el.id = "mon"; el.hidden = true;
  el.innerHTML = `<div class="bar"><b>Монитор · линии</b><span class="st"></span>
    <button class="sz" title="Размер">⤢</button><button class="x" title="Скрыть (M)">✕</button></div>
    <div class="view"><canvas width="1280" height="960"></canvas><div class="msg"></div></div>`;
  document.body.appendChild(el);
  MON.el = el;
  const cv = el.querySelector("canvas");
  MON.view = { cv, ctx: cv.getContext("2d"), msg: el.querySelector(".msg") };

  el.querySelector(".x").addEventListener("click", () => monToggle(false));
  el.querySelector(".sz").addEventListener("click", () => { MON.size = (MON.size + 1) % MON_SIZES.length; monPlace(); monSave(); });

  // перетаскивание за заголовок
  const bar = el.querySelector(".bar");
  bar.addEventListener("pointerdown", e => {
    if (e.target.tagName === "BUTTON") return;
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    bar.setPointerCapture(e.pointerId);
    const move = ev => { MON.x = ev.clientX - dx; MON.y = ev.clientY - dy; monPlace(); };
    const up = () => { bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); monSave(); };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", up);
  });
  window.addEventListener("resize", () => { if (MON.on) monPlace(); });
}

function monPlace() {
  const el = MON.el, w = Math.min(MON_SIZES[MON.size], innerWidth - 16);
  el.style.width = w + "px";
  const h = el.offsetHeight || w * 0.78;
  if (MON.x == null) { MON.x = 16; MON.y = innerHeight - h - 16; }
  MON.x = Math.max(8 - w + 80, Math.min(innerWidth - 80, MON.x));    // хотя бы угол окна остаётся на экране
  MON.y = Math.max(0, Math.min(innerHeight - 34, MON.y));
  el.style.left = MON.x + "px"; el.style.top = MON.y + "px";
}

function monToggle(on = !MON.on) {
  if (!dwHas("monitor")) return;   // не в этой сборке (js/edition.js)
  monBuild();
  MON.on = on;
  MON.el.hidden = !on;
  if (on) { monPlace(); monLoop(); }
  if (MON.btn) MON.btn.classList.toggle("on", on);
  monSave();
}

// ---------- кадр ----------
function monLoop() {
  cancelAnimationFrame(MON.raf);
  const tick = now => {
    if (!MON.on) return;
    MON.raf = requestAnimationFrame(tick);
    if (document.body.classList.contains("show") || now - MON.lastDraw < 1000 / 30) return;   // 30 к/с хватает
    MON.lastDraw = now;
    monDraw();
  };
  MON.raf = requestAnimationFrame(tick);
}

// фаза волн в такт (0..1): та же, что у основных волн
function monPhase() {
  if (typeof waveT !== "undefined" && typeof waveSpacing !== "undefined" && waveSpacing > 0) return ((waveT / waveSpacing) % 1 + 1) % 1;
  return (performance.now() / 1500) % 1;
}

function monHasData() {
  if (!KINECT.enabled) return false;
  return KINECT.source === "kinect" ? !!KINECT.depth : !!KINECT.camGray;
}

// Поле «близость» 0..1 (1 — у самой камеры, −1 — нет данных) + маска людей; уже отзеркалено.
// Kinect — по глубине; веб-камера — по яркости (настоящей глубины у неё нет).
function monField() {
  if (MON.lastFrame === KINECT.frames && MON.near) return;
  MON.lastFrame = KINECT.frames;
  const KW = KINECT.KW, KH = KINECT.KH, n = KW * KH, cam = KINECT.source !== "kinect";
  if (MON.KW !== KW || MON.KH !== KH) {
    MON.KW = KW; MON.KH = KH;
    MON.near = new Float32Array(n); MON.person = new Uint8Array(n);
    MON.gw = KW >> 1; MON.gh = KH >> 1;
    MON.grid = new Float32Array(MON.gw * MON.gh); MON.gridP = new Uint8Array(MON.gw * MON.gh);
    MON._tmp = new Float32Array(MON.gw * MON.gh);
  }
  const d = KINECT.depth, g = KINECT.camGray, near = MON.near, per = MON.person;
  for (let v = 0; v < KH; v++) for (let u = 0; u < KW; u++) {
    const su = KINECT.mirror ? KW - 1 - u : u, ki = v * KW + su, o = v * KW + u;
    per[o] = kinectIsPerson(ki) ? 1 : 0;
    if (cam) near[o] = g[ki] / 255;
    else { const z = d[ki]; near[o] = z === 0 ? -1 : Math.max(0, Math.min(1, (4500 - z) / 4000)); }
  }
  // сетка вдвое реже для линий и точек: среднее по 2×2 без дыр + лёгкое размытие (глубина шумит)
  const gw = MON.gw, gh = MON.gh, G = MON._tmp, GP = MON.gridP;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    let s = 0, c = 0, p = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const o = (y * 2 + j) * KW + x * 2 + i, a = near[o];
      if (a >= 0) { s += a; c++; }
      p |= per[o];
    }
    G[y * gw + x] = c ? s / c : -1; GP[y * gw + x] = p;
  }
  const out = MON.grid;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const c0 = G[y * gw + x];
    if (c0 < 0) { out[y * gw + x] = -1; continue; }
    let s = 0, c = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const xx = x + i, yy = y + j;
      if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
      const a = G[yy * gw + xx];
      if (a >= 0) { s += a; c++; }
    }
    out[y * gw + x] = s / c;
  }
}

function monDraw() {
  const t = MON.view, data = monHasData();
  MON.el.querySelector(".st").textContent = !KINECT.enabled ? "Live выкл"
    : KINECT.source === "kinect" ? (KINECT.connected ? `${KINECT.fps} к/с` : "нет связи") : "веб-камера";
  let msg = "";
  if (data) { monField(); monDrawLines(t); }
  else {
    msg = KINECT.enabled ? "жду кадр…" : "Включи Live input";
    t.ctx.fillStyle = "#0F0F0F"; t.ctx.fillRect(0, 0, t.cv.width, t.cv.height);
  }
  if (t.msg.textContent !== msg) t.msg.textContent = msg;
}

// размер холста под пропорции источника (Kinect 4:3, у веб-камеры может быть 16:9)
function monFit(t, w, h) {
  const W2 = 1280, H2 = Math.round(1280 * h / w);
  if (t.cv.width !== W2 || t.cv.height !== H2) { t.cv.width = W2; t.cv.height = H2; }
}

// красные изолинии глубины (как горизонтали на карте); уровни сдвигаются в такт — линии «текут»
function monDrawLines(t) {
  const lw = t.cv.width / 640;   // толщина линий не зависит от размера окна
  const gw = MON.gw, gh = MON.gh, G = MON.grid, GP = MON.gridP;
  monFit(t, gw, gh);
  const c = t.ctx, W2 = t.cv.width, H2 = t.cv.height, sx = W2 / (gw - 1), sy = H2 / (gh - 1);
  c.fillStyle = "#0F0F0F"; c.fillRect(0, 0, W2, H2);
  const N = 24, ph = monPhase();
  const bg = new Path2D(), fg = new Path2D();
  const lerp = (a, b, L) => (L - a) / (b - a);
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) {
    const i = y * gw + x;
    const a = G[i], b = G[i + 1], d = G[i + gw], e = G[i + gw + 1];   // a b / d e
    if (a < 0 || b < 0 || d < 0 || e < 0) continue;
    const lo = Math.min(a, b, d, e), hi = Math.max(a, b, d, e);
    if (hi - lo > 0.12) continue;                 // обрыв глубины (край человека) — не тянем линии через пропасть
    const k0 = Math.ceil(lo * N - ph), k1 = Math.floor(hi * N - ph);
    if (k1 < k0) continue;
    const path = GP[i] || GP[i + 1] || GP[i + gw] || GP[i + gw + 1] ? fg : bg;
    const X = x * sx, Y = y * sy;
    for (let k = k0; k <= k1; k++) {
      const L = (k + ph) / N;
      const pts = [];
      if ((a < L) !== (b < L)) pts.push(X + lerp(a, b, L) * sx, Y);
      if ((b < L) !== (e < L)) pts.push(X + sx, Y + lerp(b, e, L) * sy);
      if ((d < L) !== (e < L)) pts.push(X + lerp(d, e, L) * sx, Y + sy);
      if ((a < L) !== (d < L)) pts.push(X, Y + lerp(a, d, L) * sy);
      for (let p = 0; p + 3 < pts.length; p += 4) { path.moveTo(pts[p], pts[p + 1]); path.lineTo(pts[p + 2], pts[p + 3]); }
    }
  }
  // контур человека — всегда, даже если он стоит «плоско» и изолиний на нём мало
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) {
    const i = y * gw + x;
    const a = GP[i], b = GP[i + 1], d = GP[i + gw], e = GP[i + gw + 1];
    if (a === b && b === d && d === e) continue;
    const X = x * sx, Y = y * sy, pts = [];
    if (a !== b) pts.push(X + sx / 2, Y);
    if (b !== e) pts.push(X + sx, Y + sy / 2);
    if (d !== e) pts.push(X + sx / 2, Y + sy);
    if (a !== d) pts.push(X, Y + sy / 2);
    for (let p = 0; p + 3 < pts.length; p += 4) { fg.moveTo(pts[p], pts[p + 1]); fg.lineTo(pts[p + 2], pts[p + 3]); }
  }
  const col = (typeof WAVE_LINES !== "undefined" && WAVE_LINES.color) || "#F7343D";
  c.lineCap = "round";
  c.strokeStyle = col;
  c.globalAlpha = 0.35; c.lineWidth = 1.4 * lw; c.stroke(bg);
  c.globalAlpha = 1; c.lineWidth = 2.6 * lw; c.stroke(fg);
  c.globalAlpha = 1;
}

// ---------- панель ----------
function buildMonitorUI() {
  const saved = monLoad();
  const btn = createButton("Monitor · lines (M)").parent(createDiv().addClass("row").parent(ui)).mousePressed(() => monToggle());
  MON.btn = btn.elt;
  window.addEventListener("keydown", e => {
    const a = document.activeElement;
    const typing = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "range" && a.type !== "checkbox";
    if (!typing && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.code === "KeyM") { e.preventDefault(); monToggle(); }
  });
  // если в прошлый раз окно было открыто — открыть снова
  if (saved && saved.on) setTimeout(() => monToggle(true), 300);
}
