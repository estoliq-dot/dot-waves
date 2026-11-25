// =====================================================
// Dot Waves · ПУБЛИЧНОЕ ДЕМО (подключается только в сборке web-demo/, см. tools/build_web.py)
// Что остаётся: волны, точки, цвета, темп / Tap, своя картинка, камера (люди = препятствия), проектор,
//               реакция на звук (волна улетает от центра), плеер треков, MIDI в Ableton (движения → ноты).
// Что убрано: макет афиши (код вырезан ещё при сборке), пресеты, MIDI Clock, Kinect, геймпад, телефоны-пульт
//             (нужен сервер на Маке сетапа), PNG-секвенция и WebM.
// Экспорт: MP4 и PNG кадра — 720p, не длиннее 10 с, с водяным знаком.
// Грузится после sketch.js и до ui-beta.js.
// =====================================================
(function () {
  "use strict";
  const MAX_SEC = 10, SHORT_SIDE = 720, MARK = "Dot Waves · NAMELESS 4X4";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------- без этих разделов панель строится без них ----------
  window.buildRemoteUI = function () {};   // телефоны гостей работают только с сервером на Маке сетапа
  window.buildPresetUI = function () {};
  window.buildGamepadUI = function () {};
  window.buildLayoutUI = function () {};
  if (typeof GP !== "undefined") GP.enabled = false;
  window.startPNGSequenceExport = () => {};
  window.startVideoRecording = () => {};

  // ---------- длина: не больше 10 с ----------
  const engineTotalFrames = window.totalFrames;
  window.totalFrames = () => Math.min(engineTotalFrames(), MAX_SEC * EXPORT_FPS);

  // ---------- кадр для экспорта: 720p + водяной знак ----------
  const outSize = () => {
    const s = SHORT_SIDE / Math.min(W, H);
    const even = v => Math.max(2, Math.round(v * s / 2) * 2);
    return [even(W), even(H)];
  };
  let out = null;
  function frameCanvas() {
    const src = $("#canvas-wrap canvas.p5Canvas");
    const [w, h] = outSize();
    if (!out) out = document.createElement("canvas");
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    const c = out.getContext("2d");
    c.clearRect(0, 0, w, h);
    c.imageSmoothingQuality = "high";
    if (src) c.drawImage(src, 0, 0, w, h);
    const fs = Math.round(Math.min(w, h) * 0.034), pad = Math.round(fs * 0.9);
    c.font = `900 ${fs}px "Arial Black", Arial, sans-serif`;
    c.textAlign = "right"; c.textBaseline = "bottom";
    c.shadowColor = "rgba(0,0,0,.6)"; c.shadowBlur = fs * 0.4;
    c.fillStyle = "rgba(255,255,255,.82)";
    c.fillText(MARK, w - pad, h - pad);
    c.shadowBlur = 0;
    return out;
  }

  // PNG кадра (на телефоне ui-mobile.js подменяет сохранение, но берёт кадр отсюда же)
  window.saveCanvas = (name, ext) => frameCanvas().toBlob(b => b && saveAs(b, `${name}_demo.png`), "image/png");

  // MP4 — как в движке, только из кадра frameCanvas()
  window.startMp4Export = async function () {
    if (!img || !particles.length) { alert("Сначала загрузите изображение!"); return; }
    if (!("VideoEncoder" in window) || typeof Mp4Muxer === "undefined") {
      alert("Этот браузер не умеет кодировать MP4 (нужен Chrome / Edge / Safari 16.4+)."); return;
    }
    const [w, h] = outSize();
    let config = null;
    for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.420028"]) {
      try {
        const c = { codec, width: w, height: h, bitrate: 6_000_000, framerate: EXPORT_FPS };
        if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break; }
      } catch (e) {}
    }
    if (!config) { alert("H.264 кодировщик недоступен в этом браузере."); return; }
    const muxer = new Mp4Muxer.Muxer({
      target: new Mp4Muxer.ArrayBufferTarget(),
      video: { codec: "avc", width: w, height: h, frameRate: EXPORT_FPS },
      fastStart: "in-memory"
    });
    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: e => { console.error(e); alert(`Ошибка кодирования MP4: ${e.message}`); cleanupExport(); }
    });
    encoder.configure(config);
    mp4 = { encoder, muxer };
    exportMode = "mp4"; isRecording = true; isPlaying = false; simFrame = 0;
    frameSlider.value(0);
    mp4Btn.html("Rendering MP4...");
    setExportButtonsDisabled(true);
  };
  window.captureMp4Frame = function (MAX_FRAMES) {
    if (!mp4 || pngBusy) return;
    if (mp4.encoder.encodeQueueSize > 6) return;
    const us = 1e6 / EXPORT_FPS;
    const frame = new VideoFrame(frameCanvas(), { timestamp: Math.round(simFrame * us), duration: Math.round(us) });
    mp4.encoder.encode(frame, { keyFrame: simFrame % (EXPORT_FPS * 2) === 0 });
    frame.close();
    simFrame++;
    frameSlider.value(simFrame);
    mp4Btn.html(`MP4: ${simFrame}/${MAX_FRAMES}`);
    if (simFrame >= MAX_FRAMES) { pngBusy = true; finishExport(); }
  };

  // ---------- интерфейс: после того как ui-beta.js разложит панель ----------
  function tweak() {
    if (DW_DEMO.done) return;
    DW_DEMO.done = true;
    const hide = n => { if (n) n.remove(); };
    const rowOf = key => { const n = $(`[data-preset="${key}"]`); return n && (n.closest(".two") || n.closest(".row") || n.closest(".row-flex")); };

    // вкладка «Афиша» целиком
    hide($('.beta-tabs button[data-tab="poster"]'));
    hide($('.beta-pane[data-tab="poster"]'));
    const tabs = $(".beta-tabs"); if (tabs) tabs.style.gridTemplateColumns = `repeat(${tabs.children.length}, 1fr)`;
    // пустые заголовки / «тонкие настройки» от убранных разделов
    $$(".beta-pane h3").forEach(h => { if (/Геймпад|Телефоны гостей/.test(h.textContent)) hide(h); });
    $$(".beta-pane details.beta-more").forEach(d => { if (d.children.length <= 1) hide(d); });
    hide($(".beta-presets"));
    // MIDI Clock, Kinect (MIDI в Ableton — остаётся)
    hide(rowOf("Tempo Source"));
    const src = $$("select").find(s => [...s.options].some(o => o.value === "webcam-ai"));
    if (src) {
      const k = [...src.options].find(o => o.value === "kinect"); if (k) k.remove();
      if (KINECT.source === "kinect") { src.value = "webcam-ai"; src.dispatchEvent(new Event("change", { bubbles: true })); }
    }
    // чипы верхней строки: остаётся только камера
    $$("#topbar .chip").forEach(c => { if (!c.classList.contains("pm") && !/Камера|Kinect|Звук/.test(c.textContent)) hide(c); });
    // экспорт: только MP4 и PNG кадра
    hide(recordBtn.elt);
    hide(sequenceBtn.elt.closest(".row")); hide(rowOf("PNG Export Method"));
    $$("#export-pop h3").forEach(h => { if (h.textContent === "Картинки") hide(h); });
    const dur = $('[data-preset="Video Duration"]');
    if (dur) {
      dur.innerHTML = `<option value="${MAX_SEC}">${MAX_SEC} секунд</option>`;
      dur.value = String(MAX_SEC); dur.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const note = document.createElement("div");
    note.className = "hint";
    note.innerHTML = `Демо: видео и PNG — 720p, до ${MAX_SEC} с, с водяным знаком.`;
    const pop = $("#export-pop"); if (pop) pop.appendChild(note);
    // справка: только то, что есть в демо
    $$("#beta-help .hint").forEach(hide);
    $$("#beta-help kbd").forEach(k => { if (/^(N|Shift\+G|⌘Z)$/.test(k.textContent)) { hide(k.nextElementSibling); hide(k); } });
    $$("#beta-help h2").forEach(h => { if (h.textContent === "Подсказки") hide(h); });
    // подпись
    const b = $("#topbar .brand span"); if (b) b.textContent = "Dot Waves · демо";
  }
  window.DW_DEMO = { done: false, tweak, frameCanvas };
  const timer = setInterval(() => {
    if ($("#topbar .brand") && $(".beta-tabs") && typeof recordBtn !== "undefined" && recordBtn) { clearInterval(timer); tweak(); }
  }, 50);
})();
