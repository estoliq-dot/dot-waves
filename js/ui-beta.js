// =====================================================
// Dot Waves β — другая раскладка того же инструмента (только для beta.html).
// Ничего не пересоздаёт: берёт готовые контролы обычной панели и переносит их
// в верхнюю строку и 4 вкладки. Обработчики и ключи пресетов остаются прежними,
// поэтому пресеты общие с обычной версией (index.html).
// =====================================================
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------- русские подписи (только на экране; ключи пресетов не меняются) ----------
  const LABELS = {
    "Canvas Format": "Формат", "Upload Image (B/W + obstacles #00FF2B)": "Картинка (ч/б; зелёный #00FF2B = препятствия)",
    "Mapping Mode": "Вписать картинку", "Offset X": "Сдвиг X", "Offset Y": "Сдвиг Y", "Zoom": "Масштаб",
    "Particle Count": "Количество точек", "Particle Size": "Размер точек", "Dot Color": "Цвет точек", "Background": "Фон",
    "Particle Shape": "Форма точек", "Renderer": "Отрисовка", "Brush / Eraser Size": "Кисть / ластик",
    "Columns": "Колонок", "Width": "Ширина", "Live Source": "Источник", "Near": "Ближняя граница", "Far": "Дальняя граница",
    "Webcam Sensitivity": "Чувствительность камеры", "Kinect Tilt": "Наклон Kinect", "Kinect Zoom": "Масштаб", "Kinect Offset X": "Сдвиг X",
    "Kinect Offset Y": "Сдвиг Y", "Smoothing": "Сглаживание", "Wave Epicenters": "Откуда идут волны",
    "Wave Mode": "Режим волн", "Wave Count": "Число волн", "Wave Power": "Сила волн", "Music BPM": "Темп, BPM",
    "Beat Sync": "Волн на долю", "Tempo Source": "Источник темпа", "Wave Spacing": "Шаг волн",
    "Video Duration": "Длительность (не больше)", "Audio Input": "Вход звука", "Mic Band": "Полоса частот",
    "Mic Trigger": "Когда толкать волну", "Mic Amount": "Сила реакции", "Mic Sensitivity": "Чувствительность",
    "Mic Release": "Затухание", "MIDI Output": "MIDI-выход", "MIDI Channel": "Канал", "MIDI Quantize": "Квантование",
    "Track": "Трек", "Player Volume": "Громкость плеера",
    "Floor Zones": "Зон пола", "Zone Base Note": "Нота первой зоны", "Enter Note": "Нота «вошёл»",
    "Gesture Base Note": "Нота первого жеста", "Wave Hit Note": "Нота «волна»", "CC Base": "Первый CC", "Mic Wave Speed": "Скорость волны от звука", "Overlay Opacity": "Прозрачность макета", "Logo Color": "Цвет лого",
    "Date": "Дата", "Time": "Время", "Title line 1": "Заголовок 1", "Title line 2": "Заголовок 2", "Venue": "Адрес",
    "Or own overlay PNG (export from Figma)": "Свой макет PNG (экспорт из Figma)", "PNG Export Method": "Куда сохранять PNG",
    "Idle reset": "Сброс, если никто не трогает", "Photo caption": "Подпись на фото", "Gesture sensitivity": "Чувствительность к жестам",
    "Wave Line Color": "Цвет линий", "Wave Line Width": "Толщина линий", "Wave Line Opacity": "Прозрачность линий"
  };
  const CHECKS = {
    "Include image": "С картинкой", "Show mask": "Показывать маску", "Live input on (люди = препятствия)": "Включить",
    "Mirror": "Зеркально", "Hide dots inside people": "Прятать точки внутри людей", "Metronome click": "Щелчок метронома",
    "Mic input on (волны от звука)": "Включить", "Auto level": "Автоуровень",
    "Waves fly out (волна улетает от центра)": "Волна улетает от центра", "Show layout overlay": "Показывать макет",
    "Show grid (Shift+G)": "Сетка из Figma (Shift+G)", "Seamless loop": "Бесшовный цикл",
    "Wave lines": "Линии волн (красные кольца)",
    "Dots move with waves": "Точки тоже двигаются",
    "Skeleton on": "Включить скелет", "Draw skeleton": "Рисовать скелет", "Waves follow body": "Волны идут от человека",
    "NL frame on photo": "Рамка NL на фото",
    "MIDI out on (движения → Ableton)": "Включить MIDI в Ableton", "Floor zones (ноты по полосам)": "Зоны пола (ноты по полосам)",
    "Enter / exit notes": "Нота: вошёл / ушёл", "Gesture notes (скелет)": "Ноты жестов (скелет)",
    "Wave hits person": "Нота: волна задела человека",
    "Waves from player (волны от плеера)": "Волны от плеера", "Auto next": "Следующий трек сам", "Shuffle": "Вперемешку",
    "Phones on (картинка и фото на телефон)": "Телефоны: картинка и фото", "Big QR on screen": "Большой QR на экране", "CC: position, speed, size": "CC: положение, скорость, размер", "Gamepad on": "Геймпад включён", "Rumble on bar": "Вибрация на «раз» такта"
  };
  const BUTTONS = {
    "Pause": "⏸", "Play": "▶", "Render MP4 (60fps)": "Сохранить MP4 · 60 fps", "Render WebM (60fps)": "WebM",
    "Save PNG": "PNG кадра", "Export PNG Sequence (60fps)": "PNG-секвенция", "Regenerate": "Перегенерировать точки",
    "Blank dot field": "Поле точек без картинки", "Reset position": "Сбросить положение", "Capture background": "Снять фон",
    "Clear bg": "Сбросить фон", "Add columns": "Добавить колонки", "Undo": "Отменить", "Clear": "Очистить",
    "Move": "Двигать", "Brush": "Кисть", "Rect": "Прямоуг.", "Erase": "Ластик", "Save": "Сохранить",
    "Delete": "Удалить", "Export file": "В файл", "Import file": "Из файла",
    "Use built-in NL template": "Встроенный макет NL", "Tap (T)": "Tap", "Sync (N)": "Sync",
    "Test pulse (W)": "Пробная волна (W)", "Snapshot (P)": "Снимок (P)", "Photo booth (Shift+P)": "Сделать фото (Shift+P)", "Monitor · lines (M)": "Монитор · линии (M)", "Show controls": "Схема кнопок",
    "Test note": "Пробная нота", "New PIN": "Новый PIN", "All notes off": "Все ноты выкл"
  };
  const OPTIONS = {   // по ключу пресета: значение → подпись
    "Canvas Format": { "1080x1350 (Portrait 4:5)": "4:5 · пост", "1080x1920 (Story 9:16)": "9:16 · сторис", "1080x1080 (Square 1:1)": "1:1 · квадрат", "1920x1080 (Landscape 16:9)": "16:9 · проектор" },
    "Wave Epicenters": { Central: "Снизу по центру", Sides: "Из нижних углов", All: "Все три точки" },
    "Wave Mode": { infinite: "Бесконечный поток", finite: "Пачка волн" },
    "Beat Sync": { "1": "1 волна на долю", "2": "2 волны на долю", "0.5": "1 волна на 2 доли", "0.25": "1 волна на такт" },
    "Mapping Mode": { FIT: "Целиком (FIT)", CROP: "Заполнить (CROP)" },
    "Particle Shape": { circle: "Круг", square: "Квадрат", triangle: "Треугольник" },
    "Video Duration": { "15": "15 секунд", "30": "30 секунд", "60": "60 секунд" },
    "Loop Snap": { bar: "Целые такты", beat: "Целые доли" },
    "PNG Export Method": { folder: "В папку", zip: "ZIP-архивом" },
    "Tempo Source": { manual: "Вручную / Tap", midi: "MIDI Clock (Ableton)" },
    "Mic Trigger": { "0": "Плавно, по громкости" },
    "Idle reset": { "0": "Не сбрасывать", "30": "30 секунд", "45": "45 секунд", "60": "1 минута", "120": "2 минуты" }
  };
  const COLOR_NAMES = {
    "White": "Белый", "NL Red": "Красный NL", "Black": "Чёрный", "Green": "Зелёный", "Paper": "Бумага",
    "Light Blue": "Голубой", "Purple": "Фиолетовый", "Custom": "Свой", "Dark (#0F0F0F)": "Тёмный",
    "Graphite (#1F1F1F)": "Графит", "Transparent": "Прозрачный"
  };

  function translate() {
    $$("#ui label, #export-pop label").forEach(l => {
      if (l.children.length) return;
      const t = LABELS[l.textContent.trim()];
      if (t) l.textContent = t;
    });
    $$(".check span").forEach(s => { const t = CHECKS[s.textContent.trim()]; if (t) s.textContent = " " + t; });
    $$("button").forEach(b => { const t = BUTTONS[b.textContent.trim()]; if (t) b.textContent = t; });
    Object.entries(OPTIONS).forEach(([key, map]) => {
      const sel = $(`[data-preset="${key}"]`);
      if (sel) [...sel.options].forEach(o => { if (map[o.value]) o.textContent = map[o.value]; });
    });
    ["Dot Color", "Background", "Logo Color"].forEach(key => {
      const sel = $(`[data-preset="${key}"]`);
      if (sel) [...sel.options].forEach(o => { if (COLOR_NAMES[o.textContent]) o.textContent = COLOR_NAMES[o.textContent]; });
    });
  }

  // ---------- поиск рядов обычной панели ----------
  const rowByKey = key => {
    const n = $(`#ui [data-preset="${key}"]`);
    if (!n) return null;
    if (n.type === "checkbox") return n.closest(".check");
    return n.closest(".two") || n.closest(".row") || n.closest(".row-flex");
  };
  const rowByLabel = prefix => { const l = $$("#ui label").find(x => x.textContent.trim().startsWith(prefix)); return l ? (l.closest(".two") || l.closest(".row")) : null; };
  const rowByButton = text => { const b = $$("#ui button").find(x => x.textContent.trim().startsWith(text)); return b ? (b.closest(".row-flex") || b.closest(".row")) : null; };
  const checkRow = text => { const s = $$("#ui .check span").find(x => x.textContent.includes(text)); return s ? s.closest(".check") : null; };

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const put = (parent, ...nodes) => nodes.forEach(n => { if (n) parent.appendChild(n); });
  const more = (parent, title = "Тонкие настройки") => { const d = el("details", "beta-more"); d.appendChild(el("summary", "", title)); parent.appendChild(d); return d; };

  // ждём, пока движок построит обычную панель
  const timer = setInterval(() => {
    // переменные движка объявлены через let — их нет в window, проверяем через typeof
    const ready = $("#ui h1") && typeof mp4Btn !== "undefined" && mp4Btn && typeof frameSlider !== "undefined" && frameSlider;
    if (ready) { clearInterval(timer); build(); }
  }, 50);

  function build() {
    const ui = $("#ui"), bar = $("#topbar");

    // разбираем панель на секции по заголовкам
    const sec = {}; let cur = null;
    [...ui.children].forEach(n => {
      if (n.tagName === "H1") { n.remove(); return; }
      if (n.tagName === "H2") { cur = n.textContent.trim(); sec[cur] = []; n.remove(); return; }
      if (cur) sec[cur].push(n);
    });
    const items = prefix => sec[Object.keys(sec).find(k => k.startsWith(prefix))] || [];
    const hints = [];
    Object.values(sec).flat().forEach(n => { if (n.querySelector && n.querySelector(".hint")) hints.push(n); });
    // ещё не разложено: лежит в старой панели и это не подсказка
    const free = n => n.parentElement === ui && !hints.includes(n);

    // ---------- пресеты: компактно сверху ----------
    const presets = el("div", "beta-presets");
    put(presets, ...items("Presets"));
    ui.appendChild(presets);

    // ---------- вкладки ----------
    const TABS = [["look", "Вид"], ["rhythm", "Ритм"], ["live", "Live"], ["poster", "Афиша"]];
    const nav = el("div", "beta-tabs");
    const panes = {};
    TABS.forEach(([id, name]) => {
      const b = el("button", "", name); b.dataset.tab = id; nav.appendChild(b);
      panes[id] = el("div", "beta-pane"); panes[id].dataset.tab = id;
    });
    ui.appendChild(nav);
    TABS.forEach(([id]) => ui.appendChild(panes[id]));
    const showTab = id => {
      TABS.forEach(([t]) => { panes[t].hidden = t !== id; });
      $$("button", nav).forEach(b => b.classList.toggle("active", b.dataset.tab === id));
      try { localStorage.setItem("dw-beta-tab", id); } catch (e) {}
      ui.scrollTop = 0;
    };
    nav.addEventListener("click", e => { const b = e.target.closest("button[data-tab]"); if (b) showTab(b.dataset.tab); });

    // Вид
    const L = panes.look;
    put(L, el("h3", "", "Основа"), rowByButton("Blank dot field"), rowByLabel("Upload Image"), rowByKey("Mapping Mode"));
    const regenRow = el("div", "row"); regenRow.appendChild(regenBtn.elt); L.appendChild(regenRow);
    put(more(L, "Положение картинки"), rowByKey("Offset X"), rowByKey("Offset Y"), rowByKey("Zoom"), rowByButton("Reset position"));
    put(L, el("h3", "", "Точки"), rowByKey("Particle Count"), rowByKey("Particle Size"), rowByKey("Dot Color"), rowByKey("Dot Picker"), rowByKey("Particle Shape"));
    put(more(L), rowByKey("Renderer"));
    put(L, el("h3", "", "Волны"), rowByKey("Wave Spacing"), rowByKey("Wave Power"), rowByKey("Wave Epicenters"), rowByKey("Wave Mode"), rowByKey("Wave Count"),
      rowByKey("Wave Lines"), rowByKey("Wave Lines Move Dots"));
    put(more(L, "Вид линий волн"), rowByKey("Wave Line Color"), rowByKey("Wave Line Width"), rowByKey("Wave Line Opacity"));

    // Ритм
    const R = panes.rhythm;
    if (items("Player").length) {
      R.appendChild(el("h3", "", "Плеер"));
      items("Player").forEach(n => { if (free(n)) R.appendChild(n); });
    }
    put(R, el("h3", "", "Темп"), rowByKey("Tempo Source"), rowByKey("Music BPM"), rowByKey("Beat Sync"), checkRow("Metronome click"), TEMPO.statusEl);
    R.appendChild(el("h3", "", "Реакция на звук"));
    items("Audio Reactive").forEach(n => { if (free(n)) R.appendChild(n); });
    put(more(R), rowByKey("Mic Release"), rowByKey("Mic Auto Level"));

    // Live
    const V = panes.live;
    V.appendChild(el("h3", "", "Люди как препятствия"));
    const thumbRow = kinectPrevCanvas.closest(".row");
    items("Live Input").forEach(n => { if (free(n) && n !== thumbRow) V.appendChild(n); });
    put(more(V, "Подгонка кадра и сглаживание"), rowByKey("Kinect Zoom"), rowByKey("Kinect Offset X"), rowByKey("Kinect Offset Y"),
      rowByKey("Smoothing"), rowByKey("Kinect Mirror"), rowByKey("Kinect Hide Inside"));
    // превью Kinect / камеры — миниатюрой в углу холста, только когда включено
    V.appendChild(el("h3", "", "Скелет (7 точек)"));
    items("Skeleton").forEach(n => { if (free(n)) V.appendChild(n); });
    V.appendChild(el("h3", "", "Геймпад для гостя"));
    items("Gamepad").forEach(n => { if (free(n)) V.appendChild(n); });
    if (items("Phones").length) {
      V.appendChild(el("h3", "", "Телефоны гостей"));
      items("Phones").forEach(n => { if (free(n)) V.appendChild(n); });
    }
    V.appendChild(el("h3", "", "MIDI в Ableton"));
    items("MIDI Out").forEach(n => { if (free(n)) V.appendChild(n); });
    V.appendChild(el("h3", "", "Фотобудка"));
    items("Photo booth").forEach(n => { if (free(n)) V.appendChild(n); });
    const thumb = el("div"); thumb.id = "live-thumb"; thumb.hidden = true;
    thumb.appendChild(kinectPrevCanvas);
    $("#canvas-wrap").appendChild(thumb);
    if (thumbRow) thumbRow.remove();

    // Афиша
    const P = panes.poster;
    P.appendChild(el("h3", "", "Макет афиши"));
    items("Layout preview").forEach(n => { if (free(n)) P.appendChild(n); });
    P.appendChild(el("h3", "", "Колонки-препятствия"));
    items("Columns").forEach(n => { if (free(n)) P.appendChild(n); });

    // ---------- меню экспорта ----------
    const pop = el("div"); pop.id = "export-pop"; pop.hidden = true;
    pop.appendChild(el("h3", "", "Длительность и цикл"));
    const loopGrid = $('[data-preset="Loop Snap"]') && $('[data-preset="Loop Snap"]').closest(".two");
    put(pop, rowByKey("Video Duration"), loopGrid, LOOP.infoEl);
    pop.appendChild(el("h3", "", "Видео"));
    put(pop, mp4Btn.elt.closest(".row"), recordBtn.elt.closest(".row-flex"));
    pop.appendChild(el("h3", "", "Картинки"));
    put(pop, rowByKey("PNG Export Method"), sequenceBtn.elt.closest(".row"));
    document.body.appendChild(pop);

    // ---------- верхняя строка ----------
    // логотип NL — те же векторные контуры, что в рамке фотобудки (sketch.js); в демо их нет — тогда буквы
    const nlLogo = typeof NL_LOGO_PATHS !== "undefined" && NL_LOGO_PATHS.length
      ? `<svg class="nl" viewBox="0 0 1080 194" role="img" aria-label="NL 4X4"><g fill="currentColor">${NL_LOGO_PATHS.map(d => `<path d="${d}"/>`).join("")}</g>` +
        (typeof NL_4X4_PATH === "string" ? `<path d="${NL_4X4_PATH}" fill="#fff"/>` : "") + `</svg>`
      : "<b>NL</b>";
    // под логотипом мелко — DOT WAVES (видно на телефоне; на компьютере рядом остаётся «Dot Waves β»)
    // версия: на компьютере — рядом «Dot Waves v0.x beta», на телефоне — третьей строкой под DOT WAVES
    const verTxt = typeof DW_FULL_LABEL === "string" ? DW_FULL_LABEL : "";   // «v0.x beta · студия» (js/edition.js)
    const brand = el("div", "brand", `<div class="nl-lock">${nlLogo}<i class="dw-cap">${[..."DOT WAVES"].map(ch => `<b>${ch === " " ? "&nbsp;" : ch}</b>`).join("")}</i>` +
      (verTxt ? `<i class="dw-beta">${verTxt.toUpperCase()}</i>` : "") + `</div><span>Dot Waves${verTxt ? ` <small class="dw-ver">${verTxt}</small>` : " β"}</span>`);
    const gPlay = el("div", "grp"); gPlay.appendChild(playBtn.elt);
    const tl = el("div", "timeline");
    const tlRow = frameSlider.elt.closest(".row");
    tl.appendChild(frameSlider.elt);
    labels.frame.elt.style.display = "none"; tl.appendChild(labels.frame.elt);
    const tlText = el("span", "frame"); tl.appendChild(tlText);
    if (tlRow) tlRow.remove();

    const gTempo = el("div", "grp");
    const tapRow = $$(".tempo-row").find(r => r.textContent.includes("Tap"));
    const bpm = el("input", "bpm"); bpm.type = "text"; bpm.inputMode = "decimal"; bpm.title = "Темп — впиши число и нажми Enter";
    const setBpmFromBox = () => {
      const v = parseFloat(bpm.value.replace(",", "."));
      if (isFinite(v)) { bpmSlider.elt.value = String(v); bpmSlider.elt.dispatchEvent(new Event("input", { bubbles: true })); }
      bpm.blur();
    };
    bpm.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") setBpmFromBox(); if (e.key === "Escape") bpm.blur(); });
    bpm.addEventListener("change", setBpmFromBox);
    put(gTempo, tapRow, bpm, el("span", "bpm-unit", "BPM"));

    const gChips = el("div", "grp");
    const chipLive = el("span", "chip", "Kinect"), chipSound = el("span", "chip", "Звук"), chipMidi = el("span", "chip", "MIDI");
    chipLive.title = "Люди как препятствия: клик — включить / выключить";
    chipSound.title = "Реакция на звук: клик — включить / выключить";
    chipMidi.title = "Темп из Ableton (MIDI Clock): клик — включить / выключить";
    const chipPad = el("span", "chip", "Геймпад");
    chipPad.title = "Xbox-геймпад для гостя: клик — открыть настройки";
    chipPad.addEventListener("click", () => showTab("live"));
    const pmChips = typeof playerChips === "function" ? playerChips() : [];   // плеер: ▶/⏸ трек, ⏭ (player.js)
    put(gChips, chipLive, chipSound, ...pmChips, ...(dwHas("midiClock") ? [chipMidi] : []), ...(dwHas("gamepad") ? [chipPad] : []));
    const liveInput = checkRow("Live input on") && checkRow("Live input on").querySelector("input");
    const micInput = checkRow("Mic input on") && checkRow("Mic input on").querySelector("input");
    chipLive.addEventListener("click", () => { if (liveInput) liveInput.click(); showTab("live"); });
    chipSound.addEventListener("click", () => { if (micInput) micInput.click(); showTab("rhythm"); });
    chipMidi.addEventListener("click", () => {
      const s = $('[data-preset="Tempo Source"]');
      if (s) { s.value = s.value === "midi" ? "manual" : "midi"; s.dispatchEvent(new Event("change", { bubbles: true })); }
      showTab("rhythm");
    });

    const gFormat = el("div", "grp");
    const fmtRow = rowByKey("Canvas Format");
    gFormat.appendChild(resSelect.elt);
    if (fmtRow) fmtRow.remove();

    const spacer = el("div"); spacer.style.flex = "1 1 0";
    const bExport = el("button", "export-btn", "⬇ Экспорт"); bExport.title = "MP4 / WebM / PNG, бесшовный цикл";
    const bSnap = el("button", "icon-btn", "Снимок"); bSnap.title = "Сохранить кадр в NAMELESS 4x4 → Dot Waves (P, R3 на геймпаде)";
    bSnap.addEventListener("click", () => { if (typeof takeSnapshot === "function") takeSnapshot(); });
    const bBooth = el("button", "icon-btn", "Фото"); bBooth.title = "Фотобудка: фото в рамке NL (Shift+P, R3 на геймпаде)";
    bBooth.addEventListener("click", () => { if (typeof photoBooth === "function") photoBooth(); });
    const bMon = el("button", "icon-btn", "Монитор"); bMon.title = "Монитор: Kinect красными линиями, в такт волнам (M)";
    bMon.addEventListener("click", () => { if (typeof monToggle === "function") monToggle(); });
    if (typeof MON !== "undefined") MON.btn = bMon;
    const bShow = el("button", "icon-btn", "Проектор"); bShow.title = "Только картинка на весь экран (F)";
    const bHelp = el("button", "icon-btn", "?"); bHelp.title = "Горячие клавиши и подсказки (?)";
    bExport.addEventListener("click", e => { e.stopPropagation(); pop.hidden = !pop.hidden; });
    document.addEventListener("click", e => { if (!pop.hidden && !pop.contains(e.target) && e.target !== bExport) pop.hidden = true; });
    bShow.addEventListener("click", () => toggleShowMode());

    // Проектор: на время показа холст 16:9, при выходе — формат, который был.
    // Подменяем toggleShowMode, чтобы так же работала и клавиша F из движка.
    const PROJECTOR_FORMAT = "1920x1080 (Landscape 16:9)";
    let formatBeforeShow = null;
    const setFormat = v => {
      const s = resSelect.elt;
      if (s.value !== v) { s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }
    };
    const engineToggleShow = window.toggleShowMode;
    window.toggleShowMode = function () {
      // на телефоне (mobile.html) формат не трогаем: «Экран» — та же картинка 9:16 без интерфейса
      if (!document.body.classList.contains("show") && !document.body.classList.contains("mobile")) {
        formatBeforeShow = resSelect.elt.value;
        setFormat(PROJECTOR_FORMAT);
      }
      engineToggleShow();
    };
    // выйти можно по-разному (F, Esc, выход из полноэкранного) — ловим сам факт выхода
    new MutationObserver(() => {
      if (!document.body.classList.contains("show") && formatBeforeShow) {
        const back = formatBeforeShow;
        formatBeforeShow = null;
        setFormat(back);
      }
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

    // справка: горячие клавиши + все подсказки старой панели
    const help = el("div"); help.id = "beta-help"; help.hidden = true;
    const card = el("div", "card", `<h2>Горячие клавиши</h2><div class="keys">
      <kbd>F</kbd><span>Проектор: только картинка на весь экран (Esc — выход)</span>
      <kbd>T</kbd><span>Тап темпа; первый тап — «раз»</span>
      <kbd>N</kbd><span>Реакция на звук: следующий удар — первый</span>
      <kbd>Shift+G</kbd><span>Сетка макета из Figma</span>
      <kbd>⌘Z</kbd><span>Отмена в рисовании колонок</span>
      <kbd>P</kbd><span>Быстрый снимок экрана в NAMELESS 4x4 → Dot Waves</span>
      <kbd>Shift+P</kbd><span>Фотобудка: фото в рамке NL (на геймпаде — R3 или Share)</span>
      <kbd>M</kbd><span>Монитор: Kinect красными линиями глубины, в такт волнам</span>
      <kbd>D</kbd><span>Техническая информация (fps и т.п.)</span>
      <kbd>?</kbd><span>Эта справка</span></div><h2>Подсказки</h2>`);
    hints.forEach(h => card.appendChild(h));
    help.appendChild(card);
    help.addEventListener("click", e => { if (e.target === help) help.hidden = true; });
    document.body.appendChild(help);
    bHelp.addEventListener("click", () => { help.hidden = !help.hidden; });

    put(bar, brand, gPlay, tl, el("div", "sep"), gTempo, el("div", "sep"), gChips, el("div", "sep"), gFormat, spacer, bExport, bSnap,
      ...(dwHas("booth") ? [bBooth] : []), ...(dwHas("monitor") ? [bMon] : []), bShow, bHelp);

    // старая секция Playback: Projector-кнопку заменила верхняя строка, пустые ряды убираем
    items("Playback").forEach(n => { if (n.isConnected && n.parentElement === ui) n.remove(); });
    // всё, что не нашло места, — не теряем: в конец вкладки «Вид»
    Object.values(sec).flat().forEach(n => { if (n.isConnected && n.parentElement === ui && !hints.includes(n)) put(more(L, "Прочее"), n); });

    // ---------- клавиши ----------
    window.addEventListener("keydown", e => {
      const a = document.activeElement;
      const typing = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "range" && a.type !== "checkbox";
      if (e.key === "Escape") { help.hidden = true; pop.hidden = true; }
      if (typing || e.metaKey || e.ctrlKey) return;
      if (e.key === "?") { e.preventDefault(); help.hidden = !help.hidden; }
      if (e.code === "KeyD" && !e.shiftKey) { const d = $("#debug"); d.style.display = d.style.display === "none" ? "" : "none"; }
    });

    // ---------- состояние: чипы, BPM, миниатюра ----------
    $("#debug").style.display = "none";
    const setCls = (el, c) => { if (el.className !== c) el.className = c; };   // писать в страницу, только если изменилось
    const tick = () => {
      const now = performance.now();
      const live = KINECT.enabled ? (KINECT.connected && KINECT.fps > 0 ? "on" : "wait") : "";
      setCls(chipLive, "chip " + live);
      { const lt = KINECT.source === "kinect" ? "Kinect" : "Камера"; if (chipLive.textContent !== lt) chipLive.textContent = lt; }
      setCls(chipSound, "chip " + (AUD.on ? "on" : AUD.err ? "wait" : ""));
      setCls(chipMidi, "chip " + (TEMPO.source === "midi" ? (midiActive(now) ? "on" : "wait") : ""));
      setCls(chipPad, "chip " + (!GP.enabled ? "" : GP.connected ? "on" : "wait"));
      if (document.activeElement !== bpm) bpm.value = fmtBPM(targetBPM);
      if (thumb.hidden !== !KINECT.enabled) thumb.hidden = !KINECT.enabled;
      const N = totalFrames(), L = loopInfo();
      { const tt = `${(simFrame / EXPORT_FPS).toFixed(1)} / ${(N / EXPORT_FPS).toFixed(1)} с` +
        (L ? ` · цикл ${Number.isInteger(L.bars) ? L.bars + " т." : L.beats + " д."}` : ""); if (tlText.textContent !== tt) tlText.textContent = tt; };
    };
    setInterval(tick, 250); tick();

    // движок иногда переписывает подписи кнопок (Play/Pause, прогресс экспорта) — переводим снова
    const mo = new MutationObserver(() => translate());
    [playBtn, mp4Btn, recordBtn, sequenceBtn, saveBtn].forEach(b => mo.observe(b.elt, { childList: true, characterData: true, subtree: true }));

    translate();
    let start = "look";
    try { start = localStorage.getItem("dw-beta-tab") || "look"; } catch (e) {}
    showTab(panes[start] ? start : "look");

    // значения беты при каждом запуске: 1 волна на такт, 80 BPM (пресет потом может их поменять)
    const setCtl = (key, v) => {
      const n = $(`[data-preset="${key}"]`);
      if (!n || n.value === String(v)) return;
      n.value = v;
      n.dispatchEvent(new Event(n.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    };
    setCtl("Beat Sync", "0.25");
    setCtl("Music BPM", "80");

    // сразу живая картинка, а не пустой холст
    if (!img) kinectBlankField();

    // убрать то, чего нет в этой сборке (js/edition.js)
    dwEditionTweak();
  }
})();
