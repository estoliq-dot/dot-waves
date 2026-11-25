// =====================================================
// Dot Waves · телефон (только для mobile.html).
// Работает поверх бета-раскладки (ui-beta.js): ничего в движке не пересоздаёт,
// только переставляет готовые контролы под экран iPhone:
//   • компактная верхняя строка (плей, тап, BPM, звук/камера, экспорт, проектор)
//   • панель — шторкой снизу: вкладки видны всегда, тап по вкладке открывает шторку
//   • сохранение файлов — через меню «Поделиться» (→ «Сохранить видео» в Фото)
//   • то, чего на iPhone нет (Kinect, MIDI, WebM, папка для PNG), — спрятано
// Пресеты те же (localStorage), но живут на телефоне отдельно от Mac.
// =====================================================
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
                  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

  // офлайн: кэш файлов приложения (sw.js). Только на хостинге (https) — Mac-версию на localhost не трогаем.
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  // фронтальная камера по умолчанию (её видно, когда телефон стоит экраном к людям)
  CAM.facing = store.get("dw-m-facing") || "user";

  // ---------- сохранение файлов: вместо скачивания — «Поделиться» ----------
  // iPhone даёт открыть меню «Поделиться» только по нажатию, а видео собирается долго,
  // поэтому сначала показываем карточку «Готово», и уже кнопка в ней открывает меню.
  const saveCard = el("div"); saveCard.id = "m-save"; saveCard.hidden = true;
  saveCard.innerHTML = `<div class="card"><b class="t">Готово</b><span class="n"></span>
    <button class="go">Сохранить / поделиться</button><button class="x">Закрыть</button></div>`;
  let pending = null;
  const fileSaver = window.saveAs;
  window.saveAs = function (blob, name) {
    pending = { blob, name };
    $(".n", saveCard).textContent = `${name} · ${(blob.size / 1048576).toFixed(1)} МБ`;
    saveCard.hidden = false;
  };
  $(".go", saveCard).addEventListener("click", async () => {
    if (!pending) return;
    const { blob, name } = pending;
    const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); saveCard.hidden = true; pending = null; }
      catch (e) { if (e.name !== "AbortError") fileSaver(blob, name); }   // отмена — карточка остаётся, можно ещё раз
    } else {
      fileSaver(blob, name); saveCard.hidden = true; pending = null;
    }
  });
  $(".x", saveCard).addEventListener("click", () => { saveCard.hidden = true; pending = null; });

  // экран не гаснет, пока приложение открыто (живой сет, проектор)
  let wake = null;
  const keepAwake = async () => {
    if (!("wakeLock" in navigator) || document.visibilityState !== "visible" || (wake && !wake.released)) return;
    try { wake = await navigator.wakeLock.request("screen"); } catch (e) {}
  };
  document.addEventListener("visibilitychange", keepAwake);
  document.addEventListener("pointerdown", keepAwake, { passive: true });

  // ждём, пока ui-beta.js построит верхнюю строку и вкладки
  const timer = setInterval(() => {
    if ($("#topbar .brand") && $(".beta-tabs") && typeof resSelect !== "undefined") { clearInterval(timer); build(); }
  }, 50);

  function build() {
    // публичное демо (js/demo.js): сначала его урезания, потом раскладка под телефон
    const demo = window.DW_DEMO || null;
    if (demo) demo.tweak();
    const ui = $("#ui"), bar = $("#topbar"), nav = $(".beta-tabs");
    document.body.appendChild(saveCard);
    // «PNG кадра» в движке идёт через p5 saveCanvas (обычное скачивание) — тоже через «Поделиться»
    window.saveCanvas = (name, ext) => {
      const cv = demo ? demo.frameCanvas() : $("canvas.p5Canvas");
      if (cv) cv.toBlob(b => b && window.saveAs(b, `${name}${demo ? "_demo" : ""}.${ext || "png"}`), "image/png");
    };

    // ---------- верхняя строка ----------
    $(".brand span", bar).textContent = "";
    $$(".sep", bar).forEach(n => n.remove());
    // кнопки ищем по смыслу, а не по порядку: на Mac в строку добавляют новые (Снимок, Фото, Монитор…)
    const bExport = $(".export-btn", bar), iconBtn = t => $$(".icon-btn", bar).find(b => b.textContent.trim() === t);
    const bShow = iconBtn("Проектор"), bHelp = iconBtn("?");
    bExport.textContent = "⬇"; bExport.title = "Экспорт";
    if (bShow) { bShow.textContent = "⛶"; bShow.title = "Проектор"; }
    if (bHelp) bHelp.style.display = "none";
    // остальные текстовые кнопки (Снимок, Фото, Монитор) — в стиле чипов «Камера / Звук»
    $$(".icon-btn", bar).forEach(b => { if (b !== bShow) b.classList.add("m-chip"); });
    const chipMidi = $$(".chip", bar).find(c => c.textContent === "MIDI");
    if (chipMidi) chipMidi.remove();
    // геймпад — настройки во вкладке Live, в строке ему не хватает места
    $$(".chip", bar).forEach(c => { if (c.textContent === "Геймпад") c.remove(); });
    // формат холста — в «Вид», в строке ему тесно
    const fmt = resSelect.elt, fmtGrp = fmt.parentElement;
    const fmtRow = el("div", "row"); fmtRow.appendChild(el("label", "", "Формат")); fmtRow.appendChild(fmt);
    const look = $('.beta-pane[data-tab="look"]');
    look.insertBefore(fmtRow, look.firstChild);
    fmtGrp.remove();
    // высоту строки отдаём в CSS: холст встаёт между строкой и шторкой
    const syncTop = () => document.documentElement.style.setProperty("--m-top", bar.getBoundingClientRect().height + "px");
    new ResizeObserver(syncTop).observe(bar); syncTop();

    // ---------- полотно на весь экран, без чёрных полос ----------
    // 9:16 почти совпадает с экраном телефона, но в Safari (с панелями) экран ниже — полотно вписывалось
    // по высоте и по бокам оставались чёрные полосы. Теперь полотно «накрывает» экран, как обложка в Reels:
    // лишнее по краям чуть уходит за экран. Если пропорции сильно другие (телефон боком) — вписываем целиком.
    const mainEl = $("main"), rootStyle = document.documentElement.style;
    let fitW = 0, fitH = 0;
    const fitCanvas = () => {
      const r = mainEl.getBoundingClientRect();
      if (!r.width || !r.height || !W || !H) return;
      const cover = Math.max(r.width / W, r.height / H), contain = Math.min(r.width / W, r.height / H);
      const s = contain / cover > 0.8 ? cover : contain;   // обрезаем не больше 20 % по одной стороне
      const w = Math.round(W * s), h = Math.round(H * s);
      if (w === fitW && h === fitH) return;
      fitW = w; fitH = h;
      rootStyle.setProperty("--cv-w", w + "px"); rootStyle.setProperty("--cv-h", h + "px");
      document.body.classList.add("m-fit");
    };
    new ResizeObserver(fitCanvas).observe(mainEl);
    addEventListener("resize", fitCanvas);
    // формат холста могут сменить (resizeCanvas) — пересчитать
    const cvEl = $("canvas.p5Canvas");
    if (cvEl) new MutationObserver(fitCanvas).observe(cvEl, { attributes: true, attributeFilter: ["width", "height"] });
    fitCanvas();

    // ---------- шторка ----------
    const head = el("div", "m-head");
    const grab = el("button", "m-grab"); grab.setAttribute("aria-label", "Открыть / закрыть настройки");
    head.appendChild(grab); head.appendChild(nav);
    const scroll = el("div", "m-scroll");
    // пресеты — отдельной вкладкой
    const presets = $(".beta-presets", ui);
    const pPane = el("div", "beta-pane"); pPane.dataset.tab = "presets"; pPane.hidden = true;
    pPane.appendChild(el("h3", "", "Пресеты"));
    if (presets) pPane.appendChild(presets);
    pPane.appendChild(el("div", "hint", "Пресеты хранятся на этом телефоне. Перенести с Mac: там <b>В файл</b>, сюда — <b>Из файла</b>."));
    const pBtn = el("button", "", "Пресеты"); pBtn.dataset.tab = "presets";
    if (!demo) nav.appendChild(pBtn);
    $$(".beta-pane", ui).forEach(p => scroll.appendChild(p));
    if (!demo) scroll.appendChild(pPane);
    ui.innerHTML = ""; ui.appendChild(head); ui.appendChild(scroll);

    const setOpen = open => { document.body.classList.toggle("m-open", open); };
    grab.addEventListener("click", () => setOpen(!document.body.classList.contains("m-open")));
    // свайп по шапке шторки: вверх — открыть, вниз — закрыть
    let y0 = null;
    head.addEventListener("touchstart", e => { y0 = e.touches[0].clientY; }, { passive: true });
    head.addEventListener("touchend", e => {
      if (y0 == null) return;
      const dy = e.changedTouches[0].clientY - y0; y0 = null;
      if (Math.abs(dy) > 30) setOpen(dy < 0);
    }, { passive: true });
    // вкладки: ui-beta переключает свои 4, «Пресеты» — здесь; тап по открытой вкладке — закрыть шторку
    nav.addEventListener("click", e => {
      const b = e.target.closest("button[data-tab]"); if (!b) return;
      const wasActive = b.classList.contains("active") && document.body.classList.contains("m-open");
      if (b.dataset.tab === "presets") {
        $$(".beta-pane", scroll).forEach(p => { p.hidden = p !== pPane; });
        $$("button", nav).forEach(x => x.classList.toggle("active", x === b));
      } else pPane.hidden = true;
      scroll.scrollTop = 0;
      setOpen(!wasActive);
    }, true);   // раньше обработчика беты, чтобы знать, была ли вкладка открыта

    // ---------- чего на iPhone нет ----------
    const rowOf = key => { const n = $(`[data-preset="${key}"]`); return n && (n.closest(".two") || n.closest(".row") || n.closest(".row-flex")); };
    // Kinect — только через мост на Mac
    const src = $('[data-preset="Live Source"]') || $$("select").find(s => [...s.options].some(o => o.value === "webcam-ai"));
    if (src) {
      const k = [...src.options].find(o => o.value === "kinect"); if (k) k.remove();
      if (KINECT.source === "kinect" || (src.value !== "webcam-ai" && src.value !== "webcam-diff")) { src.value = "webcam-ai"; src.dispatchEvent(new Event("change", { bubbles: true })); }
      // источник на телефоне не выбираем: камера просто вкл / выкл (нейросеть находит людей);
      // фронтальная / задняя — кнопкой ⟲ на миниатюре (mobile-extras.js)
      const r = src.closest(".row") || src.parentElement; if (r) r.style.display = "none";
    }
    // откуда идут волны — на телефоне не нужно (источник двигают палец, наклон и живые сцены)
    { const r = rowOf("Wave Epicenters"); if (r) r.style.display = "none"; }
    // MIDI в Ableton — на телефоне не нужен: заголовок и всё до следующего заголовка
    $$(".beta-pane h3").forEach(h => {
      if (h.textContent.trim() !== "MIDI в Ableton") return;
      let n = h.nextElementSibling;
      while (n && n.tagName !== "H3") { const next = n.nextElementSibling; n.style.display = "none"; n = next; }
      h.style.display = "none";
    });
    // MIDI Clock — в Safari на iPhone нет Web MIDI
    if (!navigator.requestMIDIAccess) {
      const ts = $('[data-preset="Tempo Source"]');
      if (ts) { if (ts.value === "midi") { ts.value = "manual"; ts.dispatchEvent(new Event("change", { bubbles: true })); } const r = rowOf("Tempo Source"); if (r) r.style.display = "none"; }
    }
    // WebM (CCapture пишет WebP-кадры, Safari так не умеет)
    if (typeof recordBtn !== "undefined" && recordBtn) recordBtn.elt.style.display = "none";
    // PNG: выбрать папку на iPhone нельзя — только ZIP
    const pm = $('[data-preset="PNG Export Method"]');
    if (pm && !("showDirectoryPicker" in window)) { pm.value = "zip"; pm.dispatchEvent(new Event("change", { bubbles: true })); const r = rowOf("PNG Export Method"); if (r) r.style.display = "none"; }

    // ---------- проектор: выход двойным тапом ----------
    const toast = el("div"); toast.id = "m-toast"; document.body.appendChild(toast);
    let toastT = 0;
    const say = t => { toast.textContent = t; toast.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove("on"), 2200); };
    window.dwSay = say;   // подсказки других модулей (заставка плеера)
    if (bShow) bShow.addEventListener("click", () => { setOpen(false); setTimeout(() => { if (document.body.classList.contains("show")) say("Двойной тап — выход из проектора"); }, 50); });
    let lastTap = 0;
    $("main").addEventListener("pointerup", () => {
      if (!document.body.classList.contains("show")) return;
      const now = performance.now();
      if (now - lastTap < 350) { toggleShowMode(); lastTap = 0; } else { lastTap = now; say("Двойной тап — выход"); }
    });

    // ---------- палец по полотну — волны ----------
    // Касание — волна-кольцо из-под пальца; ведёшь пальцем — волны тянутся следом, по ходу движения,
    // чем быстрее — тем сильнее. Заменяет «двигать картинку пальцем» (на телефоне картинку двигают ползунками);
    // рисование колонн (кисть, прямоугольник, ластик) работает как раньше.
    const layer = $("#mask-layer");
    if (layer) {
      let touch = null;
      const pt = e => { const r = layer.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
      layer.addEventListener("pointerdown", e => {
        if (tool !== "move" || isRecording) return;
        e.stopImmediatePropagation();
        try { layer.setPointerCapture(e.pointerId); } catch (err) {}
        const p = pt(e);
        touch = { id: e.pointerId, lx: p.x, ly: p.y, lt: performance.now() };
        firePulse(p.x, p.y, 1.1);
        if (navigator.vibrate) navigator.vibrate(8);
      }, true);
      layer.addEventListener("pointermove", e => {
        if (!touch || e.pointerId !== touch.id) return;
        e.stopImmediatePropagation();
        const p = pt(e), now = performance.now();
        const dx = p.x - touch.lx, dy = p.y - touch.ly, d = Math.hypot(dx, dy), dt = Math.max(1, now - touch.lt);
        if (d < 55 && !(d > 18 && dt > 110)) return;
        const speed = d / dt * 1000;                                   // px холста в секунду
        firePulse(p.x, p.y, Math.min(1.9, 0.55 + speed / 1400), dx / d, dy / d, 0.7);
        touch.lx = p.x; touch.ly = p.y; touch.lt = now;
      }, true);
      const end = e => { if (touch && e.pointerId === touch.id) { e.stopImmediatePropagation(); touch = null; } };
      layer.addEventListener("pointerup", end, true);
      layer.addEventListener("pointercancel", end, true);
    }

    // ---------- экспорт: меню снизу; во время рендера держим экран включённым ----------
    $$("#export-pop button").forEach(b => b.addEventListener("click", keepAwake));

    // формат при запуске — последний выбранный, в первый раз сторис 9:16 (во весь экран телефона)
    // 16:9 на телефоне не держим: раньше «Экран» мог сохранить его как последний формат
    let want = store.get("dw-m-format") || "1080x1920 (Story 9:16)";
    if (/16:9/.test(want)) want = "1080x1920 (Story 9:16)";
    if (fmt.value !== want && [...fmt.options].some(o => o.value === want)) { fmt.value = want; fmt.dispatchEvent(new Event("change", { bubbles: true })); }
    fmt.addEventListener("change", () => { if (!document.body.classList.contains("show")) store.set("dw-m-format", fmt.value); });
    setOpen(false);
  }
})();
