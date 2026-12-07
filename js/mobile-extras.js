// =====================================================
// ТЕЛЕФОН · вовлечение (только mobile.html, после ui-mobile.js)
//   • панель режимов над полотном: «Наклон» (гироскоп двигает источник волн, встряхнул — всплеск),
//     «Я в кадре» (камера: волны огибают человека), «● Ролик» (запись видео со звуком);
//   • ролик: до 15 с, картинка + музыка плеера + знак NL → «Поделиться» (Instagram, TikTok, Фото…);
//   • живые сцены: 10 с никто не трогает — цвет, источник и всплески меняются сами;
//   • миниатюра камеры: кнопка ⟲ — фронтальная / задняя; задняя не зеркалится.
// =====================================================
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const say = t => { if (typeof window.dwSay === "function") window.dwSay(t); };
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
                  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };


  // линейные иконки (24×24, цвет — currentColor): свои, без картинок и эмодзи
  const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    sound: SVG('<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>'),
    snap: SVG('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3"/>'),
    photo: SVG('<rect x="3.5" y="5" width="17" height="14" rx="1"/><path d="M3.5 15l5-4 4 3 3-2 5 4"/><circle cx="16.5" cy="9" r="1.2"/>'),
    lines: SVG('<path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0"/>'),
    full: SVG('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
    down: SVG('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
    tilt: SVG('<rect x="7" y="3" width="10" height="18" rx="2" transform="rotate(-14 12 12)"/><path d="M11.5 17.5h1"/>'),
    flip: SVG('<path d="M20 12a8 8 0 0 1-13.7 5.6M4 12a8 8 0 0 1 13.7-5.6"/><path d="M17.7 3v3.6h-3.6M6.3 21v-3.6h3.6"/>'),
    cam: SVG('<circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/>'),
    rec: '<b class="dot"></b>'
  };

  const FX = { tilt: false, rec: null, idleT: performance.now(), scene: null, sceneIdx: 0, hinted: {} };
  const touched = () => { FX.idleT = performance.now(); if (FX.scene) sceneStop(); };

  // ждём раскладку ui-mobile.js
  const timer = setInterval(() => {
    if ($("#topbar .brand") && $(".m-scroll") && $("#canvas-wrap canvas.p5Canvas") && typeof firePulse === "function") { clearInterval(timer); build(); }
  }, 80);

  function build() {
    // ---------- панель режимов ----------
    const bar = document.createElement("div");
    bar.id = "m-modes";
    bar.innerHTML = `<button data-m="tilt"><i>${ICON.tilt}</i><span>Наклон</span></button>` +
      `<button data-m="cam"><i>${ICON.cam}</i><span>Я в кадре</span></button>` +
      `<button data-m="rec" class="rec"><i>${ICON.rec}</i><span>Ролик</span></button>`;
    $("main").appendChild(bar);
    // в режиме «Экран» двойной тап по холсту — выход; нажатия по кнопкам в него не считаем
    bar.addEventListener("pointerup", e => e.stopPropagation());
    bar.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      touched();
      hint(b.dataset.m, b);
      if (b.dataset.m === "tilt") tiltToggle();
      if (b.dataset.m === "cam") camToggle();
      if (b.dataset.m === "rec") recToggle();
      syncModes();
    });
    setInterval(syncModes, 500);

    // ---------- колонка справа: действия строки — квадратные фирменные плашки ----------
    // Оригинальные кнопки ui-beta остаются (их обновляет движок), колонка лишь нажимает их и показывает состояние.
    const top = $("#topbar");
    const orig = {
      sound: $$(".chip", top).find(c => c.textContent.trim() === "Звук"),
      snap: $$(".icon-btn", top).find(b => b.textContent.trim() === "Снимок"),
      photo: $$(".icon-btn", top).find(b => b.textContent.trim() === "Фото"),
      lines: $$(".icon-btn", top).find(b => b.textContent.trim() === "Монитор"),
      full: $$(".icon-btn", top).find(b => b.title === "Проектор"),
      down: $(".export-btn", top)
    };
    const LABEL = { sound: "Звук", snap: "Кадр", photo: "Фото", lines: "Линии", full: "Экран", down: "Экспорт" };
    const rail = document.createElement("div");
    rail.id = "m-rail";
    Object.keys(LABEL).forEach(k => {
      if (!orig[k]) return;
      const b = document.createElement("button");
      b.dataset.k = k;
      b.innerHTML = `${ICON[k]}<span>${LABEL[k]}</span>`;
      b.addEventListener("click", e => {
        e.stopPropagation(); touched();
        hint(k, b);
        if (k === "sound" && !AUD.mic && typeof playerPlaying === "function" && playerPlaying()) return micAsk(() => orig[k].click());
        orig[k].click();
      });
      rail.appendChild(b);
    });
    document.body.appendChild(rail);
    document.body.classList.add("m-railed");
    setInterval(() => $$("#m-rail button").forEach(b => {
      const o = orig[b.dataset.k];
      // «Звук» — это микрофон: горит, только когда он включён (волны от плеера сюда не считаются)
      b.classList.toggle("on", b.dataset.k === "sound" ? !!AUD.mic : !!o && o.classList.contains("on"));
      b.classList.toggle("wait", !!o && o.classList.contains("wait"));
    }), 300);

    // ---------- два ползунка над панелью режимов: PARTICLE (количество точек) и SIZE (размер) ----------
    // Без подписей: название написано прямо на бегунке, пока тянешь — на нём значение.
    const sl = document.createElement("div");
    sl.id = "m-sliders";
    $("main").appendChild(sl);
    sl.addEventListener("pointerup", e => e.stopPropagation());
    hudSlider(sl, "Particle Count", "PARTICLE", 40000);
    hudSlider(sl, "Particle Size", "SIZE");

    // первое нажатие на плеер
    if (typeof PLAYER !== "undefined" && PLAYER.chips) {
      PLAYER.chips.play.addEventListener("click", () => hint("player", PLAYER.chips.play));
      PLAYER.chips.next.addEventListener("click", () => hint("player", PLAYER.chips.play));
    }
    helpTab();

    // ---------- камера: переворот на миниатюре, задняя без зеркала ----------
    const thumb = $("#live-thumb");
    if (thumb) {
      const flip = document.createElement("button");
      flip.className = "m-flip"; flip.innerHTML = ICON.flip; flip.title = "Фронтальная / задняя камера";
      flip.addEventListener("click", e => { e.stopPropagation(); touched(); hint("flip", flip); camFlip(); });
      thumb.appendChild(flip);
    }
    camMirror();

    // жесты скелета чувствительнее (80 %), человек на полотне — абстрактная фигура из мерцающих точек NL
    const gs = $('[data-preset="Gesture sensitivity"]');
    if (gs) { gs.value = "80"; gs.dispatchEvent(new Event("input", { bubbles: true })); }
    if (typeof KINECT !== "undefined") { KINECT.inStyle = 1; KINECT.hideInside = true; }   // чернота внутри, край растворяется

    // без эмодзи: подписи панели и подсказки — чистым текстом (в т.ч. то, что движок переписывает на лету)
    noEmoji(document.body);
    new MutationObserver(ms => ms.forEach(m => {
      if (m.type === "characterData") noEmojiNode(m.target);
      m.addedNodes && m.addedNodes.forEach(n => noEmoji(n));
    })).observe(document.body, { subtree: true, childList: true, characterData: true });

    // ---------- сердце: красное пятно на груди, бьётся в такт ----------
    const drawPoseOrig = window.drawPose;
    window.drawPose = function () { if (drawPoseOrig) drawPoseOrig(); drawHeart(); };

    // ---------- бездействие → живые сцены ----------
    ["pointerdown", "touchstart", "keydown"].forEach(t => window.addEventListener(t, touched, { capture: true, passive: true }));
    setInterval(idleTick, 1000);
  }

  function syncModes() {
    const b = m => $(`#m-modes [data-m="${m}"]`);
    if (!b("tilt")) return;
    b("tilt").classList.toggle("on", FX.tilt);
    b("cam").classList.toggle("on", !!(typeof KINECT !== "undefined" && KINECT.enabled));
    const r = b("rec");
    r.classList.toggle("on", !!FX.rec);
    const s = r.querySelector("span");
    const txt = FX.rec ? `${Math.floor((performance.now() - FX.rec.t0) / 1000)} / 15 с` : "Ролик";
    if (s.textContent !== txt) s.textContent = txt;
  }

  // ---------- 🙋 Я в кадре (камера: человек — препятствие для волн) ----------
  function camToggle() {
    const n = typeof KINECT !== "undefined" && KINECT.onEl;
    if (!n) return;
    n.checked = !n.checked;
    n.dispatchEvent(new Event("change", { bubbles: true }));
    // вместе с камерой — скелет: резкие движения рук, головы, колен пускают волны
    ["Pose On", "Pose Draw", "Pose Follow"].forEach(key => {
      const c = $(`[data-preset="${key}"]`);
      if (c && c.checked !== n.checked) { c.checked = n.checked; c.dispatchEvent(new Event("change", { bubbles: true })); }
    });
    if (n.checked) { camMirror(); say("Встань в кадр — волны огибают тебя, взмахни рукой"); }
  }

  // микрофон при играющей музыке: динамик телефона попадёт в микрофон, и волны будут слушать музыку, а не зал
  function micAsk(go) {
    const box = document.createElement("div");
    box.id = "m-ask";
    box.innerHTML = `<div class="card"><b>Микрофон</b>
      <p>Сначала лучше выключить музыку: микрофон услышит её из динамика, и волны будут реагировать на трек, а не на звук вокруг.</p>
      <button class="a">Выключить музыку и включить микрофон</button>
      <button class="b">Включить вместе с музыкой</button>
      <button class="c">Отмена</button></div>`;
    document.body.appendChild(box);
    const done = () => box.remove();
    box.querySelector(".a").addEventListener("click", () => { playerPause(); done(); go(); });
    box.querySelector(".b").addEventListener("click", () => { done(); go(); });
    box.querySelector(".c").addEventListener("click", done);
    box.addEventListener("click", e => { if (e.target === box) done(); });
  }

  // ---------- подсказки: при первом нажатии — коротко, что делает кнопка; вся сводка — во вкладке «Справка» ----------
  const HELP = [
    ["Плеер", [
      ["player", "Трек", "Пауза и следующий трек. Волны идут в такт треку — темп определяется сам."],
      ["finger", "Палец", "Коснись полотна — волна из-под пальца. Веди пальцем — волны тянутся следом."]]],
    ["Режимы (внизу)", [
      ["tilt", "Наклон", "Наклоняй телефон — волны идут от края, куда наклонил. Встряхни — всплеск."],
      ["cam", "Я в кадре", "Камера: волны огибают тебя, взмах руки или колена пускает волну."],
      ["rec", "Ролик", "Запись до 15 с со звуком. Потом выбери лучший кадр или сохрани видео."]]],
    ["Ползунки", [
      ["particle", "Particle", "Сколько точек на полотне."],
      ["size", "Size", "Размер точек."]]],
    ["Колонка справа", [
      ["sound", "Звук", "Волны слушают микрофон: хлопай, говори. Музыку лучше выключить."],
      ["snap", "Кадр", "Снимок экрана — сохранить или поделиться."],
      ["photo", "Фото", "Фото в рамке NL с датой — сохранить или поделиться."],
      ["lines", "Линии", "Окно с камерой в виде красных линий, они текут в такт."],
      ["full", "Экран", "Только картинка и кнопки Фото и Ролик. Выход — двойной тап."],
      ["down", "Экспорт", "Видео или PNG в хорошем качестве — для постов и сторис."],
      ["flip", "Камера ⟲", "Фронтальная / основная камера (на миниатюре камеры)."]]],
    ["Шторка снизу", [
      ["tabs", "Вид · Ритм · Live", "Все настройки: цвет и форма точек, волны, темп, плеер, камера и скелет."]]]
  ];
  const HELP_BY = {};
  HELP.forEach(([, items]) => items.forEach(([k, t, d]) => { HELP_BY[k] = [t, d]; }));
  let seen = {};
  try { seen = JSON.parse(store.get("dw-help-seen") || "{}") || {}; } catch (e) {}

  function hint(key, anchor) {
    const h = HELP_BY[key];
    if (!h || seen[key]) return;
    seen[key] = 1; store.set("dw-help-seen", JSON.stringify(seen));
    const old = $("#m-hint"); if (old) old.remove();
    const box = document.createElement("div");
    box.id = "m-hint";
    box.innerHTML = `<b>${h[0]}</b><span>${h[1]}</span>`;
    document.body.appendChild(box);
    // рядом с кнопкой: слева от колонки справа, иначе над кнопкой
    const r = anchor.getBoundingClientRect(), bw = box.offsetWidth, bh = box.offsetHeight, pad = 8;
    let x, y;
    if (r.left > innerWidth * 0.6) { x = r.left - bw - pad; y = r.top + r.height / 2 - bh / 2; box.classList.add("to-r"); }
    else { x = r.left + r.width / 2 - bw / 2; y = r.top - bh - pad; box.classList.add("to-b"); }
    box.style.left = Math.max(10, Math.min(innerWidth - bw - 10, x)) + "px";
    box.style.top = Math.max(10, y) + "px";
    const close = () => { box.classList.add("out"); setTimeout(() => box.remove(), 250); };
    box.addEventListener("click", close);
    setTimeout(close, 4500);
  }

  // вкладка «Справка» в шторке: всё то же, одним списком
  function helpTab() {
    const nav = $(".beta-tabs"), scroll = $(".m-scroll");
    if (!nav || !scroll) return;
    const pane = document.createElement("div");
    pane.className = "beta-pane"; pane.dataset.tab = "help"; pane.hidden = true; pane.id = "m-help";
    pane.innerHTML = `<h3>Как пользоваться</h3>` + HELP.map(([group, items]) =>
      `<div class="grp"><i>${group}</i>${items.map(([, t, d]) => `<p><b>${t}</b><span>${d}</span></p>`).join("")}</div>`).join("") +
      `<button class="again">Показать подсказки снова</button>` +
      (typeof DW_VERSION_LABEL === "string" ? `<p class="dw-ver">Dot Waves ${DW_VERSION_LABEL}</p>` : "");
    scroll.appendChild(pane);
    pane.querySelector(".again").addEventListener("click", () => { seen = {}; store.set("dw-help-seen", "{}"); say("Подсказки снова будут при первом нажатии"); });
    const btn = document.createElement("button");
    btn.textContent = "Справка"; btn.dataset.tab = "help";
    nav.appendChild(btn);
    nav.style.gridTemplateColumns = `repeat(${nav.children.length}, 1fr)`;
    // свои вкладки шторки переключают ui-beta / ui-mobile — «Справку» показываем сами
    nav.addEventListener("click", e => {
      const b = e.target.closest("button[data-tab]"); if (!b) return;
      const on = b.dataset.tab === "help";
      if (on) $$(".beta-pane", scroll).forEach(p => { p.hidden = p !== pane; });
      else pane.hidden = true;
      $$("button", nav).forEach(x => x.classList.toggle("active", x === b));
    });
  }

  // ---------- ползунок-HUD: тонкая линия, бегунок — плашка с названием ----------
  function hudSlider(parent, key, name, capMax) {
    const inp = $(`[data-preset="${key}"]`);
    if (!inp) return;
    const min = +inp.min, max = Math.min(+inp.max, capMax || Infinity), step = +inp.step || 1;
    const row = document.createElement("div");
    row.className = "ms";
    row.innerHTML = `<div class="tr"><div class="fill"></div></div><div class="th">${name}</div>`;
    parent.appendChild(row);
    const tr = row.querySelector(".tr"), fill = row.querySelector(".fill"), th = row.querySelector(".th");
    const shown = () => { const r = inp.closest(".row"), s = r && r.querySelector(".label-value span"); return s ? s.textContent : inp.value; };
    let drag = false, back = 0;
    let lastF = -1, lastW = -1;
    const place = () => {
      const f = Math.max(0, Math.min(1, (+inp.value - min) / (max - min)));
      const w = tr.clientWidth, tw = th.offsetWidth;
      if (f === lastF && w === lastW && !drag) return;      // ничего не поменялось — не трогаем страницу
      lastF = f; lastW = w;
      th.style.left = (tr.offsetLeft + f * w - tw / 2) + "px";
      fill.style.width = (f * 100) + "%";
    };
    const set = clientX => {
      const r = tr.getBoundingClientRect();
      const f = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      const v = Math.round((min + f * (max - min)) / step) * step;
      if (String(v) !== inp.value) { inp.value = String(v); inp.dispatchEvent(new Event("input", { bubbles: true })); }
      th.textContent = shown();
      place();
    };
    row.addEventListener("pointerdown", e => {
      e.preventDefault(); e.stopPropagation(); touched();
      hint(name.toLowerCase(), row);
      drag = true; clearTimeout(back); row.classList.add("on");
      try { row.setPointerCapture(e.pointerId); } catch (err) {}
      set(e.clientX);
    });
    row.addEventListener("pointermove", e => { if (drag) set(e.clientX); });
    const end = () => {
      if (!drag) return;
      drag = false;
      inp.dispatchEvent(new Event("change", { bubbles: true }));
      back = setTimeout(() => { th.textContent = name; row.classList.remove("on"); place(); }, 900);
    };
    row.addEventListener("pointerup", end);
    row.addEventListener("pointercancel", end);
    // значение могли поменять в шторке / пресетом — подтягиваем
    setInterval(() => { if (!drag) place(); }, 400);
    requestAnimationFrame(place);
  }

  // ---------- сердце ----------
  // Только когда в кадре похоже на человека: скелет нашёл плечи, или силуэт — вертикальная фигура разумного размера.
  // Место — грудь, ближе к левому плечу человека (у скелета это плечо известно, у силуэта — по зеркалу камеры).
  // Пульс «тук-тук» на каждой доле темпа (beatPos); между ударами — едва тлеет.
  const HEART = { x: 0, y: 0, r: 0, a: 0, box: null, boxT: 0 };
  function heartSpot() {
    if (typeof KINECT === "undefined" || !KINECT.enabled || !KINECT.mask) return null;
    const now = performance.now();
    // скелет: середина плеч, чуть вниз и к левому плечу
    if (typeof POSE !== "undefined" && POSE.on && POSE.people.length) {
      const p = POSE.people[0], A = p.anchors || {};
      if (now - p.seen < 600 && A.shL && A.shR) {
        const mx = (A.shL.x + A.shR.x) / 2, my = (A.shL.y + A.shR.y) / 2, sw = Math.hypot(A.shL.x - A.shR.x, A.shL.y - A.shR.y);
        if (sw > 20) return { x: mx + (A.shL.x - mx) * 0.32, y: my + sw * 0.32, r: sw * 0.2 };
      }
    }
    // силуэт: рамка маски раз в ~200 мс
    if (now - HEART.boxT > 200) {
      HEART.boxT = now;
      const cols = KINECT.mCols, rows = KINECT.mRows, m = KINECT.mask, C = KINECT.CELL;
      let x0 = cols, x1 = -1, y0 = rows, y1 = -1, n = 0, sx = 0;
      for (let y = 0; y < rows; y += 2) for (let x = 0; x < cols; x += 2) if (m[y * cols + x]) { n++; sx += x; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const frac = n * 4 / (cols * rows);
      const w = (x1 - x0) * C, h = (y1 - y0) * C;
      HEART.box = n && frac > 0.02 && frac < 0.6 && h > w * 0.8 ? { cx: (sx / n) * C, top: y0 * C, h, w } : null;
    }
    const b = HEART.box;
    if (!b) return null;
    const side = KINECT.mirror ? -1 : 1;           // фронтальная (зеркало): левое плечо человека — слева на экране
    return { x: b.cx + side * b.w * 0.09, y: b.top + b.h * 0.3, r: Math.min(b.w, b.h) * 0.09 };
  }
  function drawHeart() {
    if (typeof isRecording !== "undefined" && isRecording) return;
    const s = heartSpot();
    HEART.a += ((s ? 1 : 0) - HEART.a) * 0.08;      // плавно появляется / гаснет
    if (HEART.a < 0.02) return;
    if (s) {
      const k = HEART.r ? 0.25 : 1;
      HEART.x += (s.x - HEART.x) * k; HEART.y += (s.y - HEART.y) * k; HEART.r += (s.r - HEART.r) * k;
    }
    const f = ((typeof beatPos === "number" ? beatPos : performance.now() / 600) % 1 + 1) % 1;
    const beat = Math.exp(-((f / 0.07) ** 2)) + 0.65 * Math.exp(-(((f - 0.2) / 0.07) ** 2));   // тук-тук
    const a = HEART.a * (0.12 + 0.88 * Math.min(1, beat));
    const r = Math.max(10, HEART.r) * (1 + 0.25 * beat);
    const ctx = drawingContext;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createRadialGradient(HEART.x, HEART.y, 0, HEART.x, HEART.y, r);
    g.addColorStop(0, `rgba(247,52,61,${(0.95 * a).toFixed(3)})`);
    g.addColorStop(0.35, `rgba(247,52,61,${(0.55 * a).toFixed(3)})`);
    g.addColorStop(1, "rgba(247,52,61,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(HEART.x, HEART.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---------- без эмодзи ----------
  const EMOJI = /\s?(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}])\uFE0F?\u200D?/gu;
  function noEmojiNode(t) {
    if (!t || t.nodeType !== 3 || !EMOJI.test(t.nodeValue)) return;
    EMOJI.lastIndex = 0;
    const v = t.nodeValue.replace(EMOJI, "").replace(/^\s+/, m => (t.previousSibling ? m : ""));
    if (v !== t.nodeValue) t.nodeValue = v;
  }
  function noEmoji(root) {
    if (!root) return;
    if (root.nodeType === 3) return noEmojiNode(root);
    if (root.nodeType !== 1 || root.closest && root.closest("svg")) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) noEmojiNode(n);
  }
  // фронтальная — как в зеркале, задняя (основная) — как есть
  function camMirror() {
    const mir = $('[data-preset="Kinect Mirror"]');
    const want = (typeof CAM !== "undefined" ? CAM.facing : "user") === "user";
    if (mir && mir.checked !== want) { mir.checked = want; mir.dispatchEvent(new Event("change", { bubbles: true })); }
  }
  function camFlip() {
    if (typeof CAM === "undefined") return;
    CAM.facing = CAM.facing === "user" ? "environment" : "user";
    store.set("dw-m-facing", CAM.facing);
    camMirror();
    if (KINECT.enabled) { liveStop(); liveStart(); }
    say(CAM.facing === "user" ? "Фронтальная камера" : "Основная камера");
  }

  // ---------- 📱 Наклон: гироскоп двигает источник волн, встряхивание — всплеск ----------
  let shakeT = 0, lastAcc = null;
  // Наклон: источник волн ползает по краю экрана — в ту сторону, куда наклонён телефон (как шарик по краю).
  // Почти ровно — источник стоит, где был. Сильный наклон — плюс частые всплески оттуда.
  const TILT = { x: null, y: null, tx: 0, ty: 0, t: 0, lastPulse: 0 };
  function onOrient(e) {
    if (!FX.tilt || e.gamma == null) return;
    // держим телефон под ~45°: вбок — gamma, к себе / от себя — beta
    const dx = e.gamma, dy = e.beta - 45, mag = Math.hypot(dx, dy);
    if (mag > 7) {
      // луч из центра холста в сторону наклона → точка на краю
      const cx = W / 2, cy = H / 2, ux = dx / mag, uy = dy / mag;
      const tx = ux ? (ux > 0 ? W - cx : -cx) / ux : Infinity, ty = uy ? (uy > 0 ? H - cy : -cy) / uy : Infinity;
      const t = Math.min(Math.abs(tx), Math.abs(ty));
      TILT.tx = Math.max(0, Math.min(W, cx + ux * t));
      TILT.ty = Math.max(0, Math.min(H, cy + uy * t));
      TILT.mag = Math.min(1, (mag - 7) / 35);
    } else TILT.mag = 0;
    if (!TILT.raf) TILT.raf = requestAnimationFrame(tiltStep);
  }
  function tiltStep() {
    TILT.raf = 0;
    if (!FX.tilt) return;
    if (TILT.x === null) { TILT.x = W / 2; TILT.y = H; }
    // плавно ползёт к цели (по краю), быстрее при сильном наклоне
    const k = 0.08 + 0.17 * (TILT.mag || 0);
    TILT.x += (TILT.tx - TILT.x) * k; TILT.y += (TILT.ty - TILT.y) * k;
    if (!TILT.tx && !TILT.ty) { TILT.x = W / 2; TILT.y = H; }
    GP.epOff.x = TILT.x - W / 2;
    GP.epOff.y = TILT.y - H;
    const now = performance.now();
    if (TILT.mag > 0.35 && now - TILT.lastPulse > 900 - 600 * TILT.mag) {
      TILT.lastPulse = now;
      firePulse(epC.x, epC.y, 0.9 + TILT.mag);
    }
    if (Math.abs(TILT.tx - TILT.x) > 0.5 || Math.abs(TILT.ty - TILT.y) > 0.5 || TILT.mag > 0.35) TILT.raf = requestAnimationFrame(tiltStep);
  }
  function onMotion(e) {
    if (!FX.tilt) return;
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    if (lastAcc) {
      const d = Math.abs(a.x - lastAcc.x) + Math.abs(a.y - lastAcc.y) + Math.abs(a.z - lastAcc.z);
      const now = performance.now();
      if (d > 28 && now - shakeT > 450) {
        shakeT = now; touched();
        for (let i = 0; i < 3; i++) setTimeout(() => firePulse(epC.x, Math.min(epC.y, H - 40), 1.8), i * 120);
        if (navigator.vibrate) navigator.vibrate(20);
      }
    }
    lastAcc = { x: a.x, y: a.y, z: a.z };
  }
  async function tiltToggle() {
    if (FX.tilt) {
      FX.tilt = false;
      GP.epOff = { x: 0, y: 0 };
      return;
    }
    // iPhone: разрешение на датчики — только по нажатию
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) {
        if (await DeviceOrientationEvent.requestPermission() !== "granted") { say("Нужно разрешить доступ к движению"); return; }
      }
      if (typeof DeviceMotionEvent !== "undefined" && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission();
    } catch (err) {}
    if (!FX.listening) {
      window.addEventListener("deviceorientation", onOrient);
      window.addEventListener("devicemotion", onMotion);
      FX.listening = true;
    }
    FX.tilt = true;
    syncModes();
    say("Наклоняй телефон — волны идут следом. Встряхни — всплеск");
  }

  // ---------- ● Ролик: картинка + музыка + знак NL → Поделиться ----------
  const REC_MAX = 15000;
  function recType() {
    const types = ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    return types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
  }
  function recToggle() { FX.rec ? recStop() : recStart(); }

  function recStart() {
    const src = $("#canvas-wrap canvas.p5Canvas");
    if (!src || !window.MediaRecorder || !src.captureStream && !HTMLCanvasElement.prototype.captureStream) { say("Этот браузер не умеет записывать видео"); return; }
    // своя копия кадра: до 720 по короткой стороне + знак NL (запись не зависит от размера экрана)
    const k = Math.min(1, 720 / Math.min(src.width, src.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(src.width * k / 2) * 2; cv.height = Math.round(src.height * k / 2) * 2;
    const c = cv.getContext("2d");
    const logo = typeof NL_LOGO_PATHS !== "undefined" && NL_LOGO_PATHS.length ? NL_LOGO_PATHS.map(d => new Path2D(d)) : null;
    let raf = 0;
    const draw = () => {
      c.fillStyle = typeof bgColor === "string" && bgColor !== "transparent" ? bgColor : "#0F0F0F";
      c.fillRect(0, 0, cv.width, cv.height);
      c.drawImage(src, 0, 0, cv.width, cv.height);
      // знак: логотип NL + DOT WAVES справа снизу
      const m = cv.width * 0.04, lw = cv.width * 0.16, s = lw / 1080;
      c.save(); c.globalAlpha = 0.9;
      if (logo) { c.translate(cv.width - m - lw, cv.height - m - 194 * s); c.scale(s, s); c.fillStyle = "#F7343D"; logo.forEach(p => c.fill(p)); }
      c.restore();
      c.save(); c.globalAlpha = 0.75; c.fillStyle = "#fff";
      c.font = `900 ${Math.round(cv.width * 0.022)}px 'Arial Black', Arial, sans-serif`; c.textAlign = "right"; c.textBaseline = "bottom";
      c.fillText("DOT WAVES", cv.width - m, cv.height - m - (logo ? 194 * s + cv.width * 0.012 : 0));
      c.restore();
      raf = requestAnimationFrame(draw);
    };
    draw();
    const stream = cv.captureStream(30);
    // звук плеера (до громкости — в ролике всегда полный)
    let dest = null;
    if (typeof PLAYER !== "undefined" && PLAYER.node && AUD.ctx) {
      dest = AUD.ctx.createMediaStreamDestination();
      PLAYER.node.connect(dest);
      dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    }
    const type = recType();
    let rec;
    try { rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6e6 } : undefined); }
    catch (e) { cancelAnimationFrame(raf); say("Не получилось начать запись"); return; }
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      cancelAnimationFrame(raf);
      if (dest) try { PLAYER.node.disconnect(dest); } catch (e) {}
      const mime = rec.mimeType || type || "video/webm";
      const blob = new Blob(chunks, { type: mime });
      const ext = /mp4/.test(mime) ? "mp4" : "webm";
      const name = `DotWaves_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.${ext}`;
      FX.rec = null; syncModes();
      if (blob.size > 1000) clipReview(blob, name);      // просмотр: выбрать кадр, сохранить кадр / видео
      else say("Ролик не записался — попробуй ещё раз");
    };
    rec.start(500);
    FX.rec = { rec, t0: performance.now(), stopT: setTimeout(recStop, REC_MAX) };
    if (typeof playerPlaying === "function" && !playerPlaying() && PLAYER.list.length) playerPlay();
    say("Запись… води пальцем, наклоняй — всё попадёт в ролик");
    syncModes();
  }
  function recStop() {
    if (!FX.rec) return;
    clearTimeout(FX.rec.stopT);
    try { FX.rec.rec.stop(); } catch (e) {}
  }

  // ---------- просмотр ролика: бегунок по записи → «Сохранить кадр», «Сохранить видео» ----------
  function clipReview(blob, name) {
    const url = URL.createObjectURL(blob);
    const box = document.createElement("div");
    box.id = "m-clip";
    box.innerHTML = `<div class="sheet">
      <div class="head"><b>Ролик</b><button class="x" aria-label="Закрыть">✕</button></div>
      <video playsinline loop src="${url}"></video>
      <input type="range" min="0" max="1000" step="1" value="0" aria-label="Момент ролика">
      <div class="time">0.0 / 0.0 с · поймай момент бегунком</div>
      <div class="acts"><button class="frame">Сохранить кадр</button><button class="video">Сохранить видео</button></div>
    </div>`;
    document.body.appendChild(box);
    const v = box.querySelector("video"), r = box.querySelector("input"), t = box.querySelector(".time");
    const show = () => { t.textContent = `${v.currentTime.toFixed(1)} / ${(v.duration || 0).toFixed(1)} с · поймай момент бегунком`; };
    v.addEventListener("loadedmetadata", () => {
      // у записей MediaRecorder длительность иногда Infinity, пока не дойти до конца — «пролистываем» один раз
      if (!isFinite(v.duration)) { v.currentTime = 1e6; v.addEventListener("timeupdate", function fix() { v.removeEventListener("timeupdate", fix); v.currentTime = 0; v.play().catch(() => {}); }); }
      else v.play().catch(() => {});
      show();
    });
    v.addEventListener("timeupdate", () => { if (!r.dragging && isFinite(v.duration) && v.duration) r.value = String(Math.round(v.currentTime / v.duration * 1000)); show(); });
    r.addEventListener("pointerdown", () => { r.dragging = true; v.pause(); });
    r.addEventListener("input", () => { if (isFinite(v.duration)) { v.currentTime = +r.value / 1000 * v.duration; show(); } });
    r.addEventListener("change", () => { r.dragging = false; });
    const close = () => { v.pause(); box.remove(); URL.revokeObjectURL(url); };
    box.querySelector(".x").addEventListener("click", close);
    box.querySelector(".video").addEventListener("click", () => window.saveAs(blob, name));
    box.querySelector(".frame").addEventListener("click", () => {
      v.pause();
      const c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext("2d").drawImage(v, 0, 0);
      c.toBlob(b => { if (b) window.saveAs(b, name.replace(/\.(mp4|webm)$/, `_${v.currentTime.toFixed(1)}s.png`)); }, "image/png");
    });
  }

  // ---------- живые сцены: 10 с без касаний ----------
  function idleTick() {
    const idle = performance.now() - FX.idleT;
    // подсказки — по одной, вовремя
    if (idle > 6000 && !FX.hinted.finger && performance.now() > 15000) { FX.hinted.finger = true; say("Проведи пальцем по волнам"); }
    if (!FX.hinted.rec && performance.now() > 40000 && !FX.rec) { FX.hinted.rec = true; say("Сними ролик — кнопка «Ролик» внизу"); }
    // сами меняются цвет и источник — только в публичном демо; в полной версии ничего не трогаем
    if (idle > 10000 && !FX.scene && !FX.rec && window.DW_DEMO) sceneStart();
  }

  function sceneStart() {
    FX.scene = { iv: setInterval(sceneStep, 7000), base: { color: dotColor, ep: { x: GP.epOff.x, y: GP.epOff.y } } };
    sceneStep();
  }
  function sceneStep() {
    const pal = typeof GP_PALETTE !== "undefined" ? GP_PALETTE : ["#FFFFFF", "#F7343D"];
    FX.sceneIdx = (FX.sceneIdx + 1) % pal.length;
    fadeColor(pal[FX.sceneIdx], 1500);
    // источник волн плавно уезжает в новую точку, оттуда — всплеск
    if (!FX.tilt) {
      const to = { x: (Math.random() - 0.5) * W * 0.6, y: -Math.random() * H * 0.5 };
      const from = { x: GP.epOff.x, y: GP.epOff.y }, t0 = performance.now();
      const mv = () => {
        const k = Math.min(1, (performance.now() - t0) / 2000), e = k * k * (3 - 2 * k);
        GP.epOff.x = from.x + (to.x - from.x) * e; GP.epOff.y = from.y + (to.y - from.y) * e;
        if (k < 1 && FX.scene) requestAnimationFrame(mv);
        else if (FX.scene) for (let i = 0; i < 2; i++) setTimeout(() => firePulse(epC.x, epC.y, 1.4), i * 180);
      };
      requestAnimationFrame(mv);
    }
  }
  function sceneStop() {
    const s = FX.scene; FX.scene = null;
    clearInterval(s.iv);
    // картинка остаётся как есть, только источник волн возвращается на место
    if (!FX.tilt) GP.epOff = { x: 0, y: 0 };
  }
  function fadeColor(to, ms) {
    if (typeof hexToRGB !== "function") { dotColor = to; return; }
    const a = hexToRGB(dotColor), b = hexToRGB(to), t0 = performance.now();
    const h = v => Math.round(v * 255).toString(16).padStart(2, "0");
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      dotColor = "#" + [0, 1, 2].map(i => h(a[i] + (b[i] - a[i]) * k)).join("");
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
})();
