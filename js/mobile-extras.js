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
    bar.innerHTML = `<button data-m="tilt"><i>📱</i>Наклон</button><button data-m="cam"><i>🙋</i>Я в кадре</button>` +
      `<button data-m="rec" class="rec"><i>●</i><span>Ролик</span></button>`;
    $("main").appendChild(bar);
    bar.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      touched();
      if (b.dataset.m === "tilt") tiltToggle();
      if (b.dataset.m === "cam") camToggle();
      if (b.dataset.m === "rec") recToggle();
      syncModes();
    });
    setInterval(syncModes, 500);

    // ---------- камера: переворот на миниатюре, задняя без зеркала ----------
    const thumb = $("#live-thumb");
    if (thumb) {
      const flip = document.createElement("button");
      flip.className = "m-flip"; flip.textContent = "⟲"; flip.title = "Фронтальная / задняя камера";
      flip.addEventListener("click", e => { e.stopPropagation(); touched(); camFlip(); });
      thumb.appendChild(flip);
    }
    camMirror();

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
    if (n.checked) { camMirror(); say("Встань в кадр — волны будут огибать тебя"); }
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
  function onOrient(e) {
    if (!FX.tilt || e.gamma == null) return;
    const clamp = v => Math.max(-1, Math.min(1, v));
    // держим телефон под ~45°: наклон влево-вправо — X, к себе / от себя — Y
    GP.epOff.x = clamp(e.gamma / 35) * W * 0.45;
    GP.epOff.y = -clamp((e.beta - 45) / 30) * H * 0.55;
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
      if (blob.size > 1000) window.saveAs(blob, name);   // карточка «Поделиться / Сохранить» (ui-mobile.js)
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

  // ---------- живые сцены: 10 с без касаний ----------
  function idleTick() {
    const idle = performance.now() - FX.idleT;
    // подсказки — по одной, вовремя
    if (idle > 6000 && !FX.hinted.finger && performance.now() > 15000) { FX.hinted.finger = true; say("Проведи пальцем по волнам 〰"); }
    if (!FX.hinted.rec && performance.now() > 40000 && !FX.rec) { FX.hinted.rec = true; say("Сними ролик — кнопка ● внизу"); }
    if (idle > 10000 && !FX.scene && !FX.rec) sceneStart();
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
