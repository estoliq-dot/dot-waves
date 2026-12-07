// =====================================================
// PHOTO BOOTH — фото гостя в фирменной рамке NL
//   Геймпад R3 / Share · Shift+P · кнопка «Фото» в бете.
//   Сразу: вспышка (+ вибрация) → кадр + рамка NL
//   (лого, дата, подпись ивента, плашки как на постерах) → фото крупно на 2,5 с → в угол.
//   Сохраняется в ~/NAMELESS 4x4/Dot Waves (snapshot.js → tools/serve.py).
// =====================================================

const BOOTH = { frame: true, caption: "", running: false, layer: null };

const boothSleep = ms => new Promise(r => setTimeout(r, ms));

async function photoBooth() {
  if (!dwHas("booth")) return;   // не в этой сборке (js/edition.js)
  if (BOOTH.running || (typeof SNAP !== "undefined" && SNAP.busy)) return;
  const cv = document.querySelector("#canvas-wrap canvas.p5Canvas");
  if (!cv) return;
  BOOTH.running = true;
  try {
    await boothSleep(0);                       // дождаться, пока текущий кадр дорисуется
    snapFlash();
    boothRumble(0.8, 0.8, 220);

    // кадр + рамка
    const photo = document.createElement("canvas");
    photo.width = cv.width; photo.height = cv.height;
    const ctx = photo.getContext("2d");
    if (bgColor === "transparent") { ctx.fillStyle = "#0F0F0F"; ctx.fillRect(0, 0, photo.width, photo.height); }
    ctx.drawImage(cv, 0, 0);
    if (BOOTH.frame) boothFrame(ctx, photo.width, photo.height);

    const blob = await new Promise(r => photo.toBlob(r, "image/png"));
    const saved = await snapSave(blob);
    const url = URL.createObjectURL(blob);

    // показать фото гостю крупно, потом — в угол
    const prev = boothPreview(url, photo.width / photo.height);
    await boothSleep(2500);
    SNAP.count++;
    snapFly(url, prev, saved ? "Фото сохранено" : "Фото скачано", saved ? "NAMELESS 4x4 → Dot Waves" : "Загрузки");
    prev.remove();
  } catch (e) {
    console.warn("photo booth:", e);
  }
  BOOTH.running = false;
}

function boothRumble(s, w, ms) {
  if (typeof gpPad !== "function" || typeof gpRumble !== "function") return;
  const p = gpPad();
  if (p) gpRumble(p, s, w, ms);
}

// ---------- рамка NL (фирменные стили: Arial Black ×1.5, трекинг −7%, плашки #0F0F0F) ----------
function boothFrame(ctx, w, h) {
  const k = w / 1080, m = 37 * k;                         // поля — как сетка постеров
  // логотип NL слева сверху
  const logoW = Math.min(360 * k, w * 0.4), s = logoW / 1080;
  ctx.save();
  ctx.translate(m, m);
  ctx.scale(s, s);
  ctx.fillStyle = NL_RED;
  NL_LOGO_PATHS.forEach(d => ctx.fill(new Path2D(d)));
  ctx.restore();

  // дата справа сверху
  const now = new Date();
  const date = `${String(now.getDate()).padStart(2, "0")}.${String(now.getMonth() + 1).padStart(2, "0")}.${now.getFullYear()}`;
  boothText(ctx, date, w - m, m + 4 * k, 32 * k, { align: "right", plate: false });

  // внизу: подпись ивента крупно + «NAMELESS 4X4»
  const caption = (BOOTH.caption || `${layout.title1 || ""} ${layout.title2 || ""}`.trim() || "NAMELESS 4X4").toUpperCase();
  const small = 38 * k, big = 74 * k;
  boothText(ctx, "NAMELESS 4X4" + (layout.venue ? " · " + layout.venue.toUpperCase() : ""), 0, h - m - small, 34 * k, { plateH: small, maxW: w - m });
  boothText(ctx, caption, 0, h - m - small - 10 * k - big, 84 * k, { plateH: big, maxW: w - m });
}

// текст на плашке; x, y — левый верхний угол плашки (или правый край при align:"right")
function boothText(ctx, text, x, y, size, o = {}) {
  const STRETCH = 1.5, TRACK = -0.07;
  const setFont = sz => { ctx.font = `${sz}px 'Arial Black', 'Helvetica Neue', Arial, sans-serif`; ctx.letterSpacing = `${(TRACK * sz).toFixed(2)}px`; };
  setFont(size);
  let tw = ctx.measureText(text).width * STRETCH;
  const pad = size * 0.22;
  // не влезает — уменьшаем
  if (o.maxW && tw + pad * 2 > o.maxW) { size *= (o.maxW - pad * 2) / tw; setFont(size); tw = ctx.measureText(text).width * STRETCH; }
  const ph = o.plateH || size * 1.12;
  const left = o.align === "right" ? x - tw - pad * 2 : x;
  if (o.plate !== false) { ctx.fillStyle = "#0F0F0F"; ctx.fillRect(left, y, tw + pad * 2, ph); }
  ctx.save();
  ctx.translate(left + pad, y + (ph + size * 0.716) / 2);
  ctx.scale(STRETCH, 1);
  ctx.fillStyle = "#FFFFFF";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, 0, 0);
  ctx.restore();
  ctx.letterSpacing = "0px";
}

// ---------- экран: показ фото (в кадр не попадает) ----------
function boothLayer() {
  if (BOOTH.layer) return BOOTH.layer;
  const css = document.createElement("style");
  css.textContent = `
    #booth-layer{position:fixed;inset:0;pointer-events:none;z-index:85;display:flex;align-items:center;justify-content:center}
    #booth-layer .photo{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%) scale(.92);opacity:0;transition:all .35s ease-out;
      border:8px solid #fff;box-shadow:0 24px 80px rgba(0,0,0,.7);background:#000}
    #booth-layer .photo.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
    #booth-layer .photo img{display:block;width:100%;height:100%}`;
  document.head.appendChild(css);
  const l = document.createElement("div");
  l.id = "booth-layer";
  document.body.appendChild(l);
  BOOTH.layer = l;
  return l;
}

function boothPreview(url, aspect) {
  const l = boothLayer();
  const el = document.createElement("div");
  el.className = "photo";
  const h = Math.min(innerHeight * 0.8, innerWidth * 0.8 / aspect);
  Object.assign(el.style, { width: h * aspect + "px", height: h + "px" });
  el.innerHTML = `<img alt="" src="${url}">`;
  l.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
  return el;
}

// ---------- панель ----------
function buildBoothUI() {
  section("Photo booth");
  const fr = presetTag(createCheckbox(" NL frame on photo", BOOTH.frame).addClass("check").parent(ui), "Photo Frame");
  fr.changed(() => { BOOTH.frame = fr.checked(); });

  const cap = addRow("Photo caption", createInput(""));
  cap.element.attribute("placeholder", "по умолчанию — заголовок из макета");
  cap.element.input(() => { BOOTH.caption = cap.element.value().trim(); });

  createButton("Photo booth (Shift+P)").addClass("btn-record").parent(createDiv().addClass("row").parent(ui)).mousePressed(photoBooth);

  window.addEventListener("keydown", e => {
    const a = document.activeElement;
    const typing = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "range" && a.type !== "checkbox";
    if (!typing && !e.metaKey && !e.ctrlKey && e.shiftKey && e.code === "KeyP") { e.preventDefault(); photoBooth(); }
  });
}
