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
    V4L -->|"WebRTC / getUserMedia"| KIOSK["Chromium AR Kiosk (1600x900, wide optics, full-frame AR)"]
    KIOSK --> HANDS["MediaPipe Hand Landmarker Offline (21 điểm x 2 tay)"]
    HANDS -->|"Ưu tiên khi mở lòng bàn tay trái"| PALM["Palm Radial Menu 2 tầng (palm-menu.js)"]
    HANDS -->|"Xoay / Zoom / Gắp chi tiết 3D"| HCTRL["Hand Controls & Part Grab"]
    PALM --> THREE["Three.js + Stereo Warp (2 mắt trái/phải)"]
    HCTRL --> THREE
    LIB["Thư viện CAD (STEP / ZIP / STL)"] -->|"scripts/import_*.py & server.py"| THREE
    IOT["IoT & Edge AI (IsolationForest, MQTT/WS)"] -.->|"devices/"| KIOSK
```

### 2.2. Máy trạng thái Triton Single-Ring Paged Palm Radial Launcher

```mermaid
flowchart TD
    IDLE["Chế độ tự do: Xoay 1-2 tay / Zoom / Chụm xem & gắp chi tiết 3D"] -->|"Giơ LÒNG bàn tay TRÁI mở (>=280ms, tốc độ < 320 px/s)"| RING1["Tầng 1 (r=52..114): Tâm Đồng Hồ + 5 múi chính"]
    RING1 -->|"Trỏ tay PHẢI + giữ 450ms hoặc Chụm ngón"| ACT1["EXPLODE / X-RAY / THƯ VIỆN / RESET"]
    RING1 -->|"Chọn ⚙ CÔNG CỤ ▸"| RING2["Tầng 2 thay vào đúng Vòng 1 (r=52..114, 6 múi phụ)"]
    RING2 -->|"Chọn công cụ phụ"| ACT2["AI SCAN / QUANG HỌC / LƯỚI / GIỌNG NÓI / HƯỚNG DẪN"]
    RING2 -->|"Nắm tay TRÁI 1 lần (>=180ms) rồi xòe ra / hoặc bấm ← QUAY LẠI"| RING1
    RING1 -->|"Chụm hoặc giữ tâm đồng hồ"| PIN["Ghim cố định menu (chụm kéo tâm để dời vị trí 2 mắt)"]
    PIN -->|"Xoay/úp bàn tay TRÁI (>=240ms) hoặc Nắm tay TRÁI"| IDLE
    RING1 -->|"Xoay/úp bàn tay TRÁI (>=240ms) hoặc hạ tay (>450ms)"| IDLE
    RING2 -->|"Xoay/úp bàn tay TRÁI (>=240ms)"| IDLE
```

---

## 3. Tính năng, Cử chỉ & Giao diện Holographic AR (`RIOAR`)

### 3.1. Holographic AR Hand HUD & Khóa Cố Định 2 Bàn Tay ([`hands.js`](public/hands.js))
- **Khóa phân vai cố định Tay Trái – Tay Phải (chống mở nhầm khi giơ cả 2 tay):**
  - **Tay Trái thật (Xanh Cyan):** Tay neo điều khiển menu (`side === 'Left'`, tin cậy `>= 0.55`). Chỉ mở menu khi **ngửa lòng bàn tay hướng camera** (`score >= 0.42`, `openness >= 0.52`, tốc độ `< 320 px/s` giữ `280ms`). Mu bàn tay trái hoặc mu bàn tay phải hoàn toàn không kích hoạt nhầm.
  - **Tay Phải thật (Vàng Gold + Hồng tâm 3 cung):** Tay thao tác con trỏ chọn mục, bấm nút, xoay và gắp chi tiết 3D; **không bao giờ tự mở menu** kể cả khi ngửa lòng tay hay úp mu tay.
- **Đồ họa bàn tay AR nhẹ cho Pi 5 (tắt `shadowBlur`, vẽ 2 lớp phát sáng):**
  - Lưới đa giác lòng bàn tay mờ (`alpha 0.11`) + vòng tâm xoay giữa lòng bàn tay.
  - Khung cổ tay vát cạnh phong cách kính **Triton** (`Tech Wrist Cuff`).
  - Đốt ngón thuôn 2 lớp phát sáng + điểm khớp thoi + vòng halo đầu ngón.
  - **Visual Haptics (Phản hồi thị giác trước khi chạm):** Khi ngón cái và ngón trỏ đưa gần (`ratio < 0.65`), hiện tia năng lượng nối 2 đầu ngón; vòng hồng tâm 3 cung thu hẹp dần (`14.5px → 7.5px`) và chuyển sang **Xanh ngọc (`#5cffc8`)** ngay ngưỡng chụm (`< 0.34`).

### 3.2. Triton Paged Palm Radial Launcher ([`palm-menu.js`](public/palm-menu.js))
- **Không gian 2 bàn tay toàn khung FOV & Lọc rung khớp nối ([`hands.js`](public/hands.js), [`stereo-warp.js`](public/stereo-warp.js)):** Ánh xạ dải camera vật lý thoải mái `[0.10..0.90] × [0.12..0.88]` phủ kín vùng làm việc mắt trái và nhân bản đối xứng sang mắt phải; bộ lọc tốc độ thích ứng `_smoothDetections` (`alpha 0.32..0.88`, giữ định danh Left/Right bất kể thứ tự mảng) giúp giảm rung giật MediaPipe trên camera `640×480` còn `< 65%` biên độ nhiễu thô; `screenToEyeRayInput()` bẻ tia chọn/gắp chi tiết 3D (`interactions.js`, `part-grab.js`) khớp đúng hình chiếu thấu kính cong mắt trái/phải.
- **Chiếu song song 2 mắt Stereo & Ẩn hẳn Dock dọc cũ:** Tách ranh giới mũi (`leftRect < 853.5px`, `rightRect > 853.5px`), thu tỷ lệ Stereo gọn mắt (`scale = 0.82`, rộng `82–87 px`, cao `179 px` ~`36%` vùng nhìn mắt, tránh cảm giác bự/chạm mép `SAFE AREA 80%`); trong chế độ 2 mắt (`ar-stereo-mode`), thanh công cụ thẳng `.action-buttons` cùng các nhãn mono cắt ngang ranh mũi (`.model-status`, `.selection-pulse`) bị **ẩn** khỏi nền tĩnh để chống bấm nhầm và giữ sạch trường nhìn FOV (chỉ giữ dock dọc trên màn hình Desktop 1 mắt).
- **1 Vòng Đổi Trang (`Single-Ring Paged Swap`, luôn gọn trong `r=52..114`):** Khi bấm `⚙ CÔNG CỤ ▸`, **Tầng 2 thay thế trực tiếp vào đúng vị trí của Vòng 1** (`82px → 87px`) thay vì phình rộng ra vòng ngoài `r=188`, giúp không tràn `SAFE AREA 80%` và không quẹt nhầm vào mục Vòng 1.
- **Thao tác nhanh trên Menu Vòng Tay:**
  - **Mở Menu:** Đưa **lòng bàn tay trái** hướng về camera (`>= 280ms`) → Menu bung đồng tâm ở cả 2 mắt.
  - **Chọn mục:** Dùng ngón trỏ tay phải chỉ vào múi quạt → **Giữ 480ms (Dwell)** hoặc **Chụm ngón cái–trỏ (Pinch)**; mọi múi Tầng 1 & Tầng 2 đều nằm gọn trong trường nhìn camera FOV để tay phải bấm thoải mái mà không chạm vào tay trái.
  - **Lùi Tầng 2 → Tầng 1:** **Nắm tay trái 1 cái (`>= 180ms`, `<= 0.28`) rồi xòe ra (`>= 0.44`)** để lùi về Tầng 1 một lần duy nhất (chống nhảy lặp và **không bao giờ tự đóng menu nếu đã ở Tầng 1**), hoặc bấm múi **`← QUAY LẠI`**.
  - **Đóng hẳn menu:** Chỉ cần **xoay / úp bàn tay trái (`>= 280ms`, `openness >= 0.28`)** ở bất kỳ tầng nào (kể cả khi đang ghim).
  - **Ghim & Kéo vị trí Menu (`Pin & Drag Hub`):** Chụm nhẹ tâm đồng hồ để ghim cố định (`📌 GHIM`), hoặc **chụm và kéo thẳng tâm đồng hồ `1:1` ngay cả khi chưa ghim (`> 12px`)** để đặt lại cụm menu hai mắt sang vị trí mong muốn.
  - **1 tay dự phòng:** Xoay nghiêng cổ tay (`|roll| > 0.24`) khi chỉ có 1 tay trên khung hình.
- **Phím tắt nhanh:** `M` bật/tắt nhanh bản xem trước Menu Vòng Tay, `Escape` đóng menu/hộp thoại hoặc khôi phục góc nhìn.

| Tầng Menu (`r=52..114`) | Chế độ mặc định | Chế độ soi chi tiết (`CHI TIẾT`) |
| :--- | :--- | :--- |
| **Tâm (`r=44`)** | Đồng hồ `HH:MM` · `AR MENU` / `📌 GHIM` / `TẦNG 2` | Đồng hồ `HH:MM` · `CHI TIẾT` / `📌 GHIM` / `TẦNG 2` |
| **Tầng 1 (5 múi chính)** | `EXPLODE` / `ASSEMBLE` · `X-RAY` · `THƯ VIỆN` · `RESET` · `⚙ CÔNG CỤ ▸` | `ZOOM +` · `ZOOM −` · `VỪA KHUNG` · `ĐÓNG` · `⚙ CÔNG CỤ ▸` |
| **Tầng 2 (thay vào cùng vòng, 6 múi)** | `AI SCAN` · `QUANG HỌC` · `LƯỚI` · `GIỌNG NÓI` · `HƯỚNG DẪN` · `← QUAY LẠI` | `AI SCAN` · `QUANG HỌC` · `LƯỚI` · `GIỌNG NÓI` · `HƯỚNG DẪN` · `← QUAY LẠI` |

### 3.3. Bảng Cử Chỉ Điều Khiển Không Gian 3D
*(Đã tinh chỉnh bộ đệm thời gian trong [`hand-controls.js`](public/hand-controls.js) và [`air-gestures.js`](public/air-gestures.js) cho tốc độ 4–7 FPS trên Raspberry Pi 5: reset trễ `650ms`, tap `< 750ms`, giữ kéo `>= 700ms`.)*

| Thao tác mong muốn | Cử chỉ thực hiện | Kết quả trên mô hình 3D |
| :--- | :--- | :--- |
| **Xoay mô hình 1 tay** | Xòe rộng 1 tay (`openness > 0.72`, úp mu tay) và vẫy ngang/dọc | Xoay mượt toàn bộ cụm máy quanh tâm + thả trôi quán tính |
| **Phanh dừng quay** | Nắm chặt bàn tay (`openness < 0.13`) | Dừng ngay chuyển động xoay và quán tính |
| **Phóng to / Thu nhỏ & Nghiêng xoay 2 tay** | Giơ 2 tay mở (úp mu tay, `DUAL`): **tách 2 tay xa nhau** để Zoom In, **khép lại gần** để Zoom Out, rê chung để xoay | Thu phóng camera & xoay góc quan sát liên tục |
| **Click xem thông số chi tiết 1 chi tiết (`Inspect`)** | Trỏ ngón trỏ vào chi tiết CAD → **Chụm nhanh rồi thả (`< 750ms`)** | Phóng to cô lập chi tiết đó & mở bảng chẩn đoán stereo `#cad-spec-panel` |
| **Cầm kéo chi tiết ra vị trí khác (`Grab & Move`)** | Trỏ vào 1 linh kiện → **Chụm giữ (`>= 700ms` hoặc kéo `>= 22px`)** rồi rê tay sang chỗ khác | Kéo rời riêng chi tiết đó trong không gian; bấm `RESET` để trả về đúng khớp CAD |
| **Tách khối / Xuyên thấu / Quét AI** | Chọn `EXPLODE`, `X-RAY`, `AI SCAN` trên Menu Vòng Tay | Bung tách đồng tâm các part, bật khung wireframe xuyên thấu, hoặc chạy shader quét hologram |

### 3.4. Hệ Sinh Thái AR Stereo, Công Cụ & Kết Quả Kiểm Thử Thực Tế Trên Raspberry Pi 5
- **Đa thiết bị CAD (`public/library/`):** Tải sẵn **Cánh tay robot 4 bậc tự do (5 linh kiện)** và **Cánh tay robot cộng đồng (171 linh kiện)**; hỗ trợ nạp thêm qua upload `.zip` (`STEP`/`STL`) ngay trong **Thư viện thiết bị Stereo (`#device-library`)**.
- **Hiệu chỉnh quang học kính AR ([`stereo-warp.js`](public/stereo-warp.js)):** Khử méo thùng (`K1`), nghiêng gương 45° (`Keystone`), tâm hai mắt (`IPD`), zoom vùng vẽ, cắt mép trên (`?top=48`), lưới căn kính 2560×1440 (`LƯỚI`) và bảng chỉnh trực tiếp (`QUANG HỌC`).
- **Tài liệu & Trợ giúp trực quan:** Hộp thoại **Thư viện**, **Hướng dẫn cử chỉ 5 bước (`#guide-modal`)** và điều khiển **Giọng nói (`voice-controls.js`)** đều hiển thị tách hai mắt chuẩn stereo. Dock dọc `.action-buttons` chỉ dùng ở chế độ Desktop 1 mắt và tự ẩn hoàn toàn khi bật Stereo 2 mắt.
- **Kéo thả & Thu gọn bảng HUD trên cả Desktop PC và Stereo 2 mắt:** Nút `⋮⋮ KÉO` và kéo trực tiếp thanh tiêu đề (`.cad-header`, `.optics-header`, `.telemetry-rail__head`) hoạt động với cả **chuột** lẫn **chụm ngón tay**, tự lưu riêng vị trí Desktop (`dtx-ar-desktop-panel-offsets-v1`) & Stereo (`dtx-ar-stereo-panel-offsets-v1`), và **nhấn đúp `⋮⋮ KÉO`** để trả về vị trí mặc định.

**Kết quả chạy kiểm thử trực tiếp trên Raspberry Pi 5 AR Kiosk (`?cam=1&stereo=1&glasses=1&top=48&grid=1`, `1707×960`, OV5647 `640×480`, `171` linh kiện):**

| Hạng mục kiểm thử thực tế trên Pi 5 | Kết quả | Thông số đo trực tiếp |
| :--- | :---: | :--- |
| Khóa cứng Tay Trái / Tay Phải & Làm mượt chống rung (`app.js?v=29`, `style.css?v=32`, `palm-menu.js?v=7`, `hands.js?v=7`) | ✅ Đạt | `smoothOk: true` (`smoothSpan=0.0121 < 0.0156`), `dockHidden: true`, `statusHiddenInQuiet: true`, `blockedRightBack: true` |
| Holographic Hand HUD + Vòng 1 gọn mắt & 100% tầm với 2 tay trong FOV | ✅ Đạt | `l1Width: 82px` (`scale=0.82`, `36%` chiều cao mắt), toàn bộ 5 múi Tầng 1 nằm gọn trong OV5647 FOV (`x ∈ [0.471..0.504]`, `y ∈ [0.402..0.597]`) |
| Tầng 2 đổi trang tại chỗ + Nắm tay lùi 1 nhịp & Giữ mở ở Tầng 1 | ✅ Đạt | `subOpen: true`, `l2Width: 87px`, `hasDockToggle: false`; nắm tay trái lùi về Tầng 1 (`steppedBackToL1: true`), giữ nắm ở Tầng 1 không tắt nhầm (`stayedOpenOnRootFist: true`) |
| Ghim & Kéo Hub `1:1` + Xoay bàn tay đóng menu + Chọn 3D Stereo | ✅ Đạt | Kéo cụm menu `+70px` (+80px ở bài kiểm thử PC Stereo), `closedByFlip: true`; tia `stereoWarp.screenToEyeRayInput` chọn đúng `part-013` tại `432px` (mắt trái) & `Base2` tại `441px/1158px` |
| Vẫy 1 tay xoay mô hình (`SWIPE`) & Zoom 2 tay (`DUAL`) trong FOV | ✅ Đạt | `rotDelta: 2.268 rad`; khoảng cách camera Zoom In: `0.624 → 0.329` |
| Chụm click chọn chi tiết + Sửa phân lớp `#cad-spec-panel`, `#detail-tools`, `#ar-optics-panel` | ✅ Đạt | `#detail-tools` (`560.8..596.4`), `.cad-panel` (`600.8..858`, `196.8×257.2 px`), `#ar-optics-panel` tách hẳn ranh mũi (`251..432` & `968..1149`), không tràn `SAFE AREA 80%` |
| Kéo thả bảng `.cad-panel` & `#detail-tools` (Playwright `page.mouse` + Reset) | ✅ Đạt | Kéo đồng bộ 2 mắt (`cadMouseDxL/R: -55`, `#detail-tools`: `-45`), `dblclick` trả về `0px` |
| `EXPLODE` & Lớp bàn tay trên Modal | ✅ Đạt | `explodedActive: true`, `handZ: 170` nổi trên `library` (`120`) và `guide` (`150`), **0 lỗi JS (`pageErrors: []`, `consoleErrors: []`)** |

### 3.5. Bảng Thống Kê Tiến Trình Hoàn Thành (27–28/11/2026)

| Bước | Hạng mục tiến trình | Nội dung đã hoàn thiện | Tệp chính | Kiểm chứng thực tế | Trạng thái |
| :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | Khóa phân vai 2 bàn tay (`Left/Right Lock`) | Khóa cứng Tay Trái (Cyan) làm anchor mở/đóng menu và Tay Phải (Gold) làm con trỏ thao tác, khắc phục lỗi giơ 2 tay úp mu vẫn bật menu | [`palm-menu.js`](public/palm-menu.js), [`hands.js`](public/hands.js) | Unit checks + Playwright E2E + Pi 5 Live (`blockedRightBack: true`) | ✅ Hoàn tất |
| 2 | Giao diện tay Holographic AR & Triton UX | Bỏ `shadowBlur`, thêm lưới lòng bàn tay, Tech Wrist Cuff, Visual Haptics hồng tâm 3 cung thu hẹp, Pin & Drag Menu Hub | [`hands.js`](public/hands.js), [`palm-menu.js`](public/palm-menu.js), [`style.css`](public/style.css) | `tests/palm-menu.mjs` + Playwright `connectOverCDP` trên Pi 5 (`hubDx: 70`) | ✅ Hoàn tất |
| 3 | Tối ưu nhịp cử chỉ cho Pi 5 (`4–7 FPS`) | Nâng timeout mất khung hình lên `650ms`, tap `< 750ms`, giữ kéo `>= 700ms`, air-gesture stall `0.55s`, thêm `setPaused()`/`setHandTrackingPaused()` | [`hand-controls.js`](public/hand-controls.js), [`air-gestures.js`](public/air-gestures.js), [`app.js`](public/app.js) | Chạy mượt 171 chi tiết kèm camera CSI `640×480` trên Pi 5 | ✅ Hoàn tất |
| 4 | Sửa thứ tự lớp bàn tay trên Modal | Nâng `z-index` của `#hand-skeleton-canvas` (`170`), `.palm-radial-layer` (`180`), `.spatial-cursor` (`190`) lên trên `.device-library` (`120`) và `.guide-modal` (`150`) | [`style.css`](public/style.css), [`index.html`](public/index.html) | Kiểm chứng trên Pi 5 (`handZ: 170 > libZ: 120, guideZ: 150`) | ✅ Hoàn tất |
| 5 | Thu gọn & tách lớp bảng `.cad-panel` Stereo | Thu nhỏ `.cad-panel` (`min(19vw, 240px)`, `scale(.82)` → `196.8 × 257.2 px`), tách `#detail-tools` lên `10vh + 4px`, đẩy `.cad-panel` xuống `10vh + 44px`, thanh cuộn cyan mảnh | [`style.css`](public/style.css), [`index.html`](public/index.html) | Playwright `1707×960` + Pi 5 CDP (không đè, lọt gọn Safe Area `80%`) | ✅ Hoàn tất |
| 6 | Kéo thả bảng thông tin cho cả PC Desktop & Stereo | Hiển thị nút `⋮⋮ KÉO`, kéo bằng thanh tiêu đề/nút bằng cả chuột & chụm tay trên Desktop + Stereo, nhấn đúp reset, lưu riêng `localStorage` cho 2 chế độ | [`app.js`](public/app.js), [`style.css`](public/style.css), [`index.html`](public/index.html) | Playwright PC + Stereo (`-55/-45`) + Pi 5 Live | ✅ Hoàn tất |
| 7 | Kiểm thử Playwright trực tiếp trên Pi 5 | Chạy Playwright (`connectOverCDP`) điều khiển trực tiếp Chromium kiosk trên màn hình Pi 5 (`171` linh kiện) | [`tests/palm-menu.mjs`](tests/palm-menu.mjs), [`README.md`](README.md) | `tests/palm-menu.mjs` + Playwright Live on Pi 5 (`errors: []`) | ✅ Hoàn tất |
| 8 | Menu 1 vòng đổi trang & Ẩn hẳn Dock dọc ở Stereo | Tầng 2 hiển thị thay trực tiếp vào Vòng 1 (`r=52..114`), thu `scale=0.82`, nắm tay trái lùi Tầng 2 → Tầng 1 không tắt nhầm ở Tầng 1, xoay úp tay đóng menu, ẩn vĩnh viễn dock dọc khi bật 2 mắt | [`palm-menu.js`](public/palm-menu.js), [`app.js`](public/app.js), [`style.css`](public/style.css), [`index.html`](public/index.html) | `tests/palm-menu.mjs` + Pi 5 CDP (`l1:82px / l2:87px`, `closedByFlip: true`) | ✅ Hoàn tất |
| 9 | Phủ trọn khung FOV 2 tay & Làm mượt MediaPipe | Ánh xạ camera `[0.10..0.90]×[0.12..0.88]` vào toàn bộ mắt trái + nhân bản chuẩn khung mắt phải, thêm `_smoothDetections` dập rung giật, sửa `projectHandLandmark` & kéo Hub `1:1` ngay từ lần chụm đầu | [`hands.js`](public/hands.js), [`hand-controls.js`](public/hand-controls.js), [`palm-menu.js`](public/palm-menu.js), [`app.js`](public/app.js) | PC Glasses/Webcam Stereo + Pi 5 CDP (`fovOut ∈ [0.40..0.60]`, `smoothOk: true`, `hubDrag: +80px`) | ✅ Hoàn tất |
| 10 | Bẻ tia chọn/gắp 3D Stereo & Vệ sinh phân lớp HUD | Thêm `screenToEyeRayInput()` cho `createPartPicker`/`createPartGrab`, sửa chồng chéo `#ar-optics-panel` (`!inspecting` & `.inspecting`), ẩn `.model-status`/`.selection-pulse` cắt ranh mũi | [`stereo-warp.js`](public/stereo-warp.js), [`interactions.js`](public/interactions.js), [`part-grab.js`](public/part-grab.js), [`style.css`](public/style.css) | Soi ảnh chụp trực tiếp trên PC & Pi 5 (`frontPartHit: part-013`, 0 lỗi đè/cắt ranh) | ✅ Hoàn tất |

### 3.6. Cập Nhật & Hoàn Thiện Hệ Thống AR (`01–05/12/2026`)

Chi tiết đầy đủ xem tại [Nhật ký ngày 05/12/2026](docs/DEVLOG_2026_12_05.vi.md). Tóm tắt các nâng cấp đã hoàn tất và kiểm chứng trực tiếp trên Raspberry Pi 5:

| Khởi động sạch đồng bộ 2 mắt (Header khớp, tâm tròn chuẩn) | Con trỏ Stereo 2 mắt + Vòng tròn loading Dwell | Menu vòng tay có nhãn rõ & làm dịu nền | Thư viện Stereo cuộn bằng nút tay |
| :---: | :---: | :---: | :---: |
| ![Stereo Boot Fixed](docs/images/ar_stereo_boot_fixed.png) | ![Twin Stereo Cursor Dwell](docs/images/ar_twin_cursor_dwell.png) | ![Palm Menu Labels](docs/images/ar_palm_menu_labels.png) | ![Library Scroll](docs/images/ar_library_scroll.png) |

| Hạng mục (`01–05/12/2026`) | Nội dung đã hoàn thiện | Tệp chính | Kiểm chứng thực tế |
| :--- | :--- | :--- | :--- |
| **Neo AR MPU-6050 (6-DoF ~101 Hz)** | Bật I2C (`/dev/i2c-1`, `0x68`), bộ lọc Mahony + ZUPT gyro bias, `/api/imu/*`; đưa toàn bộ HUD & 3D vào không gian `ar-spatial-anchored`, tự ẩn mượt khi quay đầu (`ar-spatial-away`) | [`imu_mpu6050.py`](deploy/pi5_ar_bundle/files/imu_mpu6050.py), [`ar-anchor.js`](public/ar-anchor.js), [`marker-heading.js`](public/marker-heading.js) | `tests/ar-anchor.mjs` PASS + Pi 5 live `101.1 Hz`, `reset_origin` |
| **Đặt gốc cổ tay phải & Ổn định Trái/Phải** | Vòng tròn loading 2 mắt (`hand-recenter.js`) đo góc 4:3 ổn định không méo stereo; thêm `handedness-stabilizer.js` khóa track liên tục + cặp 2 tay chống đảo Left/Right khi quay đầu | [`hand-recenter.js`](public/hand-recenter.js), [`handedness-stabilizer.js`](public/handedness-stabilizer.js) | `tests/handedness.mjs` `4/4 PASS`, `tests/recenter.mjs` PASS |
| **Worker MediaPipe & Tối ưu Pi 5** | Chuyển MediaPipe sang Web Worker (`hand-worker.js`, bơm frame ngay sau kết quả, lọc rung `dist < 0.032`) và hạ stereo supersample xuống `1.0x` trên GPU nhúng (`dpr <= 1.05`) | [`hand-worker.js`](public/hand-worker.js), [`hands.js`](public/hands.js), [`stereo-warp.js`](public/stereo-warp.js) | Pi 5 live chạy tách luồng không khóa UI/3D |
| **Hoàn thiện giao diện Stereo & Con trỏ loading 2 mắt (`05/12`)** | Đồng bộ `SYNCING COMMAND` 2 mắt (`delta=0`), sửa cắt chữ header mắt trái (`402/402 px`), hết cắt bảng `#cad-spec-panel` (`298/298`) & méo elip lưới căn (`uAspect`); bật **Twin Stereo Spatial Cursor** kèm vòng loading (`750 ms` nút UI, `850 ms` linh kiện 3D); thêm chặn raycast + nút `− / +` bảng Quang học; đồng bộ modal & nút cuộn Thư viện | [`index.html`](public/index.html), [`style.css`](public/style.css), [`app.js`](public/app.js), [`hand-ui.js`](public/hand-ui.js), [`palm-menu.js`](public/palm-menu.js) | `tests/palm-menu.mjs` PASS + Pi 5 Live `errors: []`, đủ 5 ảnh xác nhận |
| **Hiệu ứng Sci-Fi AR nhẹ GPU** | Bung múi quạt theo thứ tự (`palmSectorPopIn`), `palmClickFlash`, `hubPinnedPulse`, `hudPanelReveal`, `severityGlowWarn/Crit`, `recenterHighPulse/FiredBurst`, `hand-hover/clicked` | [`style.css`](public/style.css), [`palm-menu.js`](public/palm-menu.js), [`hand-recenter.js`](public/hand-recenter.js) | Hiển thị mượt trên Chromium Kiosk Pi 5 (`60/34 FPS` tùy cảnh) |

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
│   ├── palm-menu.js               # Menu vòng tay đồng tâm + nhãn chữ & hiệu ứng pop-in
│   ├── hands.js, hand-worker.js   # MediaPipe Web Worker + handedness-stabilizer.js + gestures.js
│   ├── hand-recenter.js           # Xoay cổ tay phải giữ vòng loading để reset gốc MPU & góc nhìn
│   ├── ar-anchor.js, marker-heading.js  # Neo không gian 6-DoF MPU-6050 & ArUco thử nghiệm
│   ├── hand-controls.js, hand-ui.js, air-gestures.js, part-grab.js, object-rotation.js
│   ├── stereo-warp.js             # Shader hiệu chỉnh quang học 2 mắt (K1, Keystone, IPD, Top%, uAspect)
│   ├── library/                   # Kho CAD sẵn có (robot-arm-4dof & community-robot-arm)
│   └── models/, vendor/           # hand_landmarker.task & Three.js / GSAP / Aruco offline
├── docs/                          # Nhật ký phát triển & ảnh kiểm thử thực tế trên Pi 5 (DEVLOG_2026_12_05.vi.md)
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
