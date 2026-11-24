// =====================================================
// ПУЛЬТ НА ТЕЛЕФОНЕ (remote.html) — живая картинка с проектора, фото, управление по PIN.
// Связь: ws://<Мак>:<порт>/ws → tools/dwhub.py → страница Dot Waves на Маке (remote-stage.js).
// =====================================================
(() => {
  const $ = id => document.getElementById(id);
  const R = { ws: null, id: 0, authed: false, stage: false, frameUrl: "", lastFrame: 0, state: null, sendT: {}, photoWait: false };
  let PIN = "";
  try { PIN = localStorage.getItem("dw-remote-pin") || ""; } catch (e) {}

  // ---------- связь ----------
  function connect() {
    const ws = new WebSocket(`ws://${location.host}/ws`);
    ws.binaryType = "blob";
    R.ws = ws;
    ws.onopen = () => { status(); if (PIN) send({ t: "pin", pin: PIN }); };
    ws.onmessage = e => {
      if (typeof e.data !== "string") return frame(e.data);
      const m = JSON.parse(e.data);
      if (m.t === "hello") { R.id = m.id; R.stage = m.stage; status(); }
      else if (m.t === "stage") { R.stage = m.on; status(); if (!m.on) $("wait").hidden = false; }
      else if (m.t === "state") { R.state = m; R.stage = true; render(); status(); }
      else if (m.t === "auth") auth(m);
      else if (m.t === "photo") photo(m);
      else if (m.t === "toast") toast(m.text);
    };
    ws.onclose = () => { R.ws = null; R.authed = false; status(); setTimeout(connect, 1500); };
  }
  function send(o) { if (R.ws && R.ws.readyState === 1) R.ws.send(JSON.stringify(o)); }

  function status() {
    const on = R.ws && R.ws.readyState === 1;
    $("dot").className = "dot" + (on && R.stage ? " on" : "");
    $("state").textContent = !on ? "нет связи…" : !R.stage ? "проектор выключен" : R.authed ? "пульт открыт" : "смотришь";
  }

  // ---------- картинка ----------
  function frame(blob) {
    const url = URL.createObjectURL(blob);
    const img = $("img");
    const old = R.frameUrl;
    img.onload = () => { if (old) URL.revokeObjectURL(old); };
    img.src = url;
    R.frameUrl = url;
    R.lastFrame = Date.now();
    $("wait").hidden = true;
  }
  setInterval(() => { if (R.lastFrame && Date.now() - R.lastFrame > 4000) $("wait").hidden = false; }, 1000);

  let toastT = 0;
  function toast(text) {
    const t = $("toast");
    t.textContent = text; t.style.opacity = 1;
    clearTimeout(toastT); toastT = setTimeout(() => { t.style.opacity = 0; }, 1800);
  }

  // ---------- фото ----------
  $("shot").onclick = () => {
    if (R.photoWait) return;
    R.photoWait = true;
    $("shot").textContent = "⏳ Снимаю…";
    send({ t: "photo" });
    setTimeout(() => { if (R.photoWait) { R.photoWait = false; $("shot").textContent = "📸 Фото"; toast("Проектор не ответил — ещё раз"); } }, 8000);
  };
  let photoBlob = null;
  async function photo(m) {
    R.photoWait = false;
    $("shot").textContent = "📸 Фото";
    if (m.err || !m.url) { toast(m.err || "Не получилось"); return; }
    $("photoImg").src = m.url;
    $("photo").classList.add("on");
    photoBlob = null;
    // «Поделиться» (сохранить в Фото одним нажатием) — если браузер умеет делиться файлами
    if (navigator.canShare) {
      try {
        const b = await (await fetch(m.url)).blob();
        const f = new File([b], m.url.split("/").pop(), { type: b.type });
        if (navigator.canShare({ files: [f] })) { photoBlob = f; $("share").hidden = false; }
      } catch (e) {}
    }
  }
  $("share").onclick = () => { if (photoBlob) navigator.share({ files: [photoBlob] }).catch(() => {}); };
  $("photoClose").onclick = () => { $("photo").classList.remove("on"); $("share").hidden = true; };

  // ---------- PIN ----------
  $("pinGo").onclick = () => {
    PIN = $("pin").value.trim();
    if (!/^\d{4}$/.test(PIN)) { $("pinErr").textContent = "4 цифры"; return; }
    send({ t: "pin", pin: PIN });
  };
  $("pin").addEventListener("keydown", e => { if (e.key === "Enter") $("pinGo").click(); });
  function auth(m) {
    R.authed = !!m.ok;
    if (R.authed) { try { localStorage.setItem("dw-remote-pin", PIN); } catch (e) {} $("pinErr").textContent = ""; }
    else {
      try { localStorage.removeItem("dw-remote-pin"); } catch (e) {}
      $("pinErr").textContent = m.wait ? "Слишком много попыток — подожди минуту" : m.reset ? "PIN сменили — введи новый" : PIN ? "Неверный PIN" : "";
    }
    $("pinBox").hidden = R.authed;
    $("ctl").hidden = !R.authed;
    status();
    render();
  }
  $("lock").onclick = () => { try { localStorage.removeItem("dw-remote-pin"); } catch (e) {} PIN = ""; location.reload(); };

  // ---------- пульт ----------
  const act = (name, arg) => send({ t: "act", name, arg });
  $("pulse").onclick = () => act("pulse");
  $("tap").onclick = () => act("tap");
  $("play").onclick = () => act("play");
  $("next").onclick = () => act("next");
  $("prev").onclick = () => act("prev");
  $("tracks").onchange = e => act("track", e.target.value);
  $("liveOn").onchange = e => act("live", e.target.checked);
  $("bg").onclick = () => act("bg");
  $("bgClear").onclick = () => act("bgClear");
  $("mon").onclick = () => act("monitor");
  $("vol").oninput = e => { $("volV").textContent = e.target.value + "%"; throttle("vol", () => act("vol", e.target.value / 100)); };

  // ползунки шлём не чаще ~12 раз в секунду, последнее значение — всегда
  function throttle(key, fn) {
    const t = R.sendT[key] || (R.sendT[key] = { last: 0, timer: 0 });
    const now = Date.now();
    clearTimeout(t.timer);
    if (now - t.last > 80) { t.last = now; fn(); }
    else t.timer = setTimeout(() => { t.last = Date.now(); fn(); }, 90);
  }

  let editing = null, editT = 0;     // пока палец на ползунке — не перерисовываем его
  function render() {
    const s = R.state;
    if (!s) return;
    if (s.aspect) $("view").style.aspectRatio = String(s.aspect);
    if (!R.authed) return;

    // контролы
    renderControls($("controls"), s.controls);

    // Kinect / Live
    const L = s.live;
    $("liveBox").hidden = !L;
    if (L) {
      $("liveOn").checked = L.on;
      $("liveStatus").textContent = L.status;
      $("mon").textContent = L.monitor ? "Монитор · линии: выкл" : "Монитор · линии";
      const src = L.source === "kinect" ? "kinect" : "webcam";
      renderControls($("liveControls"), L.controls, c => !c.only || c.only === src);
    }

    // цвет
    const pal = $("palette");
    if (pal.dataset.sig !== s.palette.join()) {
      pal.dataset.sig = s.palette.join();
      pal.innerHTML = "";
      s.palette.forEach(hex => {
        const b = document.createElement("button");
        b.style.background = hex; b.dataset.hex = hex.toLowerCase();
        b.onclick = () => act("color", hex);
        pal.appendChild(b);
      });
    }
    pal.querySelectorAll("button").forEach(b => b.classList.toggle("cur", b.dataset.hex === String(s.color).toLowerCase()));

    // сцены
    $("sceneBox").hidden = !s.scenes.length;
    const sc = $("scenes");
    if (sc.dataset.sig !== s.scenes.join("|")) {
      sc.dataset.sig = s.scenes.join("|");
      sc.innerHTML = "";
      s.scenes.forEach(n => { const b = document.createElement("button"); b.textContent = n; b.onclick = () => act("scene", n); sc.appendChild(b); });
    }

    // плеер
    const p = s.player;
    $("playerBox").hidden = !p || !p.tracks.length;
    if (p && p.tracks.length) {
      $("track").textContent = p.title || `${p.tracks.length} треков`;
      $("play").textContent = p.playing ? "⏸" : "▶";
      if (editing !== "vol" || Date.now() - editT > 1500) { $("vol").value = Math.round(p.vol * 100); $("volV").textContent = Math.round(p.vol * 100) + "%"; }
      const sel = $("tracks");
      if (sel.dataset.sig !== p.tracks.join("|")) {
        sel.dataset.sig = p.tracks.join("|");
        sel.innerHTML = "";
        sel.add(new Option("— выбрать трек —", ""));
        p.tracks.forEach((t, i) => sel.add(new Option(`${i + 1}. ${t}`, String(i))));
      }
      sel.value = p.idx >= 0 ? String(p.idx) : "";
    }
  }
  $("vol").addEventListener("pointerdown", () => { editing = "vol"; editT = Date.now(); });

  // список контролов: перестраиваем, только если поменялся состав; значения — с проектора
  function renderControls(box, list, show = () => true) {
    const sig = list.map(c => c.key + c.type + (c.options ? c.options.length : "")).join("|");
    if (box.dataset.sig !== sig) {
      box.dataset.sig = sig;
      box.innerHTML = "";
      list.forEach(c => box.appendChild(control(c)));
    }
    list.forEach(c => {
      const el = box.querySelector(`[data-key="${CSS.escape(c.key)}"]`);
      if (!el) return;
      const wrap = el.closest("div");
      if (wrap) wrap.hidden = !show(c);
      if (c.type === "range") el.parentElement.querySelector("b").textContent = c.shown || c.value;   // подпись — всегда с проектора
      if (editing === c.key && Date.now() - editT < 1500) return;                                    // ползунок под пальцем не дёргаем
      if (c.type === "range") el.value = c.value;
      else if (c.type === "select") el.value = c.value;
      else if (c.type === "check") el.checked = c.value;
    });
  }

  function control(c) {
    const wrap = document.createElement("div");
    if (c.type === "range") {
      wrap.innerHTML = `<label class="k">${c.label} <b></b></label>`;
      const r = document.createElement("input");
      Object.assign(r, { type: "range", min: c.min, max: c.max, step: c.step, value: c.value });
      r.dataset.key = c.key;
      r.addEventListener("pointerdown", () => { editing = c.key; editT = Date.now(); });
      r.oninput = () => { editing = c.key; editT = Date.now(); throttle(c.key, () => send({ t: "set", key: c.key, value: +r.value })); };
      wrap.appendChild(r);
    } else if (c.type === "select") {
      wrap.innerHTML = `<label class="k">${c.label}</label>`;
      const s = document.createElement("select");
      s.dataset.key = c.key;
      c.options.forEach(([v, t]) => s.add(new Option(t, v)));
      s.onchange = () => send({ t: "set", key: c.key, value: s.value });
      wrap.appendChild(s);
    } else {
      wrap.className = "tog";
      wrap.innerHTML = `<span>${c.label}</span>`;
      const i = document.createElement("input");
      i.type = "checkbox"; i.dataset.key = c.key;
      i.onchange = () => send({ t: "set", key: c.key, value: i.checked });
      wrap.appendChild(i);
    }
    return wrap;
  }

  // экран не гаснет, пока открыто (где поддерживается)
  if (navigator.wakeLock) {
    const lock = () => navigator.wakeLock.request("screen").catch(() => {});
    lock();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) lock(); });
  }

  connect();
})();
