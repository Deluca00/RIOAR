"""
Edge-First Delta Sync Client for Raspberry Pi 5 AR Glasses (DATK_2027)
- Checks Server (/api/sync/manifest) when network is available.
- Compares SHA-256 hashes against local files and downloads ONLY new/changed files.
- Keeps local runtime & Edge AI working cleanly when offline.
Uses Python standard library only (zero external dependencies).
"""

import argparse
import hashlib
import json
import os
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_pi_telemetry() -> dict:
    temp_c = None
    fan_rpm = None
    thermal = Path("/sys/class/thermal/thermal_zone0/temp")
    if thermal.is_file():
        try:
            temp_c = round(int(thermal.read_text().strip()) / 1000.0, 1)
        except Exception:
            pass
    hwmon_dir = Path("/sys/class/hwmon")
    if hwmon_dir.is_dir():
        for fan_file in hwmon_dir.glob("hwmon*/fan1_input"):
            try:
                fan_rpm = int(fan_file.read_text().strip())
                break
            except Exception:
                pass
    return {"temp_c": temp_c, "fan_rpm": fan_rpm}


def post_heartbeat(server_url: str, state: dict):
    telemetry = read_pi_telemetry()
    payload = {
        "node_id": socket.gethostname(),
        "status": state.get("status", "UNKNOWN"),
        "bundle_hash": state.get("bundle_hash"),
        "downloaded": state.get("downloaded", 0),
        "skipped": state.get("skipped", 0),
        **telemetry,
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        f"{server_url}/api/sync/heartbeat",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=4.0):
            pass
    except Exception:
        pass


def fetch_json(url: str, timeout: float = 5.0) -> dict:
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: Path, expected_sha: str, timeout: float = 20.0) -> int:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f".{dest.name}.tmp")
    digest = hashlib.sha256()
    total = 0
    with urllib.request.urlopen(url, timeout=timeout) as resp, tmp.open("wb") as out:
        for chunk in iter(lambda: resp.read(65536), b""):
            out.write(chunk)
            digest.update(chunk)
            total += len(chunk)
    actual_sha = digest.hexdigest()
    if actual_sha != expected_sha:
        tmp.unlink(missing_ok=True)
        raise ValueError(f"Checksum mismatch for {dest.name}: {actual_sha} != {expected_sha}")
    os.replace(tmp, dest)
    return total


def sync_once(server_url: str, target_dir: Path, prune: bool = False) -> dict:
    server_url = server_url.rstrip("/")
    state_path = target_dir / "sync_state.json"
    target_dir.mkdir(parents=True, exist_ok=True)

    try:
        manifest = fetch_json(f"{server_url}/api/sync/manifest", timeout=5.0)
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        state = {
            "status": "OFFLINE",
            "server": server_url,
            "checked_at": round(time.time(), 3),
            "error": str(exc),
        }
        state_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[SYNC] OFFLINE ({exc}) -> Tiếp tục chạy bằng dữ liệu local tại {target_dir}")
        return state

    remote_files = manifest.get("files", [])
    remote_paths = set()
    downloaded = 0
    skipped = 0
    bytes_pulled = 0

    for entry in remote_files:
        rel = entry["path"]
        expected_sha = entry["sha256"]
        remote_paths.add(rel)
        local_file = target_dir / rel

        if local_file.is_file() and sha256_file(local_file) == expected_sha:
            skipped += 1
            continue

        file_url = f"{server_url}/api/sync/file?path={urllib.parse.quote(rel)}"
        size = download_file(file_url, local_file, expected_sha)
        downloaded += 1
        bytes_pulled += size
        print(f"[SYNC] ↓ Đã tải ({size} B): {rel}")

    removed = 0
    if prune:
        for folder in ("public", "devices"):
            base = target_dir / folder
            if not base.exists():
                continue
            for item in list(base.rglob("*")):
                if item.is_file() and "__pycache__" not in item.parts:
                    rel = item.relative_to(target_dir).as_posix()
                    if rel not in remote_paths:
                        item.unlink()
                        removed += 1

    state = {
        "status": "SYNCED",
        "server": server_url,
        "checked_at": round(time.time(), 3),
        "bundle_hash": manifest.get("bundle_hash"),
        "total_remote_files": len(remote_files),
        "downloaded": downloaded,
        "skipped": skipped,
        "removed": removed,
        "bytes_pulled": bytes_pulled,
    }
    state_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    post_heartbeat(server_url, state)
    print(
        f"[SYNC] ONLINE -> Tổng: {len(remote_files)} file | Tải mới/cập nhật: {downloaded} "
        f"({bytes_pulled / 1024:.1f} KB) | Giữ nguyên (trùng SHA-256): {skipped}"
    )
    return state


def main():
    parser = argparse.ArgumentParser(description="Edge-First Delta Sync Client for DATK_2027")
    parser.add_argument("--server", default="http://192.168.137.1:8000", help="Server base URL")
    parser.add_argument("--target", default=str(Path.home() / "datk_edge"), help="Local edge cache directory")
    parser.add_argument("--interval", type=int, default=15, help="Polling interval in seconds")
    parser.add_argument("--once", action="store_true", help="Run one sync check and exit")
    parser.add_argument("--prune", action="store_true", help="Remove local files deleted on server")
    args = parser.parse_args()

    target_dir = Path(args.target).resolve()
    if args.once:
        sync_once(args.server, target_dir, prune=args.prune)
        return

    print(f"[EDGE SYNC] Bắt đầu theo dõi cập nhật từ {args.server} mỗi {args.interval}s -> {target_dir}")
    while True:
        sync_once(args.server, target_dir, prune=args.prune)
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
