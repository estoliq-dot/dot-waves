// =====================================================
// СБОРКИ Dot Waves — единственное место, где решается, что в какой версии есть.
//   setup  — «Сетап»: приложение на Маке для вечеринки (по умолчанию: всё, что запускается локально).
//   studio — «Студия»: закрытый сайт для постеров и анимаций к ним.
//   public — «Демо»: публичный сайт для всех (позже — вход для гостей вечеринки).
// Какая сборка сейчас — строка DW_EDITION ниже; tools/build_web.py сам подставляет её для сайтов
// (web/ → studio, web-demo/ → public). Руками её не менять.
// Новая функция, которой не должно быть везде: добавь ключ в таблицу и проверяй dwHas("ключ").
// =====================================================

let DW_EDITION = "setup";   // ← build_web.py: студия / демо

const DW_EDITIONS = {
  //               название   макет  пресеты Kinect  MIDIClock геймпад гости  фотобудка монитор витрина автотемп
  setup:  { title: "сетап",  layout: 1, presets: 1, kinect: 1, midiClock: 1, gamepad: 1, guests: 1, booth: 1, monitor: 1, showcase: 0, autoTempo: 0 },
  studio: { title: "студия", layout: 1, presets: 1, kinect: 0, midiClock: 0, gamepad: 0, guests: 0, booth: 0, monitor: 0, showcase: 0, autoTempo: 1 },
  public: { title: "демо",   layout: 0, presets: 0, kinect: 0, midiClock: 0, gamepad: 0, guests: 0, booth: 1, monitor: 1, showcase: 1, autoTempo: 1 }
};
// layout     — макет афиши (вкладка «Афиша»); в демо его код ещё и вырезается при сборке
// monitor    — окно «Линии» (Kinect или камера красными изолиниями; на телефоне кнопка «Линии»)
// guests     — телефоны гостей через сервер на Маке (нужен tools/dwhub.py)
// showcase   — витрина: заставка ▶ и музыка сразу, «живые сцены» на телефоне
// autoTempo  — темп волн берётся из играющего трека (на сете темпом рулит диджей: Tap / MIDI Clock)

if (!DW_EDITIONS[DW_EDITION]) throw new Error("edition.js: неизвестная сборка " + DW_EDITION);
const dwHas = f => !!DW_EDITIONS[DW_EDITION][f];
const DW_EDITION_TITLE = DW_EDITIONS[DW_EDITION].title;
// «v0.10.6 beta · студия» — у логотипа, в заголовке панели и в справке, чтобы сборки не путались
const DW_FULL_LABEL = (typeof DW_VERSION_LABEL === "string" ? DW_VERSION_LABEL + " · " : "") + DW_EDITION_TITLE;

// Интерфейс: убрать то, чего нет в этой сборке. Вызывается из ui-beta.js после раскладки панели.
function dwEditionTweak() {
  if (dwEditionTweak.done) return;
  dwEditionTweak.done = true;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const hide = n => { if (n) n.remove(); };
  const rowOf = key => { const n = $(`[data-preset="${key}"]`); return n && (n.closest(".two") || n.closest(".row") || n.closest(".row-flex")); };

  if (!dwHas("layout")) { hide($('.beta-tabs button[data-tab="poster"]')); hide($('.beta-pane[data-tab="poster"]')); }
  const tabs = $(".beta-tabs"); if (tabs) tabs.style.gridTemplateColumns = `repeat(${tabs.children.length}, 1fr)`;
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
  $$(".beta-pane h3").forEach(h => { const f = heads[h.textContent]; if (f && !dwHas(f)) {
    // заголовок и всё до следующего заголовка
    let n = h.nextElementSibling;
    while (n && n.tagName !== "H3") { const next = n.nextElementSibling; n.remove(); n = next; }
    h.remove();
  } });
  $$(".beta-pane details.beta-more").forEach(d => { if (d.children.length <= 1) hide(d); });
}
