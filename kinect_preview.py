#!/usr/bin/env python3
"""
Kinect Preview — одно окно со всеми камерами, сетка 3x2:

  Kinect RGB      | Kinect IR        | Kinect depth
  MacBook camera  | NAMELESS dots    | статус / запись

Всё отражено зеркально (как в FaceTime): поднял правую руку — справа на экране.

У Kinect v1 цветная и ИК-камера идут через один видеопоток, поэтому одновременно
живой может быть только одна из них — вторая показывает последний кадр. Глубина идёт всегда.

NAMELESS dots — поле точек в стиле Dot Waves (#0F0F0F, белые точки, NL Red #F7343D),
строится по глубине Kinect: она видит человека в темноте и не зависит от света.
  • void — человек вырезает дыру в поле точек (как Kinect в Dot Waves), от него идут волны
  • body — человек нарисован точками, ближе к камере = крупнее точка

Клавиши (английская раскладка):
  r / кнопка REC — начать / остановить запись (всё окно + каждая камера отдельно)
  i / Tab  — переключить видеопоток RGB <-> IR
  a        — авто-чередование RGB/IR (раз в 2 с)
  d        — режим точек: void <-> body
  b        — снять фон с текущего кадра (выйди из кадра, нажми b) — самое точное выделение
  n        — вернуть автофон (учится сам: всё неподвижное = фон, человек выделяется, когда двигается)
  w / s    — наклонить Kinect вверх / вниз
  q / Esc / кнопка QUIT — выход (буквы работают и в русской раскладке: й = q, к = r …)

Записи: ~/NAMELESS 4x4/Kinect Preview/<дата время>/  (all.mp4 + rgb, ir, depth, macbook, dots)

Запуск: двойной клик по «Kinect Preview.app» или  .venv/bin/python kinect_preview.py
Kinect можно подключать после открытия окна и выдёргивать на ходу — он подхватится сам.
"""
import ctypes
import os
import sys
import threading
import time
from pathlib import Path

import cv2
import numpy as np

LIB_PATHS = ["/usr/local/lib/libfreenect_sync.dylib",
             "/opt/homebrew/lib/libfreenect_sync.dylib",
             "/usr/local/opt/libfreenect/lib/libfreenect_sync.dylib"]
W, H = 640, 480
BAR_H = 44
VIDEO_RGB, VIDEO_IR_8BIT = 0, 2
DEPTH_MM = 5
NEAR_MM, FAR_MM = 500, 4500
AUTO_PERIOD = 2.0
REC_FPS = 30
REC_DIR = Path.home() / "NAMELESS 4x4" / "Kinect Preview"
WIN = "Kinect Preview"

# цвета NAMELESS (BGR)
NL_BG = (15, 15, 15)          # #0F0F0F
NL_DOT = (255, 255, 255)
NL_RED = (61, 52, 247)        # #F7343D

lib = None
for p in LIB_PATHS:
    try:
        lib = ctypes.CDLL(p)
        break
    except OSError:
        pass
if lib is None:
    sys.exit("libfreenect_sync не найден (brew install libfreenect)")

lib.freenect_sync_get_video.argtypes = [ctypes.POINTER(ctypes.c_void_p),
                                        ctypes.POINTER(ctypes.c_uint32), ctypes.c_int, ctypes.c_int]
lib.freenect_sync_get_depth.argtypes = lib.freenect_sync_get_video.argtypes
lib.freenect_sync_set_tilt_degs.argtypes = [ctypes.c_int, ctypes.c_int]
lib.freenect_sync_stop.argtypes = []


# ---------------- Kinect ----------------

def grab(fn, fmt, nbytes, dtype, shape):
    ptr, ts = ctypes.c_void_p(), ctypes.c_uint32()
    if fn(ctypes.byref(ptr), ctypes.byref(ts), 0, fmt) != 0 or not ptr.value:
        return None
    buf = (ctypes.c_char * nbytes).from_address(ptr.value)
    # зеркально, как камера MacBook
    return np.ascontiguousarray(np.frombuffer(buf, dtype=dtype).reshape(shape)[:, ::-1])


def get_rgb():
    f = grab(lib.freenect_sync_get_video, VIDEO_RGB, W * H * 3, np.uint8, (H, W, 3))
    return None if f is None else cv2.cvtColor(f, cv2.COLOR_RGB2BGR)


def get_ir():
    f = grab(lib.freenect_sync_get_video, VIDEO_IR_8BIT, W * H, np.uint8, (H, W))
    if f is None:
        return None
    # ИК-кадр очень тёмный — растягиваем яркость по 99-му перцентилю
    hi = max(float(np.percentile(f, 99)), 8.0)
    f = np.clip(f.astype(np.float32) * (255.0 / hi), 0, 255).astype(np.uint8)
    return cv2.cvtColor(f, cv2.COLOR_GRAY2BGR)


def get_depth_mm():
    return grab(lib.freenect_sync_get_depth, DEPTH_MM, W * H * 2, np.uint16, (H, W))


def colorize_depth(d):
    norm = np.clip((d.astype(np.float32) - NEAR_MM) / (FAR_MM - NEAR_MM), 0, 1)
    img = cv2.applyColorMap((255 - norm * 255).astype(np.uint8), cv2.COLORMAP_TURBO)
    img[d == 0] = 0  # нет данных — чёрным
    return img


# ---------------- MacBook camera ----------------

class Webcam:
    """Встроенная камера MacBook, читается в отдельном потоке, чтобы не тормозить Kinect."""

    def __init__(self, index=0):
        self.frame, self.fps, self.error = None, 0.0, "MacBook camera: connecting..."
        self.index, self.cap = index, None
        self.running = True
        # Первая попытка — в главном потоке: только отсюда macOS может показать
        # окно «Разрешить доступ к камере».
        self.cap = cv2.VideoCapture(index, cv2.CAP_AVFOUNDATION)
        if not self.cap.isOpened():
            self.cap.release()
            self.cap = None
            # Повторы идут из фонового потока, где запрос доступа невозможен — отключаем его.
            os.environ["OPENCV_AVFOUNDATION_SKIP_AUTH"] = "1"
        threading.Thread(target=self._loop, daemon=True).start()

    def _open(self):
        # Пока macOS не дала доступ, пробуем снова каждые 2 с —
        # после «Разрешить» камера подхватится без перезапуска.
        if self.cap is not None:
            self.error = None
            return True
        tries = 0
        while self.running:
            self.cap = cv2.VideoCapture(self.index, cv2.CAP_AVFOUNDATION)
            if self.cap.isOpened():
                self.error = None
                return True
            self.cap.release()
            tries += 1
            self.error = f"MacBook camera: no access (retry {tries})"
            time.sleep(2)
        return False

    def _loop(self):
        if not self._open():
            return
        t_prev = time.time()
        while self.running:
            ok, f = self.cap.read()
            if not ok:
                time.sleep(0.05)
                continue
            self.frame = fit(cv2.flip(f, 1))  # зеркально, как в FaceTime
            now = time.time()
            self.fps = 0.9 * self.fps + 0.1 / max(now - t_prev, 1e-3)
            t_prev = now

    def stop(self):
        # release() из главного потока, пока поток камеры внутри read(), может повиснуть —
        # поэтому только просим поток остановиться; камеру отпустит сама macOS при выходе
        self.running = False


def fit(img):
    """Вписать кадр любого размера в W x H с чёрными полями."""
    h, w = img.shape[:2]
    s = min(W / w, H / h)
    nw, nh = int(w * s), int(h * s)
    out = np.zeros((H, W, 3), np.uint8)
    x, y = (W - nw) // 2, (H - nh) // 2
    out[y:y + nh, x:x + nw] = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_AREA)
    return out


# ---------------- NAMELESS dots ----------------

class Dots:
    """Поле точек по глубине Kinect. Всё считается на сетке ячеек (numpy), рисуется спрайтами."""
    CELL = 10                       # шаг сетки, px → 64 x 48 = 3072 точки
    R_BASE = 2.0                    # радиус точки в покое
    WAVE_SPACING = 70.0             # расстояние между волнами, px
    WAVE_SPEED = 120.0              # px/с
    PERSON_MAX_MM = 2600            # там, где фон не виден (слишком далеко): ближе этого — человек
    BG_MARGIN_MM = 150              # человек = ближе фона на столько
    MIN_PERSON_CELLS = 40           # фигура меньше этого (в ячейках 10x10 px) — шум

    def __init__(self):
        self.mode = "void"
        self.cols, self.rows = W // self.CELL, H // self.CELL
        ys, xs = np.mgrid[0:self.rows, 0:self.cols]
        self.cx = (xs * self.CELL + self.CELL / 2).astype(np.float32)
        self.cy = (ys * self.CELL + self.CELL / 2).astype(np.float32)
        self.background = None      # глубина фона по ячейкам (учится сама)
        self.locked = False         # True — фон снят клавишей b и больше не учится
        self.center = None          # сглаженный центр человека
        self.t0 = time.time()

    def toggle_background(self, depth):
        """b: снять фон заново с текущего кадра (выйди из кадра и нажми b)."""
        if depth is None:
            return "no depth"
        self.background = self._cells(depth)
        self.locked = True
        return "background saved from this frame"

    def reset_background(self):
        self.background, self.locked = None, False

    def _cells(self, depth):
        # глубина на сетку: медиана не нужна, хватит «ближайшего валидного» через min по ячейке
        d = depth.astype(np.float32)
        d[d == 0] = 1e9
        d = d.reshape(self.rows, self.CELL, self.cols, self.CELL).min(axis=(1, 3))
        d[d >= 1e9] = 0
        return d

    def render(self, depth):
        img = np.full((H, W, 3), NL_BG, np.uint8)
        if depth is None:
            return img
        d = self._cells(depth)
        valid = d > 0
        # Фон учится сам: в каждой ячейке помним самую дальнюю глубину, что видели.
        # Мебель неподвижна — она и есть фон; человек ближе фона → выделяется, как только сдвинется.
        if self.background is None:
            self.background = d.copy()
        elif not self.locked:
            np.maximum(self.background, d, out=self.background)
        bg = self.background
        person = valid & (((bg > 0) & (d < bg - self.BG_MARGIN_MM)) |
                          ((bg == 0) & (d < self.PERSON_MAX_MM)))
        # убираем одиночный шум
        person = cv2.morphologyEx(person.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        # оставляем только крупные фигуры (люди), мелкие пятна шума глубины — выкидываем
        n, lab, stats, _ = cv2.connectedComponentsWithStats(person, connectivity=8)
        keep = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= self.MIN_PERSON_CELLS]
        person = np.isin(lab, keep) if keep else np.zeros_like(person, dtype=bool)

        t = time.time() - self.t0
        if person.any():
            c = np.array([self.cx[person].mean(), self.cy[person].mean()])
            self.center = c if self.center is None else self.center * 0.8 + c * 0.2
        center = self.center if self.center is not None else np.array([W / 2, H / 2])

        # волны от человека: кольца бегут наружу и раздувают точки
        dist = np.hypot(self.cx - center[0], self.cy - center[1])
        phase = (dist - t * self.WAVE_SPEED) % self.WAVE_SPACING / self.WAVE_SPACING
        wave = np.exp(-((phase - 0.5) ** 2) / 0.012)            # 0..1, узкий гребень
        fade = np.clip(1.0 - dist / 520.0, 0.15, 1.0)
        has_person = self.center is not None and person.any()
        r = self.R_BASE + (wave * fade * 2.6 if has_person else np.zeros_like(wave))

        edge = person & ~cv2.erode(person.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        if self.mode == "void":
            # человек вырезает дыру; контур — красные точки
            show = ~person | edge
            red = edge
        else:
            # человек точками: ближе = крупнее, фон — мелкая серая сетка
            near = np.clip((self.PERSON_MAX_MM + 400 - d) / (self.PERSON_MAX_MM - NEAR_MM), 0.2, 1.0)
            r = np.where(person, 1.5 + near * 3.6, 1.1)
            show = np.ones_like(person)
            red = edge

        for y, x in zip(*np.nonzero(show)):
            rr = float(r[y, x])
            col = NL_RED if red[y, x] else (NL_DOT if (self.mode == "void" or person[y, x]) else (90, 90, 90))
            cv2.circle(img, (int(self.cx[y, x]), int(self.cy[y, x])), max(1, int(round(rr))), col, -1, cv2.LINE_AA)
        return img


# ---------------- запись ----------------

class Recorder:
    """Пишет всё окно и каждую камеру отдельно. Кадры дублируются/пропускаются по времени,
    чтобы длительность видео совпадала с реальной при любом FPS окна."""
    NAMES = ["rgb", "ir", "depth", "macbook", "dots"]

    def __init__(self):
        self.writers, self.dir, self.t0, self.written = None, None, 0.0, 0

    @property
    def on(self):
        return self.writers is not None

    @staticmethod
    def _writer(path, size):
        for codec, ext in (("avc1", ".mp4"), ("mp4v", ".mp4")):
            w = cv2.VideoWriter(str(path) + ext, cv2.VideoWriter_fourcc(*codec), REC_FPS, size)
            if w.isOpened():
                return w
        raise RuntimeError("не удалось открыть VideoWriter")

    def start(self, full_size):
        self.dir = REC_DIR / time.strftime("%Y-%m-%d %H-%M-%S")
        self.dir.mkdir(parents=True, exist_ok=True)
        self.writers = {"all": self._writer(self.dir / "all", full_size)}
        for n in self.NAMES:
            self.writers[n] = self._writer(self.dir / n, (W, H))
        self.t0, self.written = time.time(), 0

    def write(self, full, panels):
        due = int((time.time() - self.t0) * REC_FPS) + 1
        while self.written < due:
            self.writers["all"].write(full)
            for n in self.NAMES:
                self.writers[n].write(panels[n])
            self.written += 1

    def stop(self):
        for w in self.writers.values():
            w.release()
        self.writers = None
        return self.dir

    @property
    def elapsed(self):
        return time.time() - self.t0 if self.on else 0.0


# ---------------- интерфейс ----------------

def placeholder(text):
    img = np.full((H, W, 3), 25, np.uint8)
    cv2.putText(img, text, (20, H // 2), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (160, 160, 160), 2)
    return img


def label(img, title, live, fps=None):
    img = img.copy()
    cv2.rectangle(img, (0, 0), (W, 34), (0, 0, 0), -1)
    txt = title + ("" if live else "  (paused)")
    cv2.putText(img, txt, (10, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.7,
                (80, 230, 80) if live else (0, 170, 255), 2)
    if fps:
        cv2.putText(img, f"{fps:4.1f} fps", (W - 120, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (220, 220, 220), 1)
    return img


QUIT_BTN = (W * 3 - 150, 4, W * 3 - 12, BAR_H - 4)   # x1, y1, x2, y2 в строке снизу
REC_BTN = (W * 3 - 370, 4, W * 3 - 162, BAR_H - 4)

# Клавиши работают в любой раскладке: русская буква на той же клавише = английская
KEYS = {}
for _en, _ru in zip("qriadbnws", "йкшфвитцы"):
    for _ch in (_en, _en.upper(), _ru, _ru.upper()):
        KEYS[ord(_ch)] = _en
KEYS[27] = "q"      # Esc
KEYS[9] = "i"       # Tab


def key_name(code):
    """Код из waitKeyEx → английская буква команды (или None)."""
    if code < 0:
        return None
    return KEYS.get(code) or KEYS.get(code & 0xFFFF) or KEYS.get(code & 0xFF)


def status_panel(rec, dots, msg, tilt, auto, mode):
    img = np.full((H, W, 3), NL_BG, np.uint8)
    y = 70
    if rec.on:
        blink = int(time.time() * 2) % 2 == 0
        if blink:
            cv2.circle(img, (40, y - 8), 14, NL_RED, -1, cv2.LINE_AA)
        e = int(rec.elapsed)
        cv2.putText(img, f"REC  {e // 60:02d}:{e % 60:02d}", (70, y), cv2.FONT_HERSHEY_SIMPLEX, 1.2, NL_RED, 3, cv2.LINE_AA)
    else:
        cv2.putText(img, "ready", (30, y), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (120, 120, 120), 2, cv2.LINE_AA)
    lines = [
        f"video: {mode.upper()}{'  (auto)' if auto else ''}",
        f"dots: {dots.mode}   background: {'saved (b)' if dots.locked else 'auto'}",
        f"tilt: {tilt:+d} deg",
        "",
        "r  record      i  RGB/IR     a  auto",
        "d  dots mode   b  bg snapshot  n  bg auto",
        "w/s  tilt      q / Esc / QUIT  quit",
    ]
    for i, s in enumerate(lines):
        cv2.putText(img, s, (30, 130 + i * 36), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (200, 200, 200), 1, cv2.LINE_AA)
    if msg:
        cv2.putText(img, msg, (30, H - 30), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (120, 220, 255), 1, cv2.LINE_AA)
    return img


def bottom_bar(width, rec):
    bar = np.zeros((BAR_H, width, 3), np.uint8)
    cv2.putText(bar, "NAMELESS 4X4 · Kinect Preview", (12, 29), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (200, 200, 200), 1, cv2.LINE_AA)
    x1, y1, x2, y2 = REC_BTN
    cv2.rectangle(bar, (x1, y1), (x2, y2), NL_RED if rec.on else (60, 60, 60), -1, cv2.LINE_AA)
    cv2.circle(bar, (x1 + 24, (y1 + y2) // 2), 8, (255, 255, 255) if rec.on else NL_RED, -1, cv2.LINE_AA)
    cv2.putText(bar, "STOP" if rec.on else "REC", (x1 + 44, y2 - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.75,
                (255, 255, 255), 2, cv2.LINE_AA)
    x1, y1, x2, y2 = QUIT_BTN
    cv2.rectangle(bar, (x1, y1), (x2, y2), (60, 60, 60), -1, cv2.LINE_AA)
    cv2.putText(bar, "QUIT", (x1 + 36, y2 - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.75, (255, 255, 255), 2, cv2.LINE_AA)
    return bar


# ---------------- Kinect в отдельном процессе ----------------
# libfreenect может зависнуть навсегда (выдернули USB, две программы на одном Kinect).
# Поэтому Kinect читает отдельный процесс-«рабочий»: окно от него не зависит, а зависшего
# рабочего мы просто убиваем и запускаем заново. Kinect можно подключать после открытия окна.

VIDEO_BYTES, DEPTH_BYTES = W * H * 3, W * H * 2


def kinect_present():
    """Есть ли камера Kinect на USB (без обращения к самому Kinect — это не может зависнуть)."""
    import subprocess
    try:
        out = subprocess.run(["/usr/sbin/ioreg", "-p", "IOUSB", "-w0"], capture_output=True,
                             text=True, timeout=3).stdout
    except Exception:
        return True
    return "Xbox NUI Camera" in out


def kinect_worker():
    """Процесс-рабочий: кадры в stdout ('R'/'I' + BGR 640x480, 'D' + глубина uint16), команды из stdin."""
    out = sys.stdout.buffer
    state = {"mode": "rgb", "tilt": None, "quit": False}

    def commands():
        for line in sys.stdin:
            parts = line.split()
            if parts[:1] == ["mode"]:
                state["mode"] = parts[1]
            elif parts[:1] == ["tilt"]:
                state["tilt"] = int(parts[1])
        state["quit"] = True                  # окно закрылось — stdin закрыт

    threading.Thread(target=commands, daemon=True).start()
    try:
        while not state["quit"]:
            if state["tilt"] is not None:
                lib.freenect_sync_set_tilt_degs(state["tilt"], 0)
                state["tilt"] = None
            mode = state["mode"]
            v = get_rgb() if mode == "rgb" else get_ir()
            d = get_depth_mm()
            if v is None and d is None:
                sys.exit(2)                    # Kinect не открылся
            if v is not None:
                out.write((b"R" if mode == "rgb" else b"I") + v.tobytes())
            if d is not None:
                out.write(b"D" + d.tobytes())
            out.flush()
    except (BrokenPipeError, OSError):
        pass
    finally:
        lib.freenect_sync_stop()              # аккуратно отпускаем Kinect — тогда он не виснет


class KinectLink:
    """Окно-сторона: запускает рабочего, читает кадры, следит, чтобы он не завис."""
    STUCK_AFTER = 4.0                         # с без кадров — считаем, что завис
    START_TIMEOUT = 6.0                       # с на первый кадр после запуска рабочего

    def __init__(self):
        self.mode = "rgb"
        self.video = {"rgb": None, "ir": None}
        self.depth = None
        self.fps = 0.0
        self.state = "searching"              # searching / starting / ok / restarting / replug
        self.proc = None
        self.last_frame = 0.0
        self.fails = 0
        self.running = True
        self.lock = threading.Lock()
        threading.Thread(target=self._supervise, daemon=True).start()

    # --- команды рабочему ---
    def _send(self, line):
        p = self.proc
        if p and p.poll() is None:
            try:
                p.stdin.write((line + "\n").encode())
                p.stdin.flush()
            except OSError:
                pass

    def set_mode(self, mode):
        self.mode = mode
        self._send("mode " + mode)

    def set_tilt(self, deg):
        self._send("tilt %d" % deg)

    # --- жизнь рабочего ---
    def _spawn(self):
        import subprocess
        self.proc = subprocess.Popen([sys.executable, os.path.abspath(__file__), "--kinect-worker"],
                                     stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.DEVNULL, bufsize=0)
        self._send("mode " + self.mode)
        self.started = time.time()
        threading.Thread(target=self._read, args=(self.proc,), daemon=True).start()

    def _kill(self):
        p, self.proc = self.proc, None
        if p and p.poll() is None:
            try:
                p.stdin.close()               # попросим выйти по-хорошему
                p.wait(1.5)
            except Exception:
                p.kill()

    def _read(self, p):
        f = p.stdout
        t_prev = time.time()

        def exact(n):
            buf = bytearray()
            while len(buf) < n:
                chunk = f.read(n - len(buf))
                if not chunk:
                    return None
                buf += chunk
            return bytes(buf)

        while True:
            kind = exact(1)
            if kind is None:
                return
            if kind == b"D":
                data = exact(DEPTH_BYTES)
                if data is None:
                    return
                self.depth = np.frombuffer(data, np.uint16).reshape(H, W)
                now = time.time()
                self.last_frame = now
                self.fps = 0.9 * self.fps + 0.1 / max(now - t_prev, 1e-3)
                t_prev = now
            else:
                data = exact(VIDEO_BYTES)
                if data is None:
                    return
                self.video["rgb" if kind == b"R" else "ir"] = np.frombuffer(data, np.uint8).reshape(H, W, 3)

    def _supervise(self):
        while self.running:
            p = self.proc
            if p is None:
                if not kinect_present():
                    self.state = "replug" if self.fails >= 3 else "searching"
                    time.sleep(1)
                    continue
                self.state = "starting" if self.fails == 0 else ("replug" if self.fails >= 3 else "restarting")
                self.last_frame = 0.0
                self._spawn()
            elif p.poll() is not None:        # рабочий вышел: Kinect не открылся или выдернули
                self.proc = None
                self.fails += 1
                self.depth = None
                time.sleep(min(1 + self.fails, 5))
            else:
                ref = self.last_frame or self.started
                # первое включение Kinect бывает долгим — на старт даём больше времени
                limit = self.STUCK_AFTER if self.last_frame else self.START_TIMEOUT
                if time.time() - ref > limit:   # завис — убиваем и пробуем снова
                    p.kill()
                    self.proc = None
                    self.fails += 1
                    self.depth = None
                    self.state = "replug" if self.fails >= 3 else "restarting"
                    time.sleep(1)
                elif self.last_frame:
                    self.state, self.fails = "ok", 0
            time.sleep(0.2)

    @property
    def status(self):
        return self.state

    def stop(self):
        self.running = False
        self._kill()


KINECT_MSG = {
    "searching": "Kinect: plug in USB + power",
    "starting": "Kinect: starting...",
    "restarting": "Kinect: reconnecting...",
    "replug": "Kinect stuck: replug USB + power",  # всё равно продолжаем пробовать
}


def single_instance():
    """Не даём запустить вторую копию: две программы на одном Kinect его вешают."""
    import fcntl
    path = Path.home() / "Library" / "Caches" / "kinect_preview.lock"
    path.parent.mkdir(parents=True, exist_ok=True)
    f = open(path, "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print("Kinect Preview уже запущен")
        os.system("osascript -e 'display notification \"Окно уже открыто\" with title \"Kinect Preview\"'")
        sys.exit(0)
    return f


def main():
    lock = single_instance()  # noqa: F841 — держим файл открытым до выхода
    auto = False
    last_switch = time.time()
    tilt = 0
    msg, msg_until = "", 0.0
    empty = {"rgb": placeholder("RGB: waiting..."), "ir": placeholder("IR: press i"),
             "depth": placeholder("Depth: waiting...")}
    dots = Dots()
    rec = Recorder()
    clicks = []
    # выход по сигналу (Завершить в Dock, kill, Ctrl-C в Терминале) — тоже аккуратный
    quit_flag = {"on": False}
    import signal
    for sig in (signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
        signal.signal(sig, lambda *_: quit_flag.update(on=True))

    def on_mouse(event, x, y, flags, param):
        if event == cv2.EVENT_LBUTTONUP:
            clicks.append((x, y))

    cv2.namedWindow(WIN, cv2.WINDOW_NORMAL)
    cv2.resizeWindow(WIN, 1440, 753)  # 3x2 кадра по 480x360 + строка снизу
    cv2.setMouseCallback(WIN, on_mouse)
    # сразу показываем окно, пока камеры просыпаются
    cv2.imshow(WIN, np.full((H * 2 + BAR_H, W * 3, 3), NL_BG, np.uint8))
    cv2.waitKey(1)
    kin = KinectLink()
    cam = Webcam(0)

    def toggle_rec(full_size):
        nonlocal msg, msg_until
        if rec.on:
            d = rec.stop()
            msg = f"saved: {d.name}"
        else:
            rec.start(full_size)
            msg = f"recording -> {rec.dir.name}"
        msg_until = time.time() + 6

    try:
        while True:
            now = time.time()
            mode = kin.mode
            st = kin.status
            if st != "ok":
                bad = placeholder(KINECT_MSG[st])
                frames = {"rgb": bad, "ir": bad, "depth": bad}
                depth_mm = None
            else:
                frames = {k: (kin.video[k] if kin.video[k] is not None else empty[k]) for k in ("rgb", "ir")}
                depth_mm = kin.depth
                frames["depth"] = colorize_depth(depth_mm) if depth_mm is not None else empty["depth"]
            kfps = kin.fps if st == "ok" else None

            mac = cam.frame if cam.frame is not None else placeholder(cam.error or "MacBook camera: waiting...")
            dots_img = dots.render(depth_mm)
            panels = {"rgb": frames["rgb"], "ir": frames["ir"], "depth": frames["depth"],
                      "macbook": mac, "dots": dots_img}

            grid = np.vstack([
                np.hstack([
                    label(frames["rgb"], "Kinect RGB", mode == "rgb" and st == "ok", kfps if mode == "rgb" else None),
                    label(frames["ir"], "Kinect IR", mode == "ir" and st == "ok", kfps if mode == "ir" else None),
                    label(frames["depth"], f"Kinect depth {NEAR_MM/1000:.1f}-{FAR_MM/1000:.1f} m", st == "ok", kfps),
                ]),
                np.hstack([
                    label(mac, "MacBook camera", cam.frame is not None, cam.fps or None),
                    label(dots_img, f"NAMELESS dots · {dots.mode}", depth_mm is not None),
                    status_panel(rec, dots, msg if now < msg_until else "", tilt, auto, mode),
                ]),
            ])
            full = np.vstack([grid, bottom_bar(grid.shape[1], rec)])
            if rec.on:
                rec.write(full, panels)
            cv2.imshow(WIN, full)

            k = key_name(cv2.waitKeyEx(15))
            if k == "q" or quit_flag["on"] or window_closed():
                break

            # клики по кнопкам REC и QUIT (координаты — в пикселях картинки)
            while clicks:
                x, y = clicks.pop(0)
                y -= grid.shape[0]
                if in_btn(REC_BTN, x, y):
                    toggle_rec((full.shape[1], full.shape[0]))
                elif in_btn(QUIT_BTN, x, y):
                    quit_flag["on"] = True
            if k == "r":
                toggle_rec((full.shape[1], full.shape[0]))

            switch = k == "i" or (auto and now - last_switch > AUTO_PERIOD)
            if k == "a":
                auto = not auto
                last_switch = now
            if switch:
                kin.set_mode("ir" if mode == "rgb" else "rgb")
                last_switch = now
            if k == "d":
                dots.mode = "body" if dots.mode == "void" else "void"
            if k == "b":
                msg, msg_until = dots.toggle_background(depth_mm), now + 4
            if k == "n":
                dots.reset_background()
                msg, msg_until = "background: auto (relearning)", now + 4
            if k in ("w", "s"):
                tilt = max(-27, min(27, tilt + (5 if k == "w" else -5)))
                kin.set_tilt(tilt)
                dots.reset_background()   # камера сдвинулась — фон учим заново
    finally:
        # что бы ни зависло при выходе — через 3 с процесс всё равно закроется
        threading.Timer(3.0, lambda: os._exit(0)).start()
        if rec.on:
            print("saved:", rec.stop())   # запись дописываем первой, чтобы файл не побился
        cam.stop()
        kin.stop()
        cv2.destroyAllWindows()
        cv2.waitKey(1)
        os._exit(0)


def in_btn(btn, x, y):
    x1, y1, x2, y2 = btn
    return x1 <= x <= x2 and y1 <= y <= y2


def window_closed():
    """Красная кнопка окна: окно стало невидимым или его уже нет (тогда OpenCV бросает ошибку)."""
    try:
        return cv2.getWindowProperty(WIN, cv2.WND_PROP_VISIBLE) < 1
    except cv2.error:
        return True


if __name__ == "__main__":
    if "--kinect-worker" in sys.argv:
        kinect_worker()
    else:
        main()
