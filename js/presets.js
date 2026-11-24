// =====================================================
// PRESETS — сохранение / загрузка всех настроек панели
// Контролы помечаются data-preset="<ключ>" (addRow делает это сам по подписи);
// ищем их по всей странице — в бета-интерфейсе часть контролов живёт вне панели (верхняя строка, меню экспорта).
// Хранилище: localStorage (быстрые слоты) + файлы .json (экспорт / импорт).
// =====================================================

const PRESET_STORE = "nl-dotwaves-presets-v1";
const PRESET_VERSION = 1;
let imgSrc = null;  // исходник картинки: dataURL загруженного файла или "blank"
let presetSelectEl, presetNameEl, presetIncludeImg;

// Пометить контрол для пресетов (p5-элемент или DOM)
function presetTag(el, key) {
  const node = el && el.elt ? el.elt : el;
  if (!node) return el;
  const input = /^(INPUT|SELECT|TEXTAREA)$/.test(node.tagName) ? node : node.querySelector("input");
  if (input && input.type !== "file") input.dataset.preset = key;
  return el;
}

// ----- снимок состояния -----
function presetCapture(includeImage) {
  const controls = {};
  document.querySelectorAll("[data-preset]").forEach(n => {
    controls[n.dataset.preset] = n.type === "checkbox" ? n.checked : n.value;
  });
  const state = {
    v: PRESET_VERSION,
    savedAt: new Date().toISOString(),
    controls,
    mask: maskHasPixels() ? maskCanvas.toDataURL("image/png") : null
  };
  if (includeImage && imgSrc) state.image = imgSrc;
  return state;
}

function maskHasPixels() {
  const d = maskCtx.getImageData(0, 0, W, H).data;
  for (let i = 3; i < d.length; i += 16) if (d[i] > 0) return true;
  return false;
}

// ----- применение -----
async function presetApply(state) {
  if (!state || !state.controls) { alert("Это не похоже на пресет Dot Waves."); return; }
  const c = state.controls;

  // в порядке появления в панели: формат холста раньше всего, пипетки после списков цветов
  document.querySelectorAll("[data-preset]").forEach(n => {
    const key = n.dataset.preset;
    if (!(key in c)) return;
    // пипетка имеет смысл, только если в списке выбран Custom (иначе её обработчик перебьёт цвет)
    if (key === "Dot Picker" && c["Dot Color"] !== "Custom") return;
    if (key === "Bg Picker" && c["Background"] !== "Custom") return;

    if (n.type === "checkbox") {
      if (n.checked === !!c[key]) return;
      n.checked = !!c[key];
      n.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      if (n.value === String(c[key])) return;
      n.value = c[key];
      n.dispatchEvent(new Event(n.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    }
  });

  // маска колонок
  maskCtx.clearRect(0, 0, W, H);
  if (state.mask) await drawDataURL(maskCtx, state.mask);

  // картинка
  if (state.image === "blank") {
    kinectBlankField();
  } else if (state.image) {
    await new Promise(res => loadImage(state.image, loaded => {
      img = loaded; imgSrc = state.image;
      simFrame = 0; isPlaying = true; playBtn.html("Pause");
      res();
    }, res));
  }

  clearTimeout(regenTimer);
  if (img) generateParticles();
}

function drawDataURL(ctx, url) {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => { ctx.drawImage(im, 0, 0, W, H); res(); };
    im.onerror = res;
    im.src = url;
  });
}

// ----- localStorage -----
function presetReadStore() {
  try { return JSON.parse(localStorage.getItem(PRESET_STORE)) || {}; } catch (e) { return {}; }
}
function presetWriteStore(all) {
  try { localStorage.setItem(PRESET_STORE, JSON.stringify(all)); return true; }
  catch (e) {
    alert("Не хватило места в браузере (обычно из-за картинки). Сними галку «Include image» или сохрани пресет файлом.");
    return false;
  }
}

function presetRefreshList(selected) {
  const all = presetReadStore();
  const sel = presetSelectEl.elt;
  sel.innerHTML = "";
  const names = Object.keys(all).sort((a, b) => a.localeCompare(b, "ru"));
  sel.add(new Option(names.length ? "— выбери пресет —" : "— пресетов пока нет —", ""));
  names.forEach(n => sel.add(new Option(n + (all[n].image ? "  🖼" : ""), n)));
  sel.value = selected && all[selected] ? selected : "";
}

function presetSave() {
  const name = (presetNameEl.value() || "").trim() || presetSelectEl.value();
  if (!name) { alert("Введи имя пресета."); return; }
  const all = presetReadStore();
  if (all[name] && !confirm(`Перезаписать «${name}»?`)) return;
  all[name] = presetCapture(presetIncludeImg.checked());
  if (presetWriteStore(all)) { presetRefreshList(name); presetNameEl.value(""); }
}

function presetLoadSelected() {
  const name = presetSelectEl.value();
  if (!name) return;
  presetApply(presetReadStore()[name]);
}

function presetDelete() {
  const name = presetSelectEl.value();
  if (!name || !confirm(`Удалить пресет «${name}»?`)) return;
  const all = presetReadStore();
  delete all[name];
  presetWriteStore(all);
  presetRefreshList();
}

// ----- файлы -----
function presetExportFile() {
  const name = (presetNameEl.value() || "").trim() || presetSelectEl.value() || "preset";
  const state = presetCapture(presetIncludeImg.checked());
  state.name = name;
  const blob = new Blob([JSON.stringify(state, null, 1)], { type: "application/json" });
  saveAs(blob, `${name.replace(/[\\/:*?"<>|]+/g, "_")}.dotwaves.json`);
}

function presetImportFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let state;
    try { state = JSON.parse(reader.result); } catch (e) { alert("Файл не читается как JSON."); return; }
    presetApply(state);
    // заодно кладём в быстрые слоты
    const name = state.name || file.name.replace(/\.dotwaves\.json$|\.json$/i, "");
    const all = presetReadStore();
    all[name] = state;
    if (presetWriteStore(all)) presetRefreshList(name);
  };
  reader.readAsText(file);
}

// ----- UI -----
function buildPresetUI() {
  section("Presets");

  presetSelectEl = createSelect().parent(createDiv().addClass("row").parent(ui));
  presetSelectEl.changed(presetLoadSelected);

  const nameRow = createDiv().addClass("row-flex").parent(ui);
  presetNameEl = createInput("").attribute("placeholder", "Имя нового пресета").parent(nameRow);
  presetNameEl.style("flex", "1 1 auto");
  createButton("Save").parent(nameRow).style("flex", "0 0 72px").mousePressed(presetSave);

  presetIncludeImg = createCheckbox(" Include image", true).addClass("check").parent(ui);

  const btns = createDiv().addClass("row-flex").parent(ui);
  createButton("Delete").parent(btns).mousePressed(presetDelete);
  createButton("Export file").parent(btns).mousePressed(presetExportFile);
  const importBtn = createButton("Import file").parent(btns);
  const fileEl = document.createElement("input");
  fileEl.type = "file"; fileEl.accept = ".json,application/json"; fileEl.style.display = "none";
  fileEl.onchange = () => { if (fileEl.files[0]) presetImportFile(fileEl.files[0]); fileEl.value = ""; };
  document.body.appendChild(fileEl);
  importBtn.mousePressed(() => fileEl.click());

  presetRefreshList();
}
