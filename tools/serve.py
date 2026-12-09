#!/usr/bin/env python3
"""
Локальный сервер Dot Waves (его запускают приложения Dot Waves Студия / Dot Waves Сетап).

  • отдаёт страницы и код с запретом кэша — браузер всегда берёт свежую версию
  • POST /snap  — сохраняет снимок экрана (PNG) в ~/NAMELESS 4x4/Dot Waves/
  • POST /photo — фото для телефона гостя (JPEG) туда же; GET /photo/<имя> — отдать его телефону
  • GET /tracks.json, /tracks/<файл> — плейлист плеера (папка треков, см. TRACK_DIRS), с перемоткой
  • /ws — канал «проектор ↔ телефоны» (tools/dwhub.py)

Слушает всю локальную сеть (телефоны гостей), но из сети открыто только нужное телефону:
remote.html, его скрипт и стили, /ws, /photo/<имя>. Всё остальное — только с этого Мака.
Запуск:  python3 tools/serve.py [порт] [папка]      (--local — слушать только этот Мак)
"""
import http.server, json, mimetypes, os, re, sys, time, urllib.parse
from functools import partial
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dwhub

SNAP_DIR = Path.home() / "NAMELESS 4x4" / "Dot Waves"
SNAP_MAX = 40 * 1024 * 1024
ROOT = Path(__file__).resolve().parent.parent
# где искать треки: папка tracks/ в проекте, иначе NAMELESS 4x4/audio
TRACK_DIRS = [ROOT / "tracks", ROOT.parent / "audio"]
AUDIO_EXT = {".mp3", ".m4a", ".aac", ".wav", ".ogg", ".flac", ".aiff", ".aif"}
PHOTO_RE = re.compile(r"^NL_[\w-]+\.(jpg|png)$")
# что можно открыть с телефона (из сети)
LAN_OK = re.compile(r"^/(remote\.html|js/remote\.js|assets/[\w.-]+|ws|photo/[\w.-]+|favicon\.ico)$")

HUB = None


def track_dir():
    for d in TRACK_DIRS:
        if d.is_dir() and any(f.suffix.lower() in AUDIO_EXT for f in d.iterdir()):
            return d
    return None


def track_list():
    d = track_dir()
    if not d:
        return {"dir": None, "tracks": []}
    files = sorted((f for f in d.iterdir() if f.is_file() and f.suffix.lower() in AUDIO_EXT and not f.name.startswith(".")),
                   key=lambda f: f.name.lower())
    return {"dir": str(d), "tracks": [{"file": f.name, "title": f.stem, "url": "tracks/" + urllib.parse.quote(f.name)}
                                      for f in files]}


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass

    def is_local(self):
        return self.client_address[0] in ("127.0.0.1", "::1")

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ---------- GET ----------
    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if not self.is_local():
            if path == "/" or path == "":
                self.send_response(302)
                self.send_header("Location", "/remote.html")
                self.end_headers()
                return
            if not LAN_OK.match(path):
                return self.send_error(403)
        if path == "/ws":
            role = "stage" if "role=stage" in self.path else "phone"
            HUB.handle(self, role)
            self.close_connection = True
            return
        if path == "/tracks.json":
            return self._json(200, track_list())
        if path.startswith("/tracks/"):
            return self.send_track(urllib.parse.unquote(path[len("/tracks/"):]))
        if path.startswith("/photo/"):
            return self.send_photo(path[len("/photo/"):])
        return super().do_GET()

    def send_file(self, f, ctype, download_name=None):
        size = f.stat().st_size
        start, end = 0, size - 1
        rng = self.headers.get("Range")
        m = re.match(r"bytes=(\d*)-(\d*)", rng or "")
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                start = int(m.group(1))
                if m.group(2):
                    end = min(int(m.group(2)), size - 1)
            else:
                start = max(0, size - int(m.group(2)))
            if start > end:
                self.send_response(416)
                self.send_header("Content-Range", "bytes */%d" % size)
                self.end_headers()
                return
            self.send_response(206)
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
        else:
            self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if download_name:
            self.send_header("Content-Disposition", 'inline; filename="%s"' % download_name)
        self.end_headers()
        try:
            with open(f, "rb") as fh:
                fh.seek(start)
                left = end - start + 1
                while left > 0:
                    chunk = fh.read(min(1 << 16, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def send_track(self, name):
        d = track_dir()
        if not d or "/" in name or name.startswith("."):
            return self.send_error(404)
        f = d / name
        if not f.is_file() or f.suffix.lower() not in AUDIO_EXT:
            return self.send_error(404)
        ctype = mimetypes.guess_type(f.name)[0] or "audio/mpeg"
        self.send_file(f, ctype)

    def send_photo(self, name):
        if not PHOTO_RE.match(name):
            return self.send_error(404)
        f = SNAP_DIR / name
        if not f.is_file():
            return self.send_error(404)
        self.send_file(f, "image/jpeg" if name.endswith(".jpg") else "image/png", name)

    # ---------- POST: снимки (только с этого Мака) ----------
    def do_POST(self):
        path = self.path.split("?")[0]
        if path not in ("/snap", "/photo"):
            return self._json(404, {"ok": False})
        origin = self.headers.get("Origin", "")
        if not self.is_local() or (origin and not (origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:"))):
            return self._json(403, {"ok": False})
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > SNAP_MAX:
            return self._json(413, {"ok": False})
        data = self.rfile.read(n)
        if data.startswith(b"\x89PNG"):
            ext = "png"
        elif data.startswith(b"\xff\xd8"):
            ext = "jpg"
        else:
            return self._json(400, {"ok": False})
        SNAP_DIR.mkdir(parents=True, exist_ok=True)
        name = time.strftime("NL_%Y-%m-%d_%H-%M-%S") + "_%03d.%s" % (int(time.time() * 1000) % 1000, ext)
        (SNAP_DIR / name).write_bytes(data)
        print(("снимок:" if path == "/snap" else "фото для телефона:"), SNAP_DIR / name, flush=True)
        self._json(200, {"ok": True, "file": name, "dir": str(SNAP_DIR), "url": "photo/" + name})


def main():
    global HUB
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    port = int(args[0]) if args else 8765
    root = args[1] if len(args) > 1 else os.getcwd()
    host = "127.0.0.1" if "--local" in sys.argv else "0.0.0.0"
    HUB = dwhub.Hub(port)
    srv = http.server.ThreadingHTTPServer((host, port), partial(Handler, directory=root))
    srv.daemon_threads = True
    info = HUB.info()
    print("Dot Waves: http://localhost:%d" % port + ("  · телефоны: %s  · PIN %s" % (info["url"], HUB.pin) if host != "127.0.0.1" and info["url"] else ""), flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
