// =====================================================
// SNAPSHOT — снимок того, что сейчас на холсте (точки, линии, волны, скелет)
// Геймпад: Share или нажатие правого стика · клавиша P · кнопка в панели.
// Сохраняет локальный сервер (tools/serve.py) в ~/NAMELESS 4x4/Dot Waves — без вопросов браузера.
// Если сервера нет (сайт), файл просто скачивается. Анимация: вспышка + снимок улетает в угол.
// =====================================================

const SNAP = { busy: false, layer: null, count: 0 };

async function takeSnapshot() {
  if (SNAP.busy) return;
  const cv = document.querySelector("#canvas-wrap canvas.p5Canvas");
  if (!cv) return;
  SNAP.busy = true;
  // кнопка геймпада обрабатывается в начале кадра, когда на холсте ещё только фон —
  // ждём, пока кадр дорисуется (таймер срабатывает после текущего draw, до следующего)
  await new Promise(r => setTimeout(r, 0));
  snapFlash();
  try {
    const blob = await new Promise(r => cv.toBlob(r, "image/png"));
    if (!blob) throw new Error("пустой кадр");
    const saved = await snapSave(blob);
    SNAP.count++;
    snapFly(URL.createObjectURL(blob), cv, saved ? "Снимок сохранён" : "Снимок скачан",
      saved ? "NAMELESS 4x4 → Dot Waves" : "Загрузки");
  } catch (e) {
    console.warn("snapshot:", e);
  }
  setTimeout(() => { SNAP.busy = false; }, 900);
}

// Сохранить PNG: через локальный сервер в ~/NAMELESS 4x4/Dot Waves, иначе — обычной загрузкой.
// Возвращает ответ сервера ({ file, dir }) или null, если файл ушёл в «Загрузки».
async function snapSave(blob) {
  try {
    const r = await fetch("/snap", { method: "POST", body: blob, headers: { "Content-Type": "image/png" } });
    if (r.ok) { const j = await r.json(); if (j.ok) return j; }
  } catch (e) {}
  if (typeof saveAs === "function") saveAs(blob, `NL_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`);
  return null;
}

// ---------- анимация ----------
function snapLayer() {
  if (SNAP.layer) return SNAP.layer;
  const css = document.createElement("style");
  css.textContent = `
    #snap-layer{position:fixed;inset:0;pointer-events:none;z-index:80}
    #snap-layer .flash{position:absolute;inset:0;background:#fff;opacity:0}
    #snap-layer .flash.go{animation:snapFlash .45s ease-out}
    @keyframes snapFlash{0%{opacity:.9}100%{opacity:0}}
    #snap-layer .shot{position:fixed;border:6px solid #fff;box-shadow:0 18px 50px rgba(0,0,0,.6);background:#000;
      transform-origin:center;transition:all .75s cubic-bezier(.2,.8,.2,1)}
    #snap-layer .shot img{display:block;width:100%;height:100%;object-fit:contain}
    #snap-layer .cap{position:fixed;right:28px;bottom:26px;text-align:right;color:#fff;opacity:0;transition:opacity .3s;
      text-shadow:0 2px 10px rgba(0,0,0,.8)}
    #snap-layer .cap b{display:block;font:900 22px 'Arial Black',Arial,sans-serif;letter-spacing:-.5px}
    #snap-layer .cap span{font:600 12px system-ui,-apple-system,sans-serif;opacity:.85}
    #snap-layer .cap b::before{content:"";display:inline-block;width:12px;height:12px;border-radius:50%;background:#F7343D;margin-right:8px;vertical-align:2px}`;
  document.head.appendChild(css);
  const layer = document.createElement("div");
  layer.id = "snap-layer";
  layer.innerHTML = `<div class="flash"></div><div class="cap"><b></b><span></span></div>`;
  document.body.appendChild(layer);
  SNAP.layer = layer;
  return layer;
}

function snapFlash() {
  const f = snapLayer().querySelector(".flash");
  f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
}

// снимок вылетает с места холста, уменьшается и уезжает в правый нижний угол
function snapFly(url, cv, title, where) {
  const layer = snapLayer();
  const r = cv.getBoundingClientRect();
  const shot = document.createElement("div");
  shot.className = "shot";
  Object.assign(shot.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", opacity: 1 });
  shot.innerHTML = `<img alt="" src="${url}">`;
  layer.appendChild(shot);
  const w = Math.min(220, innerWidth * 0.18), h = w * r.height / r.width;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    Object.assign(shot.style, { left: innerWidth - w - 34 + "px", top: innerHeight - h - 96 + "px", width: w + "px", height: h + "px",
      transform: `rotate(${(SNAP.count % 2 ? 1 : -1) * 4}deg)` });
  }));
  const cap = layer.querySelector(".cap");
  cap.querySelector("b").textContent = title;
  cap.querySelector("span").textContent = where;
  cap.style.opacity = 1;
  setTimeout(() => { shot.style.opacity = 0; shot.style.transform += " translateY(30px)"; cap.style.opacity = 0; }, 2000);
  setTimeout(() => { shot.remove(); URL.revokeObjectURL(url); }, 2900);
}

// клавиша P
window.addEventListener("keydown", e => {
  const a = document.activeElement;
  const typing = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "range" && a.type !== "checkbox";
  if (!typing && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.code === "KeyP") { e.preventDefault(); takeSnapshot(); }
});
