"""Import a STEP assembly into the web CAD device library.

The reader preserves STEP assembly locations. Each leaf occurrence is exported
as one STL with its placement baked into the geometry, so the viewer can still
select, grab, isolate and X-RAY every part without an external CAD program.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
from pathlib import Path
from xml.sax.saxutils import escape

from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.StlAPI import StlAPI_Writer
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDF import TDF_LabelSequence
from OCP.TDocStd import TDocStd_Document
from OCP.TDataStd import TDataStd_Name
from OCP.XCAFDoc import XCAFDoc_DocumentTool, XCAFDoc_ShapeTool


ROOT = Path(__file__).resolve().parents[1]
LIBRARY = ROOT / "public" / "library"
PALETTE = [[0.28, 0.65, 0.85], [0.42, 0.45, 0.96], [0.67, 0.32, 0.91], [0.04, 0.72, 0.83], [0.91, 0.67, 0.03]]


def slug(value: str) -> str:
    value = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return value or "device"


def label_name(label) -> str:
    attribute = TDataStd_Name()
    if label.FindAttribute(TDataStd_Name.GetID_s(), attribute):
        value = attribute.Get()
        return value.ToExtString().strip()
    return ""


def leaf_labels(shape_tool, label):
    children = TDF_LabelSequence()
    if XCAFDoc_ShapeTool.GetComponents_s(label, children, False):
        for index in range(1, children.Length() + 1):
            yield from leaf_labels(shape_tool, children.Value(index))
        return
    shape = XCAFDoc_ShapeTool.GetShape_s(label)
    if not shape.IsNull():
        yield label, shape


def write_stl(shape, destination: Path, deflection: float) -> None:
    mesh = BRepMesh_IncrementalMesh(shape, deflection)
    mesh.Perform()
    writer = StlAPI_Writer()
    # Binary STL is much smaller than ASCII for assemblies with many screws,
    # bearings and repeated hardware, so it reaches the browser far faster.
    writer.ASCIIMode = False
    writer.Write(shape, str(destination))


def write_placeholder_thumbnail(destination: Path, name: str, subtitle: str) -> str:
    """Create a card image when an imported archive has no screenshot."""
    filename = "thumbnail.svg"
    title = escape(name.strip()[:42] or "CAD DEVICE")
    caption = escape(subtitle.strip()[:48])
    (destination / filename).write_text(
        f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" role="img">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#05131f"/>
      <stop offset="1" stop-color="#0b2635"/>
    </linearGradient>
  </defs>
  <rect width="320" height="180" fill="url(#bg)"/>
  <g fill="none" stroke="#00f0ff" stroke-opacity=".28">
    <path d="M0 45h320M0 90h320M0 135h320M80 0v180M160 0v180M240 0v180"/>
  </g>
  <g fill="none" stroke="#00f0ff" stroke-width="2">
    <path d="M52 132V78l40-24 40 24v54l-40 24z"/>
    <path d="M92 102v30l40-24V78l-40 24z"/>
  </g>
  <text x="160" y="58" fill="#e8fdff" font-family="monospace" font-size="15" text-anchor="middle">{title}</text>
  <text x="160" y="164" fill="#00f0ff" font-family="monospace" font-size="10" text-anchor="middle" letter-spacing="1">{caption}</text>
</svg>
''', encoding="utf-8")
    return filename


def register_device(device_id: str) -> None:
    index_path = LIBRARY / "index.json"
    data = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {"schema_version": 1, "title": "THƯ VIỆN THIẾT BỊ CAD", "devices": []}
    entry = {"id": device_id, "manifest": f"library/{device_id}/manifest.json"}
    data["devices"] = [device for device in data.get("devices", []) if device.get("id") != device_id]
    data["devices"].append(entry)
    index_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def import_step(step_file: Path, device_id: str, name: str, category: str, thumbnail: Path | None, deflection: float, replace: bool, source_location: str | None = None) -> Path:
    output = LIBRARY / device_id
    parts_dir = output / "parts"
    if output.exists():
        if not replace:
            raise FileExistsError(f"Thiết bị '{device_id}' đã tồn tại: {output}")
        # `device_id` is slugged, therefore this generated target remains a
        # direct child of public/library and cannot resolve outside it.
        if output.parent.resolve() != LIBRARY.resolve():
            raise RuntimeError(f"Refusing to replace outside library: {output}")
        shutil.rmtree(output)
    parts_dir.mkdir(parents=True)

    reader = STEPCAFControl_Reader()
    reader.SetNameMode(True)
    reader.SetColorMode(True)
    if reader.ReadFile(str(step_file)) != 1:
        raise RuntimeError(f"Không đọc được STEP: {step_file}")
    document = TDocStd_Document(TCollection_ExtendedString("cad-library"))
    if not reader.Transfer(document):
        raise RuntimeError("STEP không thể chuyển sang cấu trúc assembly.")
    shape_tool = XCAFDoc_DocumentTool.ShapeTool_s(document.Main())
    roots = TDF_LabelSequence()
    shape_tool.GetFreeShapes(roots)
    leaves = []
    for root_index in range(1, roots.Length() + 1):
        leaves.extend(leaf_labels(shape_tool, roots.Value(root_index)))
    if not leaves:
        raise RuntimeError("Không tìm thấy part trong STEP assembly.")

    parts = []
    used_names: set[str] = set()
    for index, (label, shape) in enumerate(leaves, start=1):
        source_name = label_name(label)
        # Some STEP exporters only emit NAUO1/NAUO2 occurrence identifiers.
        # Present those as stable, readable library names instead.
        is_generic_name = bool(re.fullmatch(r"NAUO\d*", source_name, flags=re.IGNORECASE))
        display_name = source_name if source_name and not is_generic_name else f"LINH KIỆN {index:03d}"
        base_name = slug(source_name if source_name and not is_generic_name else f"part-{index:03d}")
        part_name = base_name
        suffix = 2
        while part_name in used_names:
            part_name = f"{base_name}-{suffix}"
            suffix += 1
        used_names.add(part_name)
        filename = f"{part_name}.stl"
        write_stl(shape, parts_dir / filename, deflection)
        parts.append({
            "part_name": part_name,
            "stl_file": f"parts/{filename}",
            "mass": 0,
            "color": PALETTE[(index - 1) % len(PALETTE)],
            "translation": [0, 0, 0],
            "rotation": [1, 0, 0, 0, 1, 0, 0, 0, 1],
            "name_vi": display_name,
            "joint_code": f"PART-{index:02d}",
            "description": "Linh kiện được nhập tự động từ STEP assembly; có thể bổ sung mô tả kỹ thuật sau.",
            "material": "Chưa khai báo",
            "role": "Linh kiện cơ khí"
        })

    thumbnail_name = write_placeholder_thumbnail(
        output, name, f"STEP ASSEMBLY · {len(parts)} PARTS")
    if thumbnail and thumbnail.exists():
        thumbnail_name = thumbnail.name
        shutil.copy2(thumbnail, output / thumbnail_name)
    try:
        default_source_location = str(step_file.relative_to(ROOT)).replace("\\", "/")
    except ValueError:
        default_source_location = step_file.name
    manifest = {
        "schema_version": 1,
        "id": device_id,
        "name": name.upper(),
        "name_vi": name,
        "category": category,
        "description": f"Assembly STEP đã nhập tự động, gồm {len(parts)} linh kiện.",
        "thumbnail": thumbnail_name,
        "units": "millimetres",
        "source": {"format": "STEP", "location": source_location or default_source_location},
        "tags": ["STEP", "CAD", "nhập tự động"],
        "parts": parts,
        "joints": []
    }
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    register_device(device_id)
    return output


def main() -> None:
    parser = argparse.ArgumentParser(description="Import STEP assembly into public/library")
    parser.add_argument("step_file", type=Path)
    parser.add_argument("--id", required=True, dest="device_id")
    parser.add_argument("--name", required=True)
    parser.add_argument("--category", default="Thiết bị cơ khí")
    parser.add_argument("--thumbnail", type=Path)
    parser.add_argument("--deflection", type=float, default=0.5, help="STL mesh tolerance in source units")
    parser.add_argument("--replace", action="store_true", help="Replace an existing generated device with the same id")
    args = parser.parse_args()
    source = args.step_file.resolve()
    if not source.is_file():
        parser.error(f"Không thấy STEP: {source}")
    result = import_step(source, slug(args.device_id), args.name, args.category, args.thumbnail.resolve() if args.thumbnail else None, args.deflection, args.replace)
    print(f"Imported to {result}")


if __name__ == "__main__":
    main()
