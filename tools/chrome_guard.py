#!/usr/bin/env python3
"""
Сторож окна Dot Waves в Chrome (его запускает лаунчер приложения).

Окно Dot Waves — отдельный экземпляр Chrome со своей иконкой в Dock. Если окно скрыто и кликнуть
по этой иконке, Chrome считает, что обычных окон нет, и открывает ещё одно пустое окно поверх.
Настройкой это не выключается, поэтому сторож следит за окнами этого экземпляра (через локальный
порт отладки Chrome, только 127.0.0.1) и сразу закрывает всё, что не страница Dot Waves,
а окно Dot Waves выводит вперёд.

Запуск:  python3 tools/chrome_guard.py <порт отладки> <адрес страницы, например http://localhost:8765>
"""
import json, sys, time, urllib.request

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 9223
ALLOW = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:8765"
BASE = "http://127.0.0.1:%d" % PORT


def call(path):
    with urllib.request.urlopen(BASE + path, timeout=1) as r:
        return r.read()


def main():
    keep = set()          # окна Dot Waves: их не трогаем, даже если ушли на другой адрес
    seen_ok = False
    fails = 0
    while True:
        try:
            targets = json.loads(call("/json/list"))
            seen_ok, fails = True, 0
        except Exception:
            fails += 1
            # Chrome закрылся (или ещё не запустился) — ждём до 30 с, потом выходим
            if fails > (8 if seen_ok else 120):
                return
            time.sleep(0.25)
            continue
        pages = [t for t in targets if t.get("type") == "page"]
        for t in pages:
            if t.get("url", "").startswith(ALLOW):
                keep.add(t["id"])
        extra = [t for t in pages if t["id"] not in keep and not t.get("url", "").startswith("devtools://")]
        if extra and keep:
            for t in extra:
                try:
                    call("/json/close/" + t["id"])
                    print("закрыл лишнее окно Chrome:", t.get("url", ""), flush=True)
                except Exception:
                    pass
            main_id = next(iter(keep))
            try:
                call("/json/activate/" + main_id)
            except Exception:
                pass
        keep &= {t["id"] for t in pages}
        time.sleep(0.2)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
