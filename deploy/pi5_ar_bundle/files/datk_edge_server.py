import http.server
import json
import socket
import socketserver
import subprocess
from pathlib import Path

from imu_mpu6050 import MPU6050Tracker

EDGE_DIR = Path(__file__).resolve().parent / "datk_edge"
if not EDGE_DIR.exists():
    EDGE_DIR = Path("/home/autobin/datk_edge")
WEB_DIR = EDGE_DIR / "public"

imu_tracker = MPU6050Tracker(EDGE_DIR)


def get_network_status():
    ssid = ""
    ip_addr = ""
    signal_dbm = None
    wifi_connected = False
    internet = False

    try:
        out = subprocess.check_output(["iwgetid", "-r"], text=True, timeout=1.0).strip()
        if out:
            ssid = out
            wifi_connected = True
    except Exception:
        pass

    try:
        wireless = Path("/proc/net/wireless").read_text()
        for line in wireless.splitlines():
            if "wlan0:" in line:
                parts = line.split()
                if len(parts) >= 4:
                    signal_dbm = int(float(parts[3].rstrip(".")))
                break
    except Exception:
        pass

    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.settimeout(0.3)
            s.connect(("10.255.255.255", 1))
            ip_addr = s.getsockname()[0]
            if ip_addr and not ip_addr.startswith("127."):
                wifi_connected = True
    except Exception:
        pass

    if wifi_connected:
        try:
            with socket.create_connection(("1.1.1.1", 53), timeout=0.6):
                internet = True
        except Exception:
            pass

    return {
        "online": bool(internet or wifi_connected),
        "wifi_connected": wifi_connected,
        "internet": internet,
        "ssid": ssid,
        "ip": ip_addr,
        "signal_dbm": signal_dbm,
    }


class EdgeHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        super().end_headers()

    def _send_json(self, code: int, payload: dict):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/camera.jpg":
            # The monitor encoder continuously replaces this RAM-backed JPEG.
            # Serving snapshots avoids the broken-pipe behaviour of direct
            # multipart MJPEG streams when a browser reconnects.
            frame_path = Path("/dev/shm/datk-camera.jpg")
            try:
                data = frame_path.read_bytes()
            except OSError:
                self.send_error(503, "Camera frame is warming up")
                return
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        if path == "/monitor":
            # Browsers treat a bare .mjpg URL as a download in some builds.
            # Rendering it through an <img> element keeps the MJPEG response
            # open and provides a simple, full-screen mechanical-focus view.
            html = b'''<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DATK // PI CAMERA MONITOR</title><style>html,body{margin:0;background:#050b14;color:#00f0ff;font:14px ui-monospace,monospace;height:100%;overflow:hidden}.bar{height:38px;display:flex;align-items:center;padding:0 14px;border-bottom:1px solid #00f0ff;letter-spacing:.08em}.dot{display:inline-block;width:8px;height:8px;margin-right:9px;background:#00f0ff;box-shadow:0 0 12px #00f0ff}.view{height:calc(100% - 39px);display:grid;place-items:center}.view img{max-width:100%;max-height:100%;object-fit:contain}.err{color:#ffb800}</style></head><body><div class="bar"><span class="dot"></span>DATK // PI CAMERA // LIVE MONITOR <span id="status" style="margin-left:auto">CONNECTING</span></div><div class="view"><img id="feed" alt="Live Pi camera feed"></div><script>const img=document.querySelector('#feed'),status=document.querySelector('#status');const open=()=>{img.src='/camera.jpg?ts='+Date.now()};img.onload=()=>{status.textContent='LIVE';setTimeout(open,100)};img.onerror=()=>{status.textContent='RECONNECTING';setTimeout(open,500)};open();</script></body></html>'''
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return

        if path == "/api/edge/sync-status":
            p = EDGE_DIR / "sync_state.json"
            data = p.read_bytes() if p.is_file() else b'{"status":"UNKNOWN"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        if path == "/api/network/status":
            self._send_json(200, get_network_status())
            return

        if path == "/api/imu/state":
            self._send_json(200, imu_tracker.get_state())
            return

        if path == "/api/imu/stream":
            try:
                self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            except Exception:
                pass
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Connection", "close")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            self.close_connection = True
            try:
                self.wfile.write(b"retry: 500\n\n")
                self.wfile.flush()
                last_seq = -1
                while True:
                    snap = imu_tracker.wait_next(last_seq, timeout=0.5)
                    last_seq = snap.get("sample_seq", last_seq)
                    chunk = f"event: imu\ndata: {json.dumps(snap, separators=(',', ':'))}\n\n".encode("utf-8")
                    self.wfile.write(chunk)
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                return
            return

        super().do_GET()

    def do_POST(self):
        path = self.path.split("?")[0]
        if path == "/api/imu/calibrate":
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(min(length, 8192)) if length > 0 else b"{}"
            try:
                body = json.loads(raw.decode("utf-8") or "{}")
            except Exception:
                self._send_json(400, {"status": "error", "message": "Invalid JSON body"})
                return
            action = str(body.pop("action", "level"))
            self._send_json(200, imu_tracker.calibrate(action, **body))
            return

        self._send_json(404, {"status": "error", "message": "Unknown endpoint"})


class ReusableThreadingHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    imu_tracker.start()
    try:
        with ReusableThreadingHTTPServer(("0.0.0.0", 8000), EdgeHandler) as httpd:
            httpd.serve_forever()
    finally:
        imu_tracker.stop()
