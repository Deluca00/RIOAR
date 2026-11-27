"""Safely turn a ZIP containing CAD files into a device-library entry.

An assembly STEP is preferred because it contains each part's installed
location.  Archives containing only STL files are also accepted; those files
are imported as they are, which is useful for models already exported as a
single assembled scene.
"""

from __future__ import annotations

import argparse
import json
import shutil
import tempfile
import zipfile
from pathlib import Path, PurePosixPath

from import_step_to_library import LIBRARY, PALETTE, register_device, slug, import_step, write_placeholder_thumbnail


MAX_UNPACKED_BYTES = 500 * 1024 * 1024
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}


def safe_extract(archive_path: Path, destination: Path) -> list[Path]:
    """Extract regular files only, rejecting Zip Slip and oversized archives."""
    if not zipfile.is_zipfile(archive_path):
        raise ValueError("Tệp tải lên không phải ZIP hợp lệ.")
    extracted: list[Path] = []
    total_size = 0
    with zipfile.ZipFile(archive_path) as archive:
        for info in archive.infolist():
            member = PurePosixPath(info.filename)
            if info.is_dir() or member.is_absolute() or ".." in member.parts:
                if info.is_dir():
                    continue
                raise ValueError("ZIP chứa đường dẫn không an toàn.")
            # Unix symlink mode in the metadata.  Imports never need links.
            if (info.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError("ZIP không được chứa symbolic link.")
            total_size += info.file_size
            if total_size > MAX_UNPACKED_BYTES:
                raise ValueError("ZIP giải nén vượt giới hạn 500 MB.")
            target = destination.joinpath(*member.parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(info) as source, target.open("wb") as output:
                shutil.copyfileobj(source, output)
            extracted.append(target)
    return extracted


def unique_device_id(preferred: str) -> str:
    base = slug(preferred)
    candidate = base
    suffix = 2
    while (LIBRARY / candidate).exists():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


def import_stl_files(stl_files: list[Path], device_id: str, name: str, thumbnail: Path | None, archive_name: str) -> Path:
    output = LIBRARY / device_id
    parts_dir = output / "parts"
    parts_dir.mkdir(parents=True)
    used_names: set[str] = set()
    parts = []
    for index, source in enumerate(sorted(stl_files), start=1):
        base = slug(source.stem) or f"part-{index:03d}"
        part_name = base
        suffix = 2
        while part_name in used_names:
            part_name = f"{base}-{suffix}"
            suffix += 1
        used_names.add(part_name)
        destination = parts_dir / f"{part_name}.stl"
        shutil.copy2(source, destination)
        parts.append({
            "part_name": part_name,
            "stl_file": f"parts/{destination.name}",
            "mass": 0,
            "color": PALETTE[(index - 1) % len(PALETTE)],
            "translation": [0, 0, 0],
            "rotation": [1, 0, 0, 0, 1, 0, 0, 0, 1],
            "name_vi": source.stem,
            "joint_code": f"PART-{index:02d}",
            "description": "Linh kiện được nhập tự động từ ZIP; có thể bổ sung metadata sau.",
            "material": "Chưa khai báo",
            "role": "Linh kiện cơ khí",
        })
    thumbnail_name = write_placeholder_thumbnail(
        output, name, f"STL MODEL · {len(parts)} PARTS")
    if thumbnail:
        thumbnail_name = thumbnail.name
        shutil.copy2(thumbnail, output / thumbnail_name)
    manifest = {
        "schema_version": 1,
        "id": device_id,
        "name": name.upper(),
        "name_vi": name,
        "category": "Nhập từ ZIP",
        "description": f"Model STL được nhập tự động từ {archive_name}, gồm {len(parts)} linh kiện.",
        "thumbnail": thumbnail_name,
        "units": "millimetres",
        "source": {"format": "STL", "location": archive_name},
        "tags": ["ZIP", "STL", "nhập tự động"],
        "parts": parts,
        "joints": [],
    }
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    register_device(device_id)
    return output


def import_zip(archive_path: Path, name: str | None = None) -> tuple[str, Path, str]:
    with tempfile.TemporaryDirectory(prefix="ar-cad-import-") as temporary:
        files = safe_extract(archive_path, Path(temporary))
        step_files = [file for file in files if file.suffix.lower() in {".step", ".stp"}]
        stl_files = [file for file in files if file.suffix.lower() == ".stl"]
        images = [file for file in files if file.suffix.lower() in IMAGE_EXTENSIONS]
        if not step_files and not stl_files:
            raise ValueError("ZIP cần có file .STEP/.STP hoặc ít nhất một file .STL.")
        device_name = (name or archive_path.stem).strip() or "Thiết bị CAD"
        device_id = unique_device_id(device_name)
        thumbnail = images[0] if images else None
        if step_files:
            # A whole assembly is usually the largest STEP in a CAD package.
            source = max(step_files, key=lambda file: file.stat().st_size)
            result = import_step(source, device_id, device_name, "Nhập từ ZIP", thumbnail, 0.5, False)
            return device_id, result, "STEP"
        result = import_stl_files(stl_files, device_id, device_name, thumbnail, archive_path.name)
        return device_id, result, "STL"


def main() -> None:
    parser = argparse.ArgumentParser(description="Import a STEP/STL ZIP into public/library")
    parser.add_argument("archive", type=Path)
    parser.add_argument("--name")
    args = parser.parse_args()
    archive = args.archive.resolve()
    if not archive.is_file():
        parser.error(f"Không thấy ZIP: {archive}")
    device_id, output, source_format = import_zip(archive, args.name)
    print(json.dumps({"device_id": device_id, "path": str(output), "source_format": source_format}, ensure_ascii=False))


if __name__ == "__main__":
    main()
