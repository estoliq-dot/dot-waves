#!/usr/bin/env python3
"""Сборка Dot Waves для хостинга (запуск: ./build_web.sh).

  mobile.html  (в корне)  — версия для iPhone, всегда выводится из beta.html, руками не править
  web/       — ПОЛНАЯ версия (твоя, секретная ссылка): index.html, beta.html, mobile.html
  web-demo/  — ПУБЛИЧНОЕ ДЕМО: без макета афиши (код вырезан), пресетов, MIDI Clock, Kinect, геймпада, пульта;
               со звуком, плеером треков и MIDI в Ableton;
               экспорт 720p, до 10 с, с водяным знаком (js/demo.js)
"""
import json, re, shutil, sys, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CDN = {
    "https://unpkg.com/ccapture.js@1.1.0/build/CCapture.all.min.js": "vendor/ccapture.all.min.js",
    "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js": "vendor/jszip.min.js",
    "https://cdn.jsdelivr.net/npm/file-saver@2.0.5/dist/FileSaver.min.js": "vendor/FileSaver.min.js",
    "https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.min.js": "vendor/mp4-muxer.min.js",
    "https://cdn.jsdelivr.net/npm/p5@1.9.4/lib/p5.min.js": "vendor/p5.min.js",
}
PHONE_REDIRECT = ('  <!-- с телефона — сразу мобильная версия (?desktop — остаться здесь) -->\n'
                  '  <script>if (/iPhone|iPod|Android.+Mobile/.test(navigator.userAgent) && !/desktop/.test(location.search)) location.replace("mobile.html");</script>\n')


def read(p): return (ROOT / p).read_text(encoding="utf-8")


def must_replace(s, old, new, what):
    if old not in s:
        sys.exit(f"build_web: не нашёл {what} — beta.html/sketch.js поменялись, поправь tools/build_web.py")
    return s.replace(old, new, 1)


def vendorize(html):
    for url, local in CDN.items():
        html = html.replace(url, local)
    return html


def ver(html, name):
    """версия ?v=… у js/<name>, как в beta.html"""
    m = re.search(r'js/[\w-]+\.js\?v=(\d+)', html)
    return f"js/{name}?v={m.group(1) if m else '1'}"


def drop_file_hint(html):
    """подсказка «открыто как файл» нужна только локально"""
    return re.sub(r'\s*<script>\s*// Открыли двойным кликом.*?</script>', "", html, flags=re.S)


def add_demo(html):
    # demo.js — сразу после sketch.js (до ui-beta.js)
    m = re.search(r'(  <script src="js/sketch\.js[^"]*"></script>\n)', html)
    if not m:
        sys.exit("build_web: не нашёл sketch.js в странице")
    return html.replace(m.group(1), m.group(1) + f'  <script src="{ver(html, "demo.js")}"></script>\n', 1)


def mobile_from_beta(beta):
    s = must_replace(beta, '<meta name="viewport" content="width=device-width,initial-scale=1"/>',
        '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"/>\n'
        '  <meta name="apple-mobile-web-app-capable" content="yes"/>\n'
        '  <meta name="mobile-web-app-capable" content="yes"/>\n'
        '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>\n'
        '  <meta name="apple-mobile-web-app-title" content="Dot Waves"/>\n'
        '  <meta name="theme-color" content="#0b0b0b"/>\n'
        '  <link rel="manifest" href="manifest.webmanifest"/>\n'
        '  <link rel="apple-touch-icon" href="assets/icon-180.png"/>', "viewport")
    s = re.sub(r"<title>.*?</title>", "<title>Dot Waves</title>", s, count=1)
    s = vendorize(s)
    m = re.search(r'(  <link rel="stylesheet" href="assets/beta\.css[^"]*"/>\n)', s)
    if not m:
        sys.exit("build_web: не нашёл beta.css")
    s = s.replace(m.group(1), m.group(1) + '  <link rel="stylesheet" href="assets/mobile.css?v=' + ver(s, "x").split("=")[1] + '"/>\n', 1)
    s = must_replace(s, '<body class="beta">', '<body class="beta mobile">', "body.beta")
    s = drop_file_hint(s)
    m = re.search(r'(  <script src="js/ui-beta\.js[^"]*"></script>\n)', s)
    if not m:
        sys.exit("build_web: не нашёл ui-beta.js")
    s = s.replace(m.group(1), m.group(1) +
                  '  <!-- телефон: шторка снизу, компактная верхняя строка, сохранение через «Поделиться» -->\n'
                  f'  <script src="{ver(s, "ui-mobile.js")}"></script>\n'
                  f'  <script src="{ver(s, "mobile-extras.js")}"></script>\n', 1)
    return s


# ---------- вырезаем макет афиши из кода демо ----------
def stub_function(src, name, body):
    m = re.search(r'\nfunction ' + re.escape(name) + r'\s*\([^)]*\)\s*\{', src)
    if not m:
        sys.exit(f"build_web: в sketch.js нет function {name}")
    i, depth = m.end(), 1
    while depth:
        c = src[i]
        if c == "{": depth += 1
        elif c == "}": depth -= 1
        i += 1
    head = src[m.start():m.end()]
    return src[:m.start()] + head + " " + body + " }" + src[i:]


def demo_sketch(src):
    # логотип NL в демо остаётся (угол интерфейса, рамка фотобудки) — вырезается только макет афиши
    for key in ("date", "time", "title1", "title2", "venue"):
        src = re.sub(r'(\n  ' + key + r': )"[^"]*"', r'\1""', src, count=1)
    src = re.sub(r"(let layout = \{\n  show: )true", r"\1false", src, count=1)
    src = stub_function(src, "buildLayoutUI", "")
    src = stub_function(src, "layoutGridTracks", "return [];")
    src = stub_function(src, "layoutGridEdges", "return [];")
    src = stub_function(src, "layoutGridSVG", 'return "";')
    # комментарии целыми строками (там описание сетки и макета) — в демо не нужны
    src = re.sub(r"(?m)^[ \t]*//.*\n", "", src)
    src = stub_function(src, "renderLayout", 'const l = document.getElementById("layout-layer"); if (l) l.innerHTML = "";')
    for bad in ("ЗАНГЕЗИ", "ГОНЧАРНАЯ", "Arial Black", "Figma", "STRETCH"):
        if bad.lower() in src.lower():
            # в публичную сборку не должно попасть ничего от макета афиши — лучше не выложить, чем выложить
            sys.exit(f"build_web: в демо-sketch.js осталось упоминание «{bad}» — публичную сборку не собираю")
    return src


def set_edition(out, edition):
    """js/edition.js в сборке: какая это версия (studio / public). Исходник в корне остаётся setup."""
    f = out / "js" / "edition.js"
    f.write_text(must_replace(f.read_text(encoding="utf-8"), 'let DW_EDITION = "setup";',
                              f'let DW_EDITION = "{edition}";', "строку DW_EDITION в edition.js"), encoding="utf-8")


def check_public(demo):
    """последняя проверка перед выкладкой демо: сборка помечена как public и урезания на месте"""
    problems = []
    if 'let DW_EDITION = "public";' not in (demo / "js" / "edition.js").read_text(encoding="utf-8"):
        problems.append("edition.js не помечен как public")
    for page in ("index.html", "mobile.html"):
        html = (demo / page).read_text(encoding="utf-8")
        if "js/demo.js" not in html: problems.append(f"{page}: нет js/demo.js")
        if "js/edition.js" not in html: problems.append(f"{page}: нет js/edition.js")
    if (demo / "beta.html").exists(): problems.append("в демо лежит beta.html")
    if problems:
        sys.exit("build_web: публичная сборка не прошла проверку — " + "; ".join(problems))


SW_TEMPLATE = '''// Dot Waves · офлайн-кэш для телефона (собирается tools/build_web.py — руками не править).
// Свои файлы: сначала сеть (всегда свежая версия), без сети — из кэша.
// Нейросеть камеры (MediaPipe с CDN): из кэша, если уже скачана.
const CACHE = "dotwaves-%(tag)s";
const SHELL = %(shell)s;
const CDN = ["cdn.jsdelivr.net", "storage.googleapis.com"];

self.addEventListener("install", e => {
  // как addAll, но ответы после редиректа (mobile.html → /mobile) кладём «чистыми»
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => fetch(u).then(r => {
    if (!r.ok) throw new Error(u + " " + r.status);
    return c.put(u, r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r);
  })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(r => {
      // хостинг (Cloudflare Pages) отдаёт mobile.html через редирект на /mobile — такой ответ
      // нельзя вернуть странице как есть (iOS/Chrome покажут ошибку), поэтому пересобираем его
      if (r.redirected) r = new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers });
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: req.mode === "navigate" })));
  } else if (CDN.includes(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok || r.type === "opaque") { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    })));
  }
});
'''


def write_sw(out, mobile_html, tag):
    refs = re.findall(r'(?:src|href)="((?:js|assets|vendor)/[^"]+)"', mobile_html)
    shell = ["mobile.html", "manifest.webmanifest"] + list(dict.fromkeys(refs))
    (out / "sw.js").write_text(SW_TEMPLATE % {"tag": tag, "shell": repr(shell).replace("'", '"')}, encoding="utf-8")


AUDIO_EXT = {".mp3", ".m4a", ".aac", ".wav", ".ogg", ".flac", ".aiff", ".aif"}


def copy_tracks(out):
    """плеер на сайте: треки из tracks/ (или NAMELESS 4x4/audio) + tracks.json — как отдаёт tools/serve.py"""
    src = next((d for d in (ROOT / "tracks", ROOT.parent / "audio")
                if d.is_dir() and any(f.suffix.lower() in AUDIO_EXT for f in d.iterdir())), None)
    files = sorted((f for f in src.iterdir() if f.is_file() and f.suffix.lower() in AUDIO_EXT and not f.name.startswith(".")),
                   key=lambda f: f.name.lower()) if src else []
    (out / "tracks").mkdir(exist_ok=True)
    for f in files:
        shutil.copy(f, out / "tracks" / f.name)
    lst = {"dir": None, "tracks": [{"file": f.name, "title": f.stem, "url": "tracks/" + urllib.parse.quote(f.name)} for f in files]}
    (out / "tracks.json").write_text(json.dumps(lst, ensure_ascii=False), encoding="utf-8")
    return len(files)


def copy_common(out):
    if out.exists():
        shutil.rmtree(out)
    out.mkdir()
    for d in ("assets", "vendor"):
        shutil.copytree(ROOT / d, out / d)
    (out / "js").mkdir()
    shutil.copy(ROOT / "manifest.webmanifest", out)


def main():
    beta = read("beta.html")
    mobile = mobile_from_beta(beta)
    (ROOT / "mobile.html").write_text(mobile, encoding="utf-8")

    # ---------- полная ----------
    full = ROOT / "web"
    copy_common(full)
    for f in (ROOT / "js").glob("*.js"):
        if f.name != "demo.js":
            shutil.copy(f, full / "js")
    shutil.copy(ROOT / "index.html", full)
    (full / "beta.html").write_text(drop_file_hint(beta), encoding="utf-8")
    (full / "mobile.html").write_text(mobile, encoding="utf-8")
    set_edition(full, "studio")
    write_sw(full, mobile, "full-1")
    n_tracks = copy_tracks(full)

    # ---------- демо ----------
    demo = ROOT / "web-demo"
    copy_common(demo)
    for f in (ROOT / "js").glob("*.js"):
        if f.name != "sketch.js":
            shutil.copy(f, demo / "js")
    (demo / "js" / "sketch.js").write_text(demo_sketch(read("js/sketch.js")), encoding="utf-8")
    demo_desktop = add_demo(vendorize(drop_file_hint(beta)))
    demo_desktop = re.sub(r"<title>.*?</title>", "<title>Dot Waves · демо · NAMELESS 4X4</title>", demo_desktop, count=1)
    demo_desktop = demo_desktop.replace('<link rel="icon"', PHONE_REDIRECT + '  <link rel="icon"', 1)
    (demo / "index.html").write_text(demo_desktop, encoding="utf-8")
    demo_mobile = add_demo(mobile)
    (demo / "mobile.html").write_text(demo_mobile, encoding="utf-8")
    write_sw(demo, demo_mobile, "demo-1")
    copy_tracks(demo)
    set_edition(demo, "public")
    check_public(demo)

    print(f"Готово:\n  полная → {full}  (треков в плеере: {n_tracks})\n  демо   → {demo}")


if __name__ == "__main__":
    main()
