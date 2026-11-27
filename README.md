# RIOAR — AI-Integrated AR Digital Twin for Industrial Inspection

> **Đề tài:** Nghiên cứu và xây dựng hệ thống Digital Twin tích hợp trí tuệ nhân tạo cho kiểm tra thiết bị công nghiệp  
> **Tên tiếng Anh:** *Research and Development of an AI-Integrated Digital Twin System for Industrial Equipment Inspection*  
> **Tác giả:** Huỳnh Ngọc Khanh (`22IT138`) · **Repository:** [`Deluca00/RIOAR`](https://github.com/Deluca00/RIOAR)

**RIOAR** kết hợp **WebGL 3D Digital Twin (Three.js)**, **Stereo AR Passthrough & Hiệu chỉnh quang học kính Triton 6" 2K**, **Điều khiển cử chỉ 2 bàn tay (MediaPipe Hand Landmarker)** với **Menu vòng tay đồng tâm 2 tầng (Triton-style 2-Ring Concentric Palm Radial Launcher)**, **Module Edge AI / IoT Simulator**, cùng toàn bộ **bộ bản vẽ cơ khí CAD 3D (Kính AR Triton, Cánh tay Robot 4-DOF & Cánh tay Robot Cộng đồng 171 chi tiết)** triển khai trọn gói trên **Raspberry Pi 5 + Camera CSI OV5647**.

---

## 1. Ảnh chụp thực tế trên Raspberry Pi 5 AR Kiosk (`1707×960`, Stereo 2 mắt)

| Chế độ quang học sạch (FOV tối đa, ẩn Dock cũ) | Vòng 1 — Menu đồng tâm trên lòng bàn tay trái |
| :---: | :---: |
| ![AR Clean Passthrough](docs/images/ar_clean_passthrough.png) | ![Palm Launcher Ring 1](docs/images/ar_palm_ring1.png) |

| Vòng 2 — Bung công cụ phụ đồng tâm (`AI SCAN`, `QUANG HỌC`, `LƯỚI`, `GIỌNG NÓI`, `HƯỚNG DẪN`, `DOCK CŨ`) | Chế độ Exploded + X-Ray + Thư viện thiết bị Stereo |
| :---: | :---: |
| ![Palm Launcher Ring 2](docs/images/ar_palm_ring2.png) | ![Explode + X-Ray](docs/images/ar_explode_xray.png) |

<details>
<summary>Xem thêm ảnh Thư viện thiết bị CAD Dual-Eye Stereo (171 linh kiện)</summary>

![Dual-Eye Device Library](docs/images/ar_library.png)

</details>

---

## 2. Kiến trúc hệ thống & Luồng điều khiển cử chỉ

### 2.1. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart LR
    CSI["Camera CSI OV5647"] -->|"libcamera + ffmpeg (640x480)"| V4L["v4l2loopback (/dev/video10)"]
    V4L -->|"WebRTC / getUserMedia"| KIOSK["Chromium AR Kiosk (1707x960, ?cam=1&stereo=1&glasses=1&top=48)"]
    KIOSK --> HANDS["MediaPipe Hand Landmarker Offline (21 điểm x 2 tay)"]
    HANDS -->|"Ưu tiên khi mở lòng bàn tay trái"| PALM["Palm Radial Menu 2 tầng (palm-menu.js)"]
    HANDS -->|"Xoay / Zoom / Gắp chi tiết 3D"| HCTRL["Hand Controls & Part Grab"]
    PALM --> THREE["Three.js + Stereo Warp (2 mắt trái/phải)"]
    HCTRL --> THREE
    LIB["Thư viện CAD (STEP / ZIP / STL)"] -->|"scripts/import_*.py & server.py"| THREE
    IOT["IoT & Edge AI (IsolationForest, MQTT/WS)"] -.->|"devices/"| KIOSK
```

### 2.2. Máy trạng thái Triton 2-Ring Concentric Palm Radial Launcher

```mermaid
flowchart TD
    IDLE["Chế độ tự do: Xoay 1-2 tay / Kéo chi tiết 3D"] -->|"Giơ lòng bàn tay trái mở (>220ms, tốc độ < 380 px/s)"| RING1["Mở Tâm Đồng Hồ (📌 GHIM) + Vòng 1 (5 múi chính)"]
    RING1 -->|"Trỏ tay phải + giữ 450ms hoặc Chụm ngón"| ACT1["EXPLODE / X-RAY / THƯ VIỆN / RESET"]
    RING1 -->|"Chọn ⚙ CÔNG CỤ ▸"| RING2["Bung Vòng 2 đồng tâm (6 múi phụ)"]
    RING2 -->|"Chọn 1 trong 6 công cụ"| ACT2["AI SCAN / QUANG HỌC / LƯỚI / GIỌNG NÓI / HƯỚNG DẪN / DOCK CŨ"]
    RING1 -->|"Chạm tâm đồng hồ"| PIN["Ghim cố định menu (dùng 1 tay hoặc nhiều bước)"]
    PIN -->|"Úp tay khi bỏ ghim / nhấn ESC"| IDLE
    RING1 -->|"Úp lòng bàn tay trái (>450ms) khi không ghim"| IDLE
```

---

## 3. Tính năng chính & Cách điều khiển

### 3.1. Điều khiển bằng Cử chỉ Bàn tay & Menu Vòng Tay 2 Tầng
- **Nhận diện 2 bàn tay đồng thời (`numHands: 2`):**
  - **Tay trái (Mở lòng bàn tay hướng camera ≥ 220ms):** Bung **Menu đồng tâm 2 tầng** chiếu đối xứng hai mắt trái/phải (`leftRect < 853.5px`, `rightRect > 853.5px`, nằm hoàn toàn dưới ngưỡng cắt kính `top=48%`).
  - **Tay phải (Ngón trỏ):** Điều khiển vòng trỏ sáng chọn múi quạt theo tọa độ cực $(r, \theta)$; **giữ 450ms (Dwell)** hoặc **Chụm ngón cái–trỏ (Pinch)** để kích hoạt.
  - **1 bàn tay dự phòng:** Khi chỉ có 1 tay trên khung hình, hỗ trợ xoay cổ tay (wrist roll) khi đang mở menu hoặc ghim tâm đồng hồ để tiếp tục chọn.
- **Cấu trúc các vòng:**
  - **Tâm (`r=44`):** Hiển thị giờ `HH:MM` + trạng thái (`AR MENU` / `📌 GHIM` / `CHI TIẾT`); chạm để **Ghim / Bỏ ghim**.
  - **Vòng 1 (`r=52..114`):** `EXPLODE` (hoặc `ASSEMBLE`), `X-RAY`, `THƯ VIỆN`, `RESET`, `⚙ CÔNG CỤ ▸` (khi đang soi 1 chi tiết: `ZOOM +`, `ZOOM −`, `VỪA KHUNG`, `ĐÓNG`, `⚙ CÔNG CỤ ▸`).
  - **Vòng 2 (`r=122..188`):** `AI SCAN` (shader quét hologram), `QUANG HỌC` (K1, Keystone 45°, IPD, Zoom, Top%), `LƯỚI` (căn kính 2560×1440), `GIỌNG NÓI`, `HƯỚNG DẪN`, `▤ DOCK CŨ` (bật/tắt thanh dock cổ điển).
- **Phím tắt nhanh:** `M` bật/tắt nhanh bản xem trước Menu Vòng Tay (có ghim), `Escape` đóng menu/modal hoặc đặt lại góc nhìn.

### 3.2. Tính năng Digital Twin 3D & AR Stereo
- **Đa thiết bị CAD (`public/library/`):** Tải sẵn **Cánh tay robot 4 bậc tự do (5 linh kiện)** và **Cánh tay robot cộng đồng (171 linh kiện)**; hỗ trợ nạp thêm qua upload `.zip` (STEP/STL) ngay trong giao diện Thư viện.
- **Kính AR Dual-Eye (`stereo-warp.js`):** Khử méo thùng kính lúp (barrel distortion `K1`), hiệu chỉnh nghiêng gương kết hợp 45° (`Keystone`), chỉnh IPD hai mắt, cắt vùng hiển thị phía trên (`?top=48`), gương HUD 2 mắt độc lập chống đè lớp ở ranh giới mũi.
- **Tách khối & X-Ray & AI Scan:** Tách rời đồng tâm mọi linh kiện (`Exploded View`), nhìn xuyên thấu wireframe phát sáng (`X-Ray`), shader quét hologram theo trục đứng (`AI Scan`), và thẻ chẩn đoán rung động/chi tiết từng part.

---

## 4. Bản vẽ kỹ thuật cơ khí & Mô hình CAD (`Triton AR Headset` & `Robotic Arms`)

Toàn bộ dữ liệu cơ khí, kích thước đo trực tiếp từ lưới STL và bản vẽ lắp ráp đều đi kèm trong repository:

### 4.1. Bản vẽ cụm kính AR Triton (Free-Space Combiner, 6" 2K LCD)

| Bản vẽ lắp ráp đánh nhãn chi tiết (`TritonProject`) | Lắp ráp CAD Triton (không gồm gương phản xạ thương mại) |
| :---: | :---: |
| ![Triton Labeled Drawing](TritonProject/Mechanical/imgs/labeledDrawing.png) | ![Triton Assembly](Triton_Research/images/01_triton_original_assembly.png) |

| Cụm nổ ngàm giữ gương (`Halo` & `Lens Attacher`) | Kích thước ngàm gắn gương phản xạ (`Lens attacher part 1 & 2`) |
| :---: | :---: |
| ![Reflector Mount Exploded](Triton_Research/images/05_reflector_mount_exploded.png) | ![Lens Attacher Dimensions](Triton_Research/images/06_lens_attacher_dimensions.png) |

- **Thông số kích thước chính (đo từ STL gốc tại [02_Triton_CAD_Dimensions.csv](Triton_Research/02_Triton_CAD_Dimensions.csv)):**
  - Khung **Halo (`Halo.stl`)**: `184.511 × 114.471 × 21.029 mm`
  - Khay màn hình (`Display Trey.stl`, LCD 6" `LS060R1SX01`/`LS060R1SX02` `1440×2560 @ 60Hz`): `82.500 × 149.172 × 6.000 mm`
  - Ngàm giữ gương (`Lens attacher part 1.stl` / `part 2.stl`): cao `159.331 mm` / `148.487 mm`, dày `9.000 mm`, hợp khối 2 ngàm `71.590 × 163.817 × 14.872 mm`
- **Toàn bộ 15 file STL in 3D kính Triton:** [`TritonProject/Mechanical/TritonSTLs/`](TritonProject/Mechanical/TritonSTLs) (`Halo.stl`, `Top Cover.stl`, `Display Trey.stl`, `Display Bracket Left/Right.stl`, `LCD Driver Mount.stl`, `Lens attacher part 1/2.stl`, `Rosen Bridge .stl`, `Leap Motion Case.stl`, `Head Press.stl`, `Strap Holder Left/Right.stl`, `Nut.stl`, `Peg.stl`) + bản nén [`TritonSTLs.zip`](TritonProject/Mechanical/TritonSTLs.zip).
- **Hồ sơ nghiên cứu phần cứng kính & reflector:** [`Triton_Research/`](Triton_Research) gồm [phân tích repo Triton](Triton_Research/01_Triton_Repository_Analysis.md), [bảng đo STL](Triton_Research/02_Triton_CAD_Dimensions.csv), [khảo sát HRBOX2](Triton_Research/03_HRBOX2_Research.md), [báo cáo tương thích reflector](Triton_Research/04_Reflector_Compatibility_Report.md), [kế hoạch chỉnh sửa adapter](Triton_Research/05_Modification_Plan.md) và [BOM mua linh kiện](Triton_Research/06_BOM_and_Sourcing.md).

### 4.2. Bản vẽ & Mô hình Cánh tay Robot 3D

| Cánh tay Robot Cộng đồng (`171 linh kiện`, NEMA 17 + Truyền động đai GT2) | Tài nguyên CAD & Mô phỏng đi kèm |
| :---: | :--- |
| ![Community Robotic Arm Render](Robot%20Arm%20-%20Community%20Version%20CAD%20(3D%20Printed%20Robotic%20Arm)/Robotic%20Arm%20Rendering.png) | • **Community Robot Arm:** [`Robot Arm - Community Version CAD (3D Printed Robotic Arm)/`](Robot%20Arm%20-%20Community%20Version%20CAD%20(3D%20Printed%20Robotic%20Arm)) gồm bản vẽ PDF tổng thành ([`Complete Robotic Arm Assembly...pdf`](Robot%20Arm%20-%20Community%20Version%20CAD%20(3D%20Printed%20Robotic%20Arm)/Complete%20Robotic%20Arm%20Assembly%20(with%20Dual%20Manipulator+140mm%20Shank).pdf)), [`BOM.pdf`](Robot%20Arm%20-%20Community%20Version%20CAD%20(3D%20Printed%20Robotic%20Arm)/BOM.pdf), [`Screws and Nuts BOM.pdf`](Robot%20Arm%20-%20Community%20Version%20CAD%20(3D%20Printed%20Robotic%20Arm)/Screws%20and%20Nuts%20BOM.pdf), file lắp `.SLDASM`/`.STEP` và đầy đủ STL in 3D.<br>• **Robot Arm 4-DOF & Simulink:** [`arm_robot/`](arm_robot) gồm [`ROBOT_KITHUAT_MO_HINH.SLDASM`](arm_robot/ROBOT_KITHUAT_MO_HINH.SLDASM), các chi tiết `Base..Base4` (`.SLDPRT`/`.STEP`), mô hình Simulink [`ROBOT_KITHUAT_MO_HINH.slx`](arm_robot/ROBOT_KITHUAT_MO_HINH.slx) và giao diện MATLAB [`ui_control.m`](arm_robot/ui_control.m). |

---

## 5. Cài đặt, Chạy cục bộ & Triển khai Raspberry Pi 5

### 5.1. Chạy thử trên máy tính Windows / Linux
1. Khởi chạy web server Python:
   ```bash
   python server.py
   ```
   Mở trình duyệt tại:
   - Desktop chuẩn: `http://localhost:8000/`
   - Giả lập kính AR Stereo 2 mắt: `http://localhost:8000/?stereo=1&glasses=1&top=48`
   *(Mẹo: nhấn phím `M` hoặc chọn **🖐 MENU VÒNG TAY** trong `⚙ CÔNG CỤ` để xem/thử menu vòng tay bất kỳ lúc nào mà không cần camera.)*

2. Cài Playwright (nếu cần chạy kiểm thử tự động) và chạy bộ test Palm Launcher:
   ```bash
   npm install
   node tests/palm-menu.mjs
   ```

3. Chuyển đổi file CAD `.STEP` thành gói thiết bị Web AR:
   ```bash
   python scripts/import_step_to_library.py <path-to-model.STEP> --id my-device --name "My Device"
   ```

### 5.2. Triển khai trọn gói lên Raspberry Pi 5 + Kính AR Triton 2K
Toàn bộ script cài đặt dịch vụ (`systemd`: `datk-edge-web`, `datk-csi-cam`, `datk-edge-sync`), biên dịch `v4l2loopback` cho camera CSI OV5647, nạp EDID `1440×2560` cho màn hình Triton và cấu hình tự khởi động Chromium AR Kiosk nằm trong [`deploy/pi5_ar_bundle/`](deploy/pi5_ar_bundle). Xem hướng dẫn chi tiết từng bước tại [README_64GB_SETUP.md](deploy/pi5_ar_bundle/README_64GB_SETUP.md).

---

## 6. Cấu trúc thư mục chính & Tài liệu kỹ thuật

```text
RIOAR/
├── public/                        # Ứng dụng Web AR Digital Twin & MediaPipe offline
│   ├── index.html, style.css      # Giao diện HUD FUI + CSS cho Palm Radial SVG & Stereo Mirrors
│   ├── app.js                     # Điều phối Three.js, Library, Stereo HUD & Palm Launcher
│   ├── palm-menu.js               # Menu vòng tay đồng tâm 2 tầng + thuật toán hướng lòng bàn tay
│   ├── hands.js, gestures.js      # MediaPipe 2-hand tracker & phân loại cử chỉ 21 landmark
│   ├── hand-controls.js, hand-ui.js, air-gestures.js, part-grab.js, object-rotation.js
│   ├── stereo-warp.js             # Shader hiệu chỉnh quang học 2 mắt (K1, Keystone, IPD, Top%)
│   ├── library/                   # Kho CAD sẵn có (robot-arm-4dof & community-robot-arm)
│   └── models/, vendor/           # hand_landmarker.task & Three.js / GSAP offline
├── deploy/pi5_ar_bundle/          # Bộ cài Raspberry Pi 5 (EDID, CSI OV5647, Wayland/Labwc, Kiosk)
├── devices/                       # Module Edge AI (IsolationForest) & IoT Gateway Simulator
├── scripts/                       # Tool import STEP/ZIP -> STL manifest & sync vendor
├── tests/                         # Bộ kiểm thử Playwright (palm-menu.mjs, grab.mjs, pipeline.mjs...)
├── TritonProject/                 # Bộ STL + bản vẽ cơ khí kính AR Triton
├── Triton_Research/               # Báo cáo kích thước STL, tương thích HRBOX2, kế hoạch adapter & BOM
├── arm_robot/                     # SolidWorks 4-DOF, STEP, Simulink (.slx) & MATLAB GUI
├── Robot Arm - Community Version CAD (3D Printed Robotic Arm)/  # Bộ CAD, STEP, STL & PDF BOM 171 chi tiết
├── TaiLieu/                       # Đề cương chi tiết ĐATN (Huỳnh Ngọc Khanh - 22IT138)
├── docs/images/                   # Ảnh kiểm thử thực tế từ Raspberry Pi 5 AR Kiosk
├── server.py                      # HTTP server cục bộ + API /api/parts, /api/network/status, /api/library/import-zip
├── PROJECT_DOCUMENTATION.vi.md    # Tài liệu kiến trúc hệ thống chi tiết (Tiếng Việt)
├── TONG_HOP_DU_AN_DATK_2027.md    # Tổng hợp toàn diện dự án
└── FUNCTIONS.md / FUNCTIONS.vi.md # Tài liệu tham chiếu API/Hàm nội bộ
```

---

## 7. Tài liệu tham khảo & Nguồn mở
- **Triton AR Headset & Triton AR Launcher concept:** Graham Atlee — [TritonProject](https://github.com/gatlee21/TritonProject) & [Triton Mechanical Guide](https://gatlee21.github.io/TritonProject-Guide/mechanical.html)
- **Đồ họa 3D & Hoạt ảnh:** Three.js `0.128.0`, GSAP `3.12.5`
- **Thị giác máy tính trên trình duyệt:** MediaPipe Tasks Vision (`hand_landmarker.task`)
