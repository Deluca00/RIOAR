import http.server
import json
import socket
import socketserver
import subprocess
from pathlib import Path

EDGE_DIR = Path("/home/autobin/datk_edge")
WEB_DIR = EDGE_DIR / "public"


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
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        super().end_headers()

    def do_GET(self):
        if self.path == "/api/edge/sync-status":
            p = EDGE_DIR / "sync_state.json"
            data = p.read_bytes() if p.is_file() else b'{"status":"UNKNOWN"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        if self.path.split("?")[0] == "/api/network/status":
            data = json.dumps(get_network_status()).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        super().do_GET()


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with http.server.ThreadingHTTPServer(("0.0.0.0", 8000), EdgeHandler) as httpd:
        httpd.serve_forever()
