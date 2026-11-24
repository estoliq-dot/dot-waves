#!/usr/bin/env python3
"""
Kinect v1 -> WebSocket bridge (без внешних зависимостей, только stdlib + libfreenect).

Всегда шлёт карту глубины 320x240, Uint16 little-endian, в миллиметрах (0 = нет данных), ~30 к/с.
Команда "tilt:<градусы>" (−27…27) — наклонить Kinect встроенным мотором.
По запросу браузера (текст "rgb:1") — ещё и цветной кадр с камеры Kinect для скелета (pose.js):
320x240, три плоскости подряд R, G, B (230400 байт). Глубина тогда выравнивается под цветную камеру
(FREENECT_DEPTH_REGISTERED), чтобы точки скелета ложились на силуэт. "rgb:0" — обратно только глубина.
Браузер различает кадры по длине. ws://localhost:8766

Запуск:  python3 kinect/kinect_bridge.py
"""
import array, base64, ctypes, hashlib, os, socket, struct, sys, threading, time

PORT = 8766
W, H = 320, 240
DEPTH_MM = 5          # FREENECT_DEPTH_MM
DEPTH_REGISTERED = 4  # FREENECT_DEPTH_REGISTERED: мм, выровнено под цветную камеру
VIDEO_RGB = 0         # FREENECT_VIDEO_RGB
LIB_PATHS = ["/usr/local/lib/libfreenect_sync.dylib", "/opt/homebrew/lib/libfreenect_sync.dylib"]

# Лаунчер (.app) может стартовать под Rosetta (x86_64), а Homebrew на Apple Silicon
# ставит libfreenect только arm64 — тогда перезапускаемся нативно.
if sys.platform == "darwin" and os.uname().machine == "x86_64" and not os.environ.get("NL_ARM64_REEXEC"):
    try:
        import subprocess
        native = subprocess.run(["/usr/sbin/sysctl", "-n", "sysctl.proc_translated"],
                                capture_output=True, text=True).stdout.strip() == "1"
    except Exception:
        native = False
    if native and os.path.exists("/opt/homebrew/lib/libfreenect_sync.dylib"):
        os.environ["NL_ARM64_REEXEC"] = "1"
        os.execv("/usr/bin/arch", ["/usr/bin/arch", "-arm64", sys.executable, "-u"] + sys.argv)

# ---------- Kinect ----------
lib = None
for p in LIB_PATHS:
    try:
        lib = ctypes.CDLL(p)
        break
    except OSError as e:
        if os.path.exists(p):
            print("не удалось загрузить", p, "->", e, flush=True)
if lib is None:
    sys.exit("libfreenect_sync не найден. Установи: brew install libfreenect")

_args = [ctypes.POINTER(ctypes.c_void_p), ctypes.POINTER(ctypes.c_uint32), ctypes.c_int, ctypes.c_int]
lib.freenect_sync_get_depth.argtypes = _args
lib.freenect_sync_get_video.argtypes = _args
lib.freenect_sync_set_tilt_degs.argtypes = [ctypes.c_int, ctypes.c_int]

DEPTH_BYTES = W * H * 2
RGB_BYTES = W * H * 3
STALL_SEC = 4.0

latest = {"depth": None, "rgb": None}
frame_id = 0
cond = threading.Condition()
running = True
rgb_wanted = set()      # клиенты, которым нужен цвет
mode_changed = threading.Event()
tilt_target = None      # наклон мотора, градусы (−27…27); None — не трогаем
current_child = None    # процесс захвата: только он может говорить с Kinect


def send_tilt():
    """Передать наклон в процесс захвата (мотор управляется тем же соединением, что камера)."""
    c = current_child
    if c is None or tilt_target is None:
        return
    try:
        c.stdin.write(("tilt:%d\n" % tilt_target).encode())
        c.stdin.flush()
    except (OSError, ValueError):
        pass


def capture_child(with_rgb):
    """Дочерний процесс: читает Kinect и пишет записи в stdout: глубина [+ цвет]."""
    import select
    ptr, ts = ctypes.c_void_p(), ctypes.c_uint32()
    out = sys.stdout.buffer
    dfmt = DEPTH_REGISTERED if with_rgb else DEPTH_MM
    while True:
        # команды от родителя: "tilt:<градусы>"
        while select.select([sys.stdin], [], [], 0)[0]:
            line = sys.stdin.readline()
            if not line:
                break
            if line.startswith("tilt:"):
                try:
                    deg = max(-27, min(27, int(line[5:])))
                    rc = lib.freenect_sync_set_tilt_degs(deg, 0)
                    sys.stderr.write("tilt %d° -> %s\n" % (deg, "ok" if rc == 0 else "ошибка %d" % rc))
                    sys.stderr.flush()
                except ValueError:
                    pass
        if lib.freenect_sync_get_depth(ctypes.byref(ptr), ctypes.byref(ts), 0, dfmt) != 0:
            time.sleep(0.5)
            continue
        full = array.array("H")
        full.frombytes(ctypes.string_at(ptr.value, 640 * 480 * 2))
        small = array.array("H")
        for r in range(0, 480, 2):  # даунсэмпл 2x
            small.extend(full[r * 640:(r + 1) * 640:2])
        rec = small.tobytes()
        if with_rgb:
            if lib.freenect_sync_get_video(ctypes.byref(ptr), ctypes.byref(ts), 0, VIDEO_RGB) != 0:
                time.sleep(0.2)
                continue
            px = ctypes.string_at(ptr.value, 640 * 480 * 3)
            planes = []
            for c in range(3):                      # R, G, B отдельно — срезы с шагом идут в C, быстро
                ch = px[c::3]
                planes.append(b"".join(ch[r * 640:(r + 1) * 640:2] for r in range(0, 480, 2)))
            rec += b"".join(planes)
        out.write(rec)
        out.flush()


def capture_loop():
    """Сторож: Kinect v1 на macOS через раз зависает при старте —
    если кадров нет STALL_SEC секунд, убиваем захват и запускаем заново.
    Так же перезапускаем захват, когда браузер включает / выключает цвет."""
    global frame_id
    import select, subprocess
    restarts = 0
    while running:
        with_rgb = bool(rgb_wanted)
        mode_changed.clear()
        args = [sys.executable, "-u", __file__, "--capture"] + (["--rgb"] if with_rgb else [])
        global current_child
        child = subprocess.Popen(args, stdout=subprocess.PIPE, stdin=subprocess.PIPE)
        current_child = child
        send_tilt()                      # после перезапуска захвата — тот же наклон
        rec_bytes = DEPTH_BYTES + (RGB_BYTES if with_rgb else 0)
        fd = child.stdout.fileno()
        buf = bytearray()
        last_ok = time.time()
        got_any = False
        stalled = False
        while running and not mode_changed.is_set():
            r, _, _ = select.select([fd], [], [], 0.5)
            if r:
                chunk = os.read(fd, 1 << 19)
                if not chunk:
                    break
                buf += chunk
                while len(buf) >= rec_bytes:
                    rec = bytes(buf[:rec_bytes])
                    del buf[:rec_bytes]
                    last_ok = time.time()
                    if not got_any:
                        got_any = True
                        print("● Kinect: кадры идут" + (" + цвет" if with_rgb else "") +
                              (" (после перезапуска %d)" % restarts if restarts else ""), flush=True)
                    with cond:
                        latest["depth"] = rec[:DEPTH_BYTES]
                        latest["rgb"] = rec[DEPTH_BYTES:] if with_rgb else None
                        frame_id += 1
                        cond.notify_all()
            if time.time() - last_ok > STALL_SEC:
                stalled = True
                break
        child.kill()
        child.wait()
        if running and stalled:
            restarts += 1
            print("! Kinect молчит — перезапуск захвата (%d)" % restarts, flush=True)
            time.sleep(0.5)
        elif running:
            print("● режим: " + ("глубина + цвет" if rgb_wanted else "только глубина"), flush=True)


# ---------- минимальный WebSocket-сервер ----------
GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def ws_frame(payload):
    n = len(payload)
    if n < 126:
        head = struct.pack("!BB", 0x82, n)
    elif n < 65536:
        head = struct.pack("!BBH", 0x82, 126, n)
    else:
        head = struct.pack("!BBQ", 0x82, 127, n)
    return head + payload


def recv_exact(conn, n):
    data = b""
    while len(data) < n:
        chunk = conn.recv(n - len(data))
        if not chunk:
            raise OSError("closed")
        data += chunk
    return data


def read_messages(conn, on_text):
    """Читает кадры от браузера (они замаскированы), текстовые отдаёт в on_text."""
    while True:
        b0, b1 = recv_exact(conn, 2)
        op, n = b0 & 0x0F, b1 & 0x7F
        if n == 126:
            n = struct.unpack("!H", recv_exact(conn, 2))[0]
        elif n == 127:
            n = struct.unpack("!Q", recv_exact(conn, 8))[0]
        mask = recv_exact(conn, 4) if b1 & 0x80 else b"\0\0\0\0"
        payload = bytes(c ^ mask[i % 4] for i, c in enumerate(recv_exact(conn, n)))
        if op == 8:
            return
        if op == 1:
            on_text(payload.decode("utf-8", "ignore").strip())


def client(conn, addr):
    me = object()
    try:
        req = b""
        while b"\r\n\r\n" not in req:
            chunk = conn.recv(4096)
            if not chunk:
                return
            req += chunk
        key = None
        for line in req.decode("latin1").split("\r\n"):
            if line.lower().startswith("sec-websocket-key:"):
                key = line.split(":", 1)[1].strip()
        if not key:
            conn.sendall(b"HTTP/1.1 400 Bad Request\r\n\r\nKinect bridge: connect via WebSocket\r\n")
            return
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        conn.sendall(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                      "Sec-WebSocket-Accept: %s\r\n\r\n" % accept).encode())
        print("+ браузер подключён", addr[0], flush=True)

        alive = [True]

        def on_text(msg):
            global tilt_target
            if msg.startswith("tilt:"):
                try:
                    tilt_target = max(-27, min(27, int(float(msg[5:]))))
                except ValueError:
                    return
                print("● наклон Kinect: %d°" % tilt_target, flush=True)
                send_tilt()
                return
            want = msg == "rgb:1"
            if msg not in ("rgb:1", "rgb:0"):
                return
            before = bool(rgb_wanted)
            (rgb_wanted.add if want else rgb_wanted.discard)(me)
            if bool(rgb_wanted) != before:
                mode_changed.set()

        def reader():
            try:
                read_messages(conn, on_text)
            except OSError:
                pass
            alive[0] = False
            with cond:
                cond.notify_all()

        threading.Thread(target=reader, daemon=True).start()

        last = -1
        while alive[0] and running:
            with cond:
                cond.wait_for(lambda: frame_id != last or not alive[0], timeout=1.0)
                depth, rgb, last = latest["depth"], latest["rgb"], frame_id
            if depth and alive[0]:
                conn.sendall(ws_frame(depth))
                if rgb and me in rgb_wanted:
                    conn.sendall(ws_frame(rgb))
    except OSError:
        pass
    finally:
        if me in rgb_wanted:
            rgb_wanted.discard(me)
            mode_changed.set()
        conn.close()
        print("- браузер отключён", addr[0], flush=True)


def main():
    global running
    threading.Thread(target=capture_loop, daemon=True).start()
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", PORT))
    srv.listen(4)
    print("Kinect bridge: ws://localhost:%d  (%dx%d мм, Ctrl+C — выход)" % (PORT, W, H), flush=True)
    try:
        while True:
            conn, addr = srv.accept()
            conn.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            threading.Thread(target=client, args=(conn, addr), daemon=True).start()
    except KeyboardInterrupt:
        pass
    finally:
        running = False
        srv.close()
        time.sleep(0.6)  # даём сторожу убить дочерний процесс
        print("\nстоп", flush=True)


if __name__ == "__main__":
    if "--capture" in sys.argv:
        try:
            capture_child("--rgb" in sys.argv)
        except (KeyboardInterrupt, BrokenPipeError):
            pass
    else:
        main()
