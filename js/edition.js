// =====================================================
// СБОРКИ Dot Waves — единственное место, где решается, что в какой версии есть.
//   setup  — «Сетап»: приложение «Dot Waves Сетап» на Маке, для вечеринки — всё открыто.
//   studio — «Студия»: приложение «Dot Waves Студия» на Маке и закрытый сайт — постеры и анимации к ним;
//            всё для вечеринки свёрнуто во вкладку «Вечеринка» (раскрывается кликом).
//   public — «Демо»: публичный сайт для всех (позже — вход для гостей вечеринки).
// Какая сборка сейчас — строка DW_EDITION ниже. Для сайтов её подставляет tools/build_web.py
// (web/ → studio, web-demo/ → public), руками её не менять. На Маке студию включает адрес с ?studio
// (так открывает приложение «Студия») — только локально: на сайтах сборка зашита и адресом не меняется.
// Новая функция, которой не должно быть везде: добавь ключ в таблицу и проверяй dwHas("ключ").
// =====================================================

let DW_EDITION = "setup";   // ← build_web.py: студия / демо

const DW_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // открыто с Мака (сервер tools/serve.py)
if (DW_EDITION === "setup" && DW_LOCAL && /[?&]studio\b/.test(location.search)) DW_EDITION = "studio";

// 1 — есть; 0 — нет; "mac" — только на Маке (на сайте не работает или не нужно), в студии — внутри «Вечеринки»;
// "fold" — свёрнуто во вкладку «Вечеринка»
const DW_EDITIONS = {
  //               название   макет      пресеты     Kinect        MIDI Clock       геймпад         гости          фотобудка     монитор         вечеринка    витрина      автотемп
  setup:  { title: "сетап",  layout: 1, presets: 1, kinect: 1,     midiClock: 1,     gamepad: 1,     guests: 1,     booth: 1,     monitor: 1,     party: 1,      showcase: 0, autoTempo: 0 },
  studio: { title: "студия", layout: 1, presets: 1, kinect: "mac", midiClock: "mac", gamepad: "mac", guests: "mac", booth: "mac", monitor: "mac", party: "fold", showcase: 0, autoTempo: 1 },
  public: { title: "демо",   layout: 0, presets: 0, kinect: 0,     midiClock: 0,     gamepad: 0,     guests: 0,     booth: 1,     monitor: 1,     party: 1,      showcase: 1, autoTempo: 1 }
};
// layout     — макет афиши (вкладка «Афиша»); в демо его код ещё и вырезается при сборке
// monitor    — окно «Линии» (Kinect или камера красными изолиниями; на телефоне кнопка «Линии»)
// guests     — телефоны гостей через сервер на Маке (нужен tools/dwhub.py)
// party      — вкладка Live: камера и Kinect, скелет, геймпад, гости, MIDI в Ableton, фотобудка; в студии она
//              называется «Вечеринка», туда же переезжают плеер, реакция на звук и MIDI Clock,
//              а их кнопки в верхней строке скрыты, пока «Вечеринку» не откроешь
// showcase   — витрина: заставка ▶ и музыка сразу, «живые сцены» на телефоне
// autoTempo  — темп волн берётся из играющего трека (на сете темпом рулит диджей: Tap / MIDI Clock)

if (!DW_EDITIONS[DW_EDITION]) throw new Error("edition.js: неизвестная сборка " + DW_EDITION);
const dwVal = f => { const v = DW_EDITIONS[DW_EDITION][f]; return v === "mac" ? (DW_LOCAL ? 1 : 0) : v; };
const dwHas = f => !!dwVal(f);
const dwFolded = f => dwVal(f) === "fold";
const DW_EDITION_TITLE = DW_EDITIONS[DW_EDITION].title;
// «v0.10.7 beta · студия» — у логотипа, в заголовке панели и в справке, чтобы сборки не путались
const DW_FULL_LABEL = (typeof DW_VERSION_LABEL === "string" ? DW_VERSION_LABEL + " · " : "") + DW_EDITION_TITLE;

// Интерфейс: убрать то, чего нет в этой сборке, и свернуть «Вечеринку». Вызывается из ui-beta.js после раскладки панели.
function dwEditionTweak() {
  if (dwEditionTweak.done) return;
  dwEditionTweak.done = true;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const hide = n => { if (n) n.remove(); };
  const rowOf = key => { const n = $(`[data-preset="${key}"]`); return n && (n.closest(".two") || n.closest(".row") || n.closest(".row-flex")); };
  // заголовок h3 и всё после него до следующего заголовка
  const section = h => { const out = [h]; let n = h.nextElementSibling; while (n && n.tagName !== "H3") { out.push(n); n = n.nextElementSibling; } return out; };

  if (!dwHas("layout")) { hide($('.beta-tabs button[data-tab="poster"]')); hide($('.beta-pane[data-tab="poster"]')); }
  if (!dwHas("presets")) hide($(".beta-presets"));
  if (!dwHas("midiClock")) hide(rowOf("Tempo Source"));
  if (!dwHas("kinect")) {
    const src = $$("select").find(s => [...s.options].some(o => o.value === "webcam-ai"));
    if (src) {
      const k = [...src.options].find(o => o.value === "kinect"); if (k) k.remove();
      if (typeof KINECT !== "undefined" && KINECT.source === "kinect") { src.value = "webcam-ai"; src.dispatchEvent(new Event("change", { bubbles: true })); }
    }
  }
  if (!dwHas("gamepad") && typeof GP !== "undefined") GP.enabled = false;
  const heads = { "Геймпад для гостя": "gamepad", "Телефоны гостей": "guests", "Фотобудка": "booth" };
  $$(".beta-pane h3").forEach(h => { const f = heads[h.textContent]; if (f && !dwHas(f)) section(h).forEach(n => n.remove()); });

  // ---------- студия: всё для вечеринки — в свёрнутую вкладку «Вечеринка» ----------
  if (dwFolded("party")) {
    document.body.classList.add("dw-studio");
    const nav = $(".beta-tabs"), btn = $('.beta-tabs button[data-tab="live"]');
    const V = $('.beta-pane[data-tab="live"]'), R = $('.beta-pane[data-tab="rhythm"]');
    if (nav && btn && V) {
      btn.textContent = "Вечеринка";
      btn.classList.add("dw-party-tab");
      btn.title = "Камера и Kinect, звук, плеер, гости, MIDI — для вечеринки. В студии свёрнуто: открой, когда нужно";
      nav.appendChild(btn);   // последней вкладкой
      // из «Ритма» остаётся темп и цикл; плеер, реакция на звук и MIDI Clock — в «Вечеринку»
      const keep = [...V.children];
      if (R) $$('.beta-pane[data-tab="rhythm"] h3').forEach(h => { if (/^(Плеер|Реакция на звук)$/.test(h.textContent)) section(h).forEach(n => V.appendChild(n)); });
      const clock = rowOf("Tempo Source");
      if (clock) { const h = document.createElement("h3"); h.textContent = "Темп из Ableton"; V.append(h, clock); }
      const note = document.createElement("p");
      note.className = "dw-party-note";
      note.textContent = "В студии это свёрнуто. Кнопки камеры, звука и плеера наверху появятся, пока открыта эта вкладка.";
      V.insertBefore(note, keep[0] || null);
      // вкладка открыта — видны и её кнопки наверху; ушёл на другую — снова только постер
      const sync = () => document.body.classList.toggle("dw-party-open", btn.classList.contains("active"));
      new MutationObserver(sync).observe(btn, { attributes: true, attributeFilter: ["class"] });
      if (btn.classList.contains("active")) { const look = $('.beta-tabs button[data-tab="look"]'); if (look) look.click(); }
      sync();
    }
    // верхняя строка: чипы (камера, звук, плеер, MIDI, геймпад), фото и монитор — часть «Вечеринки»
    // метка — атрибутом: классы чипов ui-beta.js переписывает каждый кадр
    $$("#topbar .chip").forEach(c => { c.dataset.party = "1"; });
    $$("#topbar .icon-btn").forEach(b => { if (/^(Фото|Монитор)$/.test(b.textContent.trim())) b.dataset.party = "1"; });
  }

  const tabs = $(".beta-tabs"); if (tabs) tabs.style.gridTemplateColumns = `repeat(${tabs.children.length}, 1fr)`;
  $$(".beta-pane details.beta-more").forEach(d => { if (d.children.length <= 1) hide(d); });
}
