"""
Канал связи «проектор ↔ телефоны» (WebSocket на том же порту, что страница: /ws).

  stage  — страница Dot Waves на этом Маке (только с localhost). Шлёт состояние пульта (JSON)
           и превью-кадры (JPEG, двоичные сообщения); выполняет команды телефонов.
  phone  — remote.html на телефоне гостя. Видит превью, просит фото; с верным PIN — рулит.

PIN проверяет сервер, а не страница: без него команды до проектора не доходят.
Медленный телефон не тормозит остальных: каждому уходит только последний кадр.
"""
import base64, hashlib, json, random, socket, struct, threading, time

GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_MSG = 8 * 1024 * 1024


def lan_ip():
    """IP этого Мака в Wi‑Fi / Ethernet. Сначала спрашиваем сами интерфейсы (en0, en1…):
    VPN и прокси (198.18.x.x, utun) перехватывают маршрут, и по нему адрес получается не тот."""
    import subprocess
    for ifc in ("en0", "en1", "en2", "bridge100"):
        try:
            ip = subprocess.run(["/usr/sbin/ipconfig", "getifaddr", ifc], capture_output=True, text=True, timeout=1).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            ip = ""
        if ip and not ip.startswith(("127.", "169.254.", "198.18.", "198.19.")):
            return ip
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("192.168.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        if not ip.startswith("127."):
            return ip
    except OSError:
        pass
    return None


def ws_head(op, n):
    if n < 126:
        return struct.pack("!BB", 0x80 | op, n)
    if n < 65536:
        return struct.pack("!BBH", 0x80 | op, 126, n)
    return struct.pack("!BBQ", 0x80 | op, 127, n)


def recv_exact(conn, n):
    buf = bytearray()
    while len(buf) < n:
        chunk = conn.recv(n - len(buf))
        if not chunk:
            raise OSError("closed")
        buf += chunk
    return bytes(buf)


def read_frame(conn):
    """(opcode, payload) одного сообщения; склеивает фрагменты."""
    data, first_op = b"", None
    while True:
        b0, b1 = recv_exact(conn, 2)
        op, n = b0 & 0x0F, b1 & 0x7F
        if n == 126:
            n = struct.unpack("!H", recv_exact(conn, 2))[0]
        elif n == 127:
            n = struct.unpack("!Q", recv_exact(conn, 8))[0]
        if n > MAX_MSG:
            raise OSError("too big")
        mask = recv_exact(conn, 4) if b1 & 0x80 else None
        payload = recv_exact(conn, n)
        if mask:
            # быстрое снятие маски: XOR целыми числами
            m = (mask * (n // 4 + 1))[:n]
            payload = (int.from_bytes(payload, "big") ^ int.from_bytes(m, "big")).to_bytes(n, "big") if n else b""
        if op >= 8:                      # управляющие: close / ping / pong — сразу
            return op, payload
        if first_op is None:
            first_op = op
        data += payload
        if b0 & 0x80:
            return first_op, data


class Client:
    def __init__(self, conn, role, cid, addr):
        self.conn, self.role, self.id, self.addr = conn, role, cid, addr
        self.lock = threading.Lock()
        self.alive = True
        self.authed = False
        self.frame = None
        self.ev = threading.Event()
        self.pin_tries = []
        self.last_photo = 0.0

    def send(self, op, payload):
        if not self.alive:
            return
        try:
            with self.lock:
                self.conn.sendall(ws_head(op, len(payload)) + payload)
        except OSError:
            self.alive = False
            self.ev.set()

    def send_json(self, obj):
        self.send(1, json.dumps(obj, ensure_ascii=False).encode())

    def frame_loop(self):
        """отдельный поток телефона: шлёт только последний кадр, старые выкидываются"""
        while self.alive:
            self.ev.wait(5)
            self.ev.clear()
            f, self.frame = self.frame, None
            if f is not None and self.alive:
                self.send(2, f)


class Hub:
    def __init__(self, port):
        self.port = port
        self.lock = threading.Lock()
        self.stage = None
        self.phones = {}
        self.next_id = 1
        self.pin = "%04d" % random.randint(0, 9999)
        self.state = None

    # ---------- общее ----------
    def info(self):
        ip = lan_ip()
        host = socket.gethostname()
        if host and not host.endswith(".local"):
            host += ".local"
        return {
            "pin": self.pin,
            "url": "http://%s:%d/remote.html" % (ip, self.port) if ip else None,
            "url_host": "http://%s:%d/remote.html" % (host, self.port) if host else None,
        }

    def viewers(self):
        with self.lock:
            phones = list(self.phones.values())
            stage = self.stage
        if stage:
            stage.send_json({"t": "viewers", "n": len(phones), "ctl": sum(1 for p in phones if p.authed)})

    def to_stage(self, obj):
        st = self.stage
        if st:
            st.send_json(obj)
            return True
        return False

    # ---------- подключение ----------
    def handle(self, handler, role):
        """Вызывается из HTTP-обработчика; держит соединение, пока оно живо."""
        key = handler.headers.get("Sec-WebSocket-Key")
        if not key:
            handler.send_error(400)
            return
        local = handler.client_address[0] in ("127.0.0.1", "::1")
        if role == "stage" and not local:
            handler.send_error(403)
            return
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        conn = handler.connection
        conn.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        conn.sendall(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                      "Sec-WebSocket-Accept: %s\r\n\r\n" % accept).encode())
        with self.lock:
            cid = self.next_id
            self.next_id += 1
        c = Client(conn, role, cid, handler.client_address[0])

        if role == "stage":
            with self.lock:
                old, self.stage = self.stage, c
            if old:
                old.alive = False
                try:
                    old.conn.close()
                except OSError:
                    pass
            c.send_json(dict({"t": "hello"}, **self.info()))
            self.viewers()
            self.broadcast({"t": "stage", "on": True})
        else:
            with self.lock:
                self.phones[cid] = c
            threading.Thread(target=c.frame_loop, daemon=True).start()
            c.send_json({"t": "hello", "id": cid, "stage": self.stage is not None})
            if self.state:
                c.send(1, self.state)
            self.viewers()
            print("📱 телефон подключился:", c.addr, flush=True)

        try:
            while c.alive:
                op, data = read_frame(conn)
                if op == 8:
                    break
                if op == 9:
                    c.send(10, data)
                    continue
                if op == 1:
                    try:
                        msg = json.loads(data.decode("utf-8", "ignore"))
                    except ValueError:
                        continue
                    if role == "stage":
                        self.from_stage(msg, data)
                    else:
                        self.from_phone(c, msg)
                elif op == 2 and role == "stage":
                    self.frame(data)
        except OSError:
            pass
        finally:
            c.alive = False
            c.ev.set()
            with self.lock:
                if role == "stage" and self.stage is c:
                    self.stage = None
                    gone_stage = True
                else:
                    gone_stage = False
                self.phones.pop(cid, None)
            if gone_stage:
                self.broadcast({"t": "stage", "on": False})
            else:
                self.viewers()
            if role == "phone":
                print("📱 телефон отключился:", c.addr, flush=True)

    # ---------- проектор ----------
    def from_stage(self, msg, raw):
        t = msg.get("t")
        if t == "state":
            self.state = raw
            self.broadcast_raw(raw)
        elif t == "photo":                      # готовое фото — тому, кто просил
            p = self.phones.get(msg.get("to"))
            if p:
                p.send_json({"t": "photo", "url": msg.get("url"), "err": msg.get("err")})
        elif t == "toast":
            self.broadcast(msg)
        elif t == "newpin":
            self.pin = "%04d" % random.randint(0, 9999)
            with self.lock:
                for p in self.phones.values():
                    if p.authed:
                        p.authed = False
                        p.send_json({"t": "auth", "ok": False, "reset": True})
            self.to_stage(dict({"t": "hello"}, **self.info()))
            self.viewers()

    def frame(self, data):
        with self.lock:
            phones = list(self.phones.values())
        for p in phones:
            p.frame = data
            p.ev.set()

    def broadcast(self, obj):
        self.broadcast_raw(json.dumps(obj, ensure_ascii=False).encode())

    def broadcast_raw(self, raw):
        with self.lock:
            phones = list(self.phones.values())
        for p in phones:
            p.send(1, raw)

    # ---------- телефон ----------
    def from_phone(self, c, msg):
        t = msg.get("t")
        now = time.time()
        if t == "pin":
            c.pin_tries = [x for x in c.pin_tries if now - x < 60]
            if len(c.pin_tries) >= 6:
                c.send_json({"t": "auth", "ok": False, "wait": True})
                return
            c.pin_tries.append(now)
            c.authed = str(msg.get("pin", "")).strip() == self.pin
            c.send_json({"t": "auth", "ok": c.authed})
            self.viewers()
        elif t == "photo":
            if now - c.last_photo < 2.5:
                return
            c.last_photo = now
            if not self.to_stage({"t": "photo", "from": c.id}):
                c.send_json({"t": "photo", "err": "проектор не на связи"})
        elif t in ("set", "act"):
            if not c.authed:
                c.send_json({"t": "auth", "ok": False})
                return
            m = {k: msg.get(k) for k in ("t", "key", "value", "name", "arg")}
            m["from"] = c.id
            self.to_stage(m)
