#!/usr/bin/env python3
"""
Локальный сервер Dot Waves (его запускают приложения Dot Waves / Dot Waves Beta).

  • отдаёт страницы и код с запретом кэша — браузер всегда берёт свежую версию
  • POST /snap — сохраняет снимок экрана (PNG) в ~/NAMELESS 4x4/Dot Waves/
    (браузер сам не может молча сохранять файлы по кнопке геймпада)

Слушает только 127.0.0.1.   Запуск:  python3 tools/serve.py [порт] [папка]
"""
import http.server, json, os, sys, time
from functools import partial
from pathlib import Path

SNAP_DIR = Path.home() / "NAMELESS 4x4" / "Dot Waves"
SNAP_MAX = 40 * 1024 * 1024


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path.split("?")[0] != "/snap":
            return self._json(404, {"ok": False})
        # только со своих страниц
        origin = self.headers.get("Origin", "")
        if origin and not (origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:")):
            return self._json(403, {"ok": False})
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > SNAP_MAX:
            return self._json(413, {"ok": False})
        data = self.rfile.read(n)
        if not data.startswith(b"\x89PNG"):
            return self._json(400, {"ok": False})
        SNAP_DIR.mkdir(parents=True, exist_ok=True)
        name = time.strftime("NL_%Y-%m-%d_%H-%M-%S") + "_%03d.png" % (int(time.time() * 1000) % 1000)
        (SNAP_DIR / name).write_bytes(data)
        print("снимок:", SNAP_DIR / name, flush=True)
        self._json(200, {"ok": True, "file": name, "dir": str(SNAP_DIR)})


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    root = sys.argv[2] if len(sys.argv) > 2 else os.getcwd()
    http.server.ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=root)).serve_forever()


if __name__ == "__main__":
    main()
