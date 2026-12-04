import os
import sys
import json
import time
import hashlib
import http.server
import socketserver
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

PORT = 8000
DIRECTORY = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")
ROOT = Path(__file__).resolve().parent
IMPORT_SCRIPT = ROOT / "scripts" / "import_zip_to_library.py"
VENV_PYTHON = ROOT / ".venv" / "Scripts" / "python.exe"
MAX_ZIP_UPLOAD_BYTES = 250 * 1024 * 1024
SYNC_ROOTS = ("public", "devices")
_HASH_CACHE = {}
EDGE_NODES = {}
SYNC_LOGS = []


def record_sync_log(message: str):
    SYNC_LOGS.insert(0, {"time": round(time.time(), 3), "message": message})
    del SYNC_LOGS[30:]


def build_library_summary() -> list:
    index_path = ROOT / "public" / "library" / "index.json"
    if not index_path.is_file():
        return []
    try:
        index_data = json.loads(index_path.read_text(encoding="utf-8"))
    except Exception:
        return []
    devices = []
    for entry in index_data.get("devices", []):
        rel_manifest = entry.get("manifest", "")
        manifest_file = (ROOT / "public" / rel_manifest).resolve()
        info = {"id": entry.get("id", "unknown"), "name": entry.get("id", "unknown"), "parts": 0, "category": "-"}
        if manifest_file.is_file() and manifest_file.is_relative_to((ROOT / "public").resolve()):
            try:
                m = json.loads(manifest_file.read_text(encoding="utf-8"))
                info["name"] = m.get("name", info["id"])
                info["category"] = m.get("category", "-")
                info["parts"] = len(m.get("parts", []))
                info["units"] = m.get("units", "mm")
            except Exception:
                pass
        devices.append(info)
    return devices


def build_admin_overview() -> dict:
    manifest = build_sync_manifest()
    now = time.time()
    server_hash = manifest["bundle_hash"]
    nodes = []
    for node_id, node in sorted(EDGE_NODES.items()):
        age = now - node.get("last_seen", 0)
        online = age <= 45
        nodes.append({
            **node,
            "node_id": node_id,
            "online": online,
            "seconds_ago": round(age, 1),
            "in_sync": node.get("bundle_hash") == server_hash,
        })
    return {
        "status": "success",
        "server_time": round(now, 3),
        "bundle": {
            "total_files": manifest["total_files"],
            "total_bytes": manifest["total_bytes"],
            "bundle_hash": server_hash,
            "files_preview": manifest["files"][:40],
        },
        "library_devices": build_library_summary(),
        "edge_nodes": nodes,
        "logs": SYNC_LOGS,
    }


def _file_sha256(path: Path) -> str:
    stat = path.stat()
    key = (str(path), stat.st_mtime_ns, stat.st_size)
    cached = _HASH_CACHE.get(key)
    if cached:
        return cached
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            digest.update(chunk)
    value = digest.hexdigest()
    _HASH_CACHE[key] = value
    return value


def build_sync_manifest() -> dict:
    files = []
    bundle = hashlib.sha256()
    for folder in SYNC_ROOTS:
        base = ROOT / folder
        if not base.exists():
            continue
        for item in sorted(base.rglob("*")):
            if not item.is_file():
                continue
            if "__pycache__" in item.parts or item.suffix.lower() == ".pyc":
                continue
            rel = item.relative_to(ROOT).as_posix()
            size = item.stat().st_size
            sha = _file_sha256(item)
            files.append({"path": rel, "size": size, "sha256": sha})
            bundle.update(f"{rel}:{sha}\n".encode("utf-8"))
    return {
        "status": "success",
        "generated_at": round(time.time(), 3),
        "total_files": len(files),
        "total_bytes": sum(f["size"] for f in files),
        "bundle_hash": bundle.hexdigest(),
        "files": files,
    }


def resolve_sync_file(rel_path: str):
    if not rel_path:
        return None
    norm = Path(rel_path)
    if norm.is_absolute() or ".." in norm.parts:
        return None
    parts = norm.parts
    if not parts or parts[0] not in SYNC_ROOTS:
        return None
    candidate = (ROOT / norm).resolve()
    allowed_root = (ROOT / parts[0]).resolve()
    if not candidate.is_relative_to(allowed_root) or not candidate.is_file():
        return None
    if "__pycache__" in candidate.parts or candidate.suffix.lower() == ".pyc":
        return None
    return candidate

class ARDigitalTwinServer(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def end_headers(self):
        # Enable CORS and disable cache during development
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        super().end_headers()

    def send_json(self, status, payload):
        response = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(response)))
        self.end_headers()
        self.wfile.write(response)

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == '/api/sync/heartbeat':
            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= 65536:
                    self.send_json(400, {"status": "error", "message": "Invalid heartbeat payload size."})
                    return
                data = json.loads(self.rfile.read(length).decode('utf-8'))
                node_id = str(data.get('node_id') or self.client_address[0])[:64]
                prev = EDGE_NODES.get(node_id)
                EDGE_NODES[node_id] = {
                    "ip": self.client_address[0],
                    "status": data.get("status", "UNKNOWN"),
                    "bundle_hash": data.get("bundle_hash"),
                    "downloaded": data.get("downloaded", 0),
                    "skipped": data.get("skipped", 0),
                    "temp_c": data.get("temp_c"),
                    "fan_rpm": data.get("fan_rpm"),
                    "last_seen": time.time(),
                }
                if not prev or data.get("downloaded", 0) > 0:
                    record_sync_log(
                        f"{node_id} ({self.client_address[0]}) -> {data.get('status')} | tải mới: {data.get('downloaded', 0)}"
                    )
                self.send_json(200, {"status": "ok"})
            except Exception as error:
                self.send_json(400, {"status": "error", "message": str(error)})
            return

        if parsed.path != '/api/library/import-zip':
            self.send_json(404, {"status": "error", "message": "Không tìm thấy API."})
            return
        try:
            content_length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            content_length = 0
        if not 0 < content_length <= MAX_ZIP_UPLOAD_BYTES:
            self.send_json(413, {"status": "error", "message": "ZIP phải có kích thước từ 1 byte đến 250 MB."})
            return
        query = parse_qs(parsed.query)
        filename = Path(unquote(query.get('filename', ['model.zip'])[0])).name
        display_name = unquote(query.get('name', [''])[0]).strip()
        if Path(filename).suffix.lower() != '.zip':
            self.send_json(400, {"status": "error", "message": "Chỉ nhận tệp .zip."})
            return
        try:
            with tempfile.TemporaryDirectory(prefix='ar-zip-upload-') as temporary:
                archive = Path(temporary) / filename
                archive.write_bytes(self.rfile.read(content_length))
                python = VENV_PYTHON if VENV_PYTHON.exists() else Path(sys.executable)
                command = [str(python), str(IMPORT_SCRIPT), str(archive)]
                if display_name:
                    command.extend(['--name', display_name])
                result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, encoding='utf-8', timeout=180)
                if result.returncode != 0:
                    detail = (result.stderr or result.stdout or 'Không thể đọc ZIP.').strip().splitlines()[-1]
                    raise RuntimeError(detail)
                payload = json.loads(result.stdout.strip().splitlines()[-1])
            self.send_json(201, {"status": "success", **payload})
        except subprocess.TimeoutExpired:
            self.send_json(504, {"status": "error", "message": "Nhập ZIP quá lâu; hãy dùng model nhỏ hơn."})
        except Exception as error:
            self.send_json(400, {"status": "error", "message": str(error)})

    def do_GET(self):
        parsed = urlparse(self.path)

        # 1. Silently handle Chrome/Edge DevTools probes
        if parsed.path.startswith('/.well-known/'):
            self.send_response(204)
            self.end_headers()
            return

        # 1b. Edge-First Sync Manifest API: GET /api/sync/manifest
        if parsed.path == '/api/sync/manifest':
            try:
                self.send_json(200, build_sync_manifest())
            except Exception as e:
                self.send_json(500, {"status": "error", "message": str(e)})
            return

        # 1c. Edge-First Sync File Pull API: GET /api/sync/file?path=...
        if parsed.path == '/api/sync/file':
            query = parse_qs(parsed.query)
            rel_path = unquote(query.get('path', [''])[0])
            target = resolve_sync_file(rel_path)
            if not target:
                self.send_json(404, {"status": "error", "message": "Sync file not found or forbidden."})
                return
            data = target.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'application/octet-stream')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        # 1d. Admin Fleet & Sync Overview API: GET /api/admin/overview
        if parsed.path == '/api/admin/overview':
            try:
                self.send_json(200, build_admin_overview())
            except Exception as e:
                self.send_json(500, {"status": "error", "message": str(e)})
            return

        # 1e. Network / Wi-Fi Online Status API: GET /api/network/status
        if parsed.path == '/api/network/status':
            import socket as _sock
            ip_addr = ''
            internet = False
            try:
                with _sock.socket(_sock.AF_INET, _sock.SOCK_DGRAM) as s:
                    s.settimeout(0.3)
                    s.connect(('10.255.255.255', 1))
                    ip_addr = s.getsockname()[0]
            except Exception:
                pass
            try:
                with _sock.create_connection(('1.1.1.1', 53), timeout=0.6):
                    internet = True
            except Exception:
                pass
            self.send_json(200, {
                "online": bool(internet or ip_addr),
                "wifi_connected": bool(ip_addr),
                "internet": internet,
                "ssid": "",
                "ip": ip_addr,
                "signal_dbm": None,
            })
            return

        if parsed.path == '/api/imu/state':
            self.send_json(200, {
                "available": False,
                "connected": False,
                "chip": "NONE",
                "bus": None,
                "addr": None,
                "hz": 0,
                "sample_seq": 0,
                "quat": [0, 0, 0, 1],
                "euler_deg": [0, 0, 0],
                "error": "Desktop host without Pi I2C MPU-6050",
            })
            return

        # 2. CAD Metadata API: GET /api/parts
        if parsed.path in ('/api/parts', '/api/parts/'):
            try:
                asm_path = os.path.join(DIRECTORY, 'assembly.json')
                with open(asm_path, 'r', encoding='utf-8') as f:
                    asm_data = json.load(f)

                descriptions = {
                    "Base": {
                        "name_vi": "CHÂN ĐẾ CỐ ĐỊNH",
                        "joint_code": "BASE",
                        "description": "Bệ đế cố định gắn sàn/khung máy, chịu toàn bộ mô-men uốn và tải trọng động của tay máy.",
                        "material": "Thép hợp kim kết cấu / Gang xám",
                        "role": "Cố định & Chịu tải"
                    },
                    "Base1": {
                        "name_vi": "KHỚP QUAY TRỤC 1",
                        "joint_code": "J0 - WAIST",
                        "description": "Khớp xoay trục đứng, cho phép toàn bộ cánh tay quét góc quay 360 độ quanh trục Z.",
                        "material": "Hợp kim nhôm 7075-T6",
                        "role": "Quay góc ngang 360°"
                    },
                    "Base2": {
                        "name_vi": "TAY ĐÒN CHÍNH",
                        "joint_code": "J1 - SHOULDER",
                        "description": "Khâu đòn vai chịu tải chính, điều khiển nâng hạ tầm vươn thẳng đứng của robot.",
                        "material": "Hợp kim nhôm cường lực",
                        "role": "Nâng hạ chịu tải chính"
                    },
                    "Base3": {
                        "name_vi": "TAY ĐÒN THỨ CẤP",
                        "joint_code": "J2 - ELBOW",
                        "description": "Khâu đòn khuỷu tay, mở rộng và định vị bán kính hoạt động không gian của tay kẹp.",
                        "material": "Hợp kim nhôm gia công CNC",
                        "role": "Điều chỉnh tầm với"
                    },
                    "Base4": {
                        "name_vi": "CỔ TAY & ĐẦU CÔNG TÁC",
                        "joint_code": "J3 - WRIST",
                        "description": "Khâu chấp hành cuối cùng, điểm gá lắp đầu kẹp phôi hoặc cảm biến đo lường kiểm tra.",
                        "material": "Nhôm Anodized",
                        "role": "Định hướng & Kẹp gắp"
                    }
                }

                parts_list = []
                for inst in asm_data.get('instances', []):
                    pname = inst.get('part_name', inst.get('name', 'Part'))
                    meta = descriptions.get(pname, {
                        "name_vi": pname,
                        "joint_code": pname,
                        "description": f"Chi tiết cơ khí {pname} thuộc cụm cánh tay robot.",
                        "material": "Tiêu chuẩn",
                        "role": "Truyền động"
                    })

                    inst_copy = dict(inst)
                    inst_copy.update(meta)
                    parts_list.append(inst_copy)

                payload = {
                    "status": "success",
                    "device_name": asm_data.get("device_name", "ROBOT_ARM_4DOF"),
                    "total_parts": len(parts_list),
                    "parts": parts_list,
                    "joints": asm_data.get("joints", [])
                }

                response_bytes = json.dumps(payload, ensure_ascii=False, indent=2).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Content-Length', str(len(response_bytes)))
                self.end_headers()
                self.wfile.write(response_bytes)
                return
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({"status": "error", "message": str(e)}).encode())
                return

        # 3. Static files
        return super().do_GET()

def run_server():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    socketserver.TCPServer.allow_reuse_address = True
    with http.server.ThreadingHTTPServer(("", PORT), ARDigitalTwinServer) as httpd:
        print(f"\n=======================================================")
        print(f"🚀 AR DIGITAL TWIN SERVER ĐÃ KHỞI CHẠY!")
        print(f"📡 Địa chỉ: http://localhost:{PORT}")
        print(f"📁 Thư mục phục vụ: {DIRECTORY}")
        print(f"=======================================================\n")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nĐã dừng server.")

if __name__ == '__main__':
    run_server()
