# TỔNG HỢP TOÀN DIỆN DỰ ÁN DATK_2027

> **Tên đề tài:** Nghiên cứu và xây dựng hệ thống Digital Twin tích hợp trí tuệ nhân tạo cho kiểm tra thiết bị công nghiệp  
> **Tên tiếng Anh:** Research and Development of an AI-Integrated Digital Twin System for Industrial Equipment Inspection  
> **Sinh viên thực hiện:** Huỳnh Ngọc Khanh (`22IT138`)  
> **Không gian lưu trữ:** `E:\DATK_2027`

---

## 1. Tổng quan dự án

Dự án **DATK_2027** xây dựng một hệ thống **Digital Twin** (Bản sao số) kết hợp **giao diện AR trên trình duyệt**, **nhận diện cử chỉ bàn tay**, **Edge AI phát hiện bất thường** và **nghiên cứu phần cứng kính AR (Triton/HRBOX2)** nhằm hỗ trợ kỹ thuật viên kiểm tra, chẩn đoán thiết bị công nghiệp tại hiện trường.

Đối tượng thử nghiệm trung tâm hiện tại là **cánh tay robot 4 bậc tự do (4-DOF)**, nhưng kiến trúc phần mềm được thiết kế mở theo dạng thư viện thiết bị CAD (nhập từ `STEP`/`STP`/`STL`) để có thể mở rộng sang các máy công nghiệp khác.

---

## 2. Trạng thái triển khai thực tế

| Phân hệ / Hạng mục | Trạng thái hiện tại | Chi tiết |
| :--- | :--- | :--- |
| **Web Digital Twin 3D** | Hoàn thành | Tải STL từng linh kiện bằng Three.js, hỗ trợ nhiều thiết bị qua thư viện CAD. |
| **Thư viện CAD & Import ZIP/STEP** | Hoàn thành | Tìm kiếm, chuyển đổi thiết bị, upload `.zip` (tối đa 250 MB) hoặc import `STEP` qua OpenCascade (`OCP`). |
| **Giao diện AR & HUD không gian** | Hoàn thành (mức webcam) | Đặt video webcam làm nền, phủ WebGL trong suốt, hotspot, leader line, inspection card, AI Scan, X-Ray, Exploded View. |
| **Điều khiển cử chỉ bàn tay** | Hoàn thành (mức webcam) | MediaPipe Hand Landmarker nhận 21 điểm/tay, hỗ trợ trỏ, pinch chọn part, bấm nút HUD, kéo part, xoay/zoom 1–2 tay. |
| **Telemetry trên Web UI** | Mô phỏng trong `app.js` | Nhiệt độ, rung, FPS, latency, đồ thị dao động ký trong giao diện hiện đang là dữ liệu demo (`SIMULATION`). |
| **Edge AI & IoT Simulator** | Đã có module độc lập | `IsolationForest` (`devices/edge_ai_detector.py`) và WebSocket 10 Hz (`devices/iot_gateway_simulator.py`), chưa nối trực tiếp vào Web UI. |
| **Mô hình Robot & Simulink** | Hoàn thành (học thuật/CAD) | Có đầy đủ file SolidWorks, STEP, STL, MATLAB GUI (`ui_control.m`) và Simulink (`ROBOT_KITHUAT_MO_HINH.slx`). |
| **Kính AR phần cứng (Triton)** | Đang nghiên cứu & chuẩn bị | Đã phân tích 15 file STL Triton, xác nhận cấu hình LCD 6" 2K 60 Hz, lập kế hoạch adapter cho reflector HRBOX2 và BOM. |
| **Cảm biến thật & AR SLAM/Marker** | Chưa triển khai | Chưa gắn cảm biến vật lý, chưa có AprilTag/ArUco hay SLAM bám vị trí máy thật. |

---

## 3. Cấu trúc toàn bộ thư mục `E:\DATK_2027`

```text
E:\DATK_2027\
├── public/                                  # Ứng dụng Web Digital Twin & AR/HUD
│   ├── index.html                           # Khung giao diện AR/HUD
│   ├── style.css                            # Giao diện FUI/HUD, responsive, animation
│   ├── app.js                               # Điều phối chính (Three.js, CAD, HUD, camera, thư viện)
│   ├── interactions.js                      # Raycast chọn part và Exploded View
│   ├── view-controls.js                     # Focus, pan, orbit, zoom camera
│   ├── part-grab.js                         # Cầm và di chuyển part trong không gian 3D
│   ├── object-rotation.js                   # Xoay model hoặc part đang chọn quanh tâm
│   ├── scan-effect.js                       # Shader quét hologram từ dưới lên (AI Scan)
│   ├── xray-effect.js                       # Chế độ X-Ray trong suốt + viền phát sáng
│   ├── hands.js                             # Kết nối webcam & MediaPipe Hand Landmarker
│   ├── gestures.js                          # Tính toán hình học landmark & phân loại cử chỉ
│   ├── hand-controls.js                     # Máy trạng thái cử chỉ & chống bấm hụt
│   ├── hand-ui.js                           # Hit-test con trỏ tay lên nút DOM/HUD
│   ├── air-gestures.js                      # Xoay/zoom không gian bằng 1 hoặc 2 tay
│   ├── library/                             # Thư viện thiết bị CAD (index.json, manifest, STL)
│   ├── models/hand_landmarker.task          # Model MediaPipe nhận diện bàn tay cục bộ
│   └── vendor/                              # Three.js, OrbitControls, STLLoader, GSAP
├── devices/                                 # Module IoT & Edge AI độc lập
│   ├── edge_ai_detector.py                  # Phát hiện bất thường bằng IsolationForest + ngưỡng
│   └── iot_gateway_simulator.py             # Giả lập gateway phát telemetry 10 Hz qua WebSocket
├── scripts/                                 # Công cụ import CAD & đồng bộ thư viện JS
│   ├── import_step_to_library.py            # Chuyển STEP assembly -> thư viện STL + manifest
│   ├── import_zip_to_library.py             # Giải nén ZIP (STEP/STL) an toàn -> thư viện
│   └── sync-vendor.mjs                      # Đồng bộ Three.js & GSAP từ node_modules vào public/vendor
├── arm_robot/                               # Dữ liệu CAD SolidWorks, Simulink & MATLAB UI
│   ├── ROBOT_KITHUAT_MO_HINH.SLDASM         # Assembly SolidWorks + Base..Base4 (.SLDPRT/.STEP)
│   ├── ROBOT_KITHUAT_MO_HINH.slx            # Mô hình Simulink động học robot
│   ├── ui_control.m / ui_control.fig        # Giao diện MATLAB tính Forward Kinematics
│   └── Báo cáo môn học kỹ thuật robot.docx  # Tài liệu báo cáo môn học liên quan
├── Robot Arm - Community Version CAD (...)/ # Bộ CAD cánh tay robot cộng đồng in 3D (BOM, STEP, STL, NEMA 17)
├── TritonProject/                           # Bản clone mã nguồn phần cứng mở kính AR Triton (15 STL)
├── Triton_Research/                         # Báo cáo phân tích CAD Triton, HRBOX2, adapter & BOM
├── TaiLieu/                                 # Đề cương chi tiết ĐATN (Huỳnh Ngọc Khanh - 22IT138)
├── tests/                                   # Bộ kiểm thử tự động End-to-End bằng Playwright
├── server.py                                # HTTP server cục bộ + API /api/parts & /api/library/import-zip
├── convert_and_serve.py / read_step_assembly.py # Script chuyển đổi STEP/XML cũ
├── package.json                             # Cấu hình Node.js (Three.js, GSAP, Playwright)
├── PROJECT_DOCUMENTATION.vi.md              # Tài liệu kiến trúc & hướng dẫn hệ thống (tiếng Việt)
└── FUNCTIONS.md / FUNCTIONS.vi.md           # Danh mục chi tiết các hàm & API nội bộ
```

---

## 4. Chi tiết từng phân hệ

### 4.1. Phân hệ Web Digital Twin & Giao diện AR (`public/`, `server.py`)

* **Công nghệ cốt lõi:**
  * **Frontend:** HTML5, CSS3, JavaScript ES Modules.
  * **Đồ họa 3D & Hoạt ảnh:** Three.js `0.128.0` (render nền alpha trong suốt đè lên video webcam), GSAP `3.12.5` (hoạt ảnh Exploded View, chuyển góc camera, phản hồi khóa mục tiêu).
  * **Nhận diện bàn tay:** MediaPipe Tasks Vision `0.10.14` chạy model cục bộ `public/models/hand_landmarker.task` (21 landmark mỗi tay, tối đa 2 tay).
  * **Backend cục bộ (`server.py`):** Python `http.server` mở rộng chạy tại `http://localhost:8000/`.
    * `GET /`: Phục vụ web app trong `public/`.
    * `GET /api/parts`: Trả về metadata assembly từ `assembly.json` (tương thích ngược).
    * `POST /api/library/import-zip`: Nhận file `.zip` chứa STEP/STP/STL (tối đa 250 MB upload, 500 MB giải nén, chặn symlink/path traversal), gọi `scripts/import_zip_to_library.py` để tạo manifest và đăng ký vào `public/library/index.json`.

* **Chức năng tương tác trên giao diện:**
  * **Chọn & kiểm tra linh kiện:** Hỗ trợ chuột, chạm, bấm hotspot, bấm pill danh sách dưới đáy, hoặc chụm ngón cái–trỏ (pinch). Khi chọn part, thẻ **Inspection Card** hiển thị tên tiếng Việt, mã khớp, vật liệu, kích thước, khối lượng, vai trò và thông số chẩn đoán (nhiệt độ, rung, đồ thị dao động ký, trạng thái `NOMINAL` / `WATCH` / `CRITICAL`).
  * **Chế độ quan sát:**
    * *Exploded View:* Tách các part ra xa tâm assembly theo vector hình học.
    * *X-Ray:* Chuyển vật liệu sang bán trong suốt kèm viền hologram cyan để soi cấu trúc bên trong.
    * *AI Scan:* Shader quét hologram theo trục Y từ dưới lên kèm reticle khóa mục tiêu.
  * **Cơ chế chống bấm hụt cho cử chỉ tay (`hand-controls.js`):** Lọc nhiễu bằng `GestureDebouncer` (3 frame liên tiếp), làm mượt low-pass, khóa mục tiêu ở frame đầu khi bắt đầu pinch (`pendingAim`), phân biệt pinch tap với giữ kéo part (`part-grab.js`), và hỗ trợ xoay/zoom không gian (`air-gestures.js`).

* **Thư viện thiết bị CAD hiện có (`public/library/`):**
  * `robot-arm-4dof`: Cánh tay robot 4 bậc tự do (chân đế `BASE`, khớp `J0 - WAIST`, `J1 - SHOULDER`, `J2 - ELBOW`, `J3 - WRIST`).
  * `community-robot-arm`: Phiên bản đầy đủ gồm 171 file STL chi tiết (`part-001.stl` → `part-171.stl`).
  * `device-template`: Mẫu `manifest.template.json` để chuẩn hóa khi thêm thiết bị mới.

---

### 4.2. Phân hệ Edge AI & IoT Telemetry (`devices/`)

* **`devices/edge_ai_detector.py` (`RobotAnomalyDetector`):**
  * Sử dụng thuật toán **Isolation Forest** (`scikit-learn`, `contamination=0.03`, huấn luyện trên 1.500 mẫu baseline tổng hợp) kết hợp luật ngưỡng rõ ràng trên 3 đặc trưng: `[nhiệt độ (°C), rung RMS (m/s²), dòng điện (A)]`.
  * **Ngưỡng cảnh báo:**
    * Bất thường (`WARNING`): Nhiệt độ `> 75°C`, hoặc rung `> 5.5 m/s²`, hoặc dòng điện `> 4.2 A` (hoặc Isolation Forest đánh dấu `-1`).
    * Nghiêm trọng (`CRITICAL`): Nhiệt độ `> 85°C`, hoặc rung `> 7.0 m/s²`, hoặc dòng điện `> 5.0 A`.
* **`devices/iot_gateway_simulator.py` (`IoTGatewaySimulator`):**
  * Phát khung dữ liệu JSON qua WebSocket (`ws://localhost:8001`) ở tần số **10 Hz**, mô phỏng quỹ đạo động học 4 khớp (`J0`–`J3`) và giá trị cảm biến.
  * Hỗ trợ 4 chế độ giả lập sự cố: `normal` (ổn định), `overheat` (quá nhiệt ~86.5°C), `vibration` (rung cao ~7.4 m/s² mô phỏng mòn bạc đạn/lệch tâm), `jam` (kẹt khớp, dòng tăng ~5.2A, góc khớp đứng yên).

---

### 4.3. Phân hệ Mô hình Robot & Động học (`arm_robot/`, `Robot Arm - Community Version CAD.../`)

* **`arm_robot/`:**
  * Chứa file lắp ráp SolidWorks `ROBOT_KITHUAT_MO_HINH.SLDASM`, các part `Base.SLDPRT`–`Base4.SLDPRT` và file `.STEP`.
  * Chứa mô hình Simulink `ROBOT_KITHUAT_MO_HINH.slx` và giao diện MATLAB `ui_control.m` / `ui_control.fig` tính toán động học thuận (**Forward Kinematics** `calculate_FK`) với thông số 4 khâu: `L1 = 495`, `L2 = 500`, `L3 = 455`, `L4 = 165`.
* **`Robot Arm - Community Version CAD (3D Printed Robotic Arm)/`:**
  * Lưu trữ bộ hồ sơ cơ khí gốc của cánh tay robot in 3D: file lắp ráp STEP/SLDASM, danh mục vật tư (`BOM.pdf`, `Screws and Nuts BOM.pdf`), file chi tiết động cơ bước `NEMA 17 (17HS4401)`, puly đai `GT2-20T`, bạc đạn (`51105`, `F624zz`, `F686zz`), công tắc hành trình `Limit_Switch`, và các cụm tay kẹp (`Gripper-ftobler_version`).

---

### 4.4. Phân hệ Nghiên cứu Kính AR Phần cứng (`TritonProject/`, `Triton_Research/`)

* **`TritonProject/`:** Bản sao dự án kính AR mã nguồn mở Triton gồm **15 file STL** (`Halo.stl`, `Lens attacher part 1/2.stl`, `Display Trey.stl`, `Display Bracket Left/Right.stl`, `LCD Driver Mount.stl`, `Head Press.stl`, `Top Cover.stl`, `Rosen Bridge .stl`, `Leap Motion Case.stl`, `Strap Holder`, `Peg`, `Nut`).
* **`Triton_Research/`:** Bộ tài liệu nghiên cứu khả thi và thiết kế cải tiến phần cứng:
  * `01_Triton_Repository_Analysis.md` & `02_Triton_CAD_Dimensions.csv`: Đo đạc kích thước lưới STL (ví dụ: `Halo` `184.511 × 114.471 × 21.029 mm`, `Display Trey` `82.500 × 149.172 × 6.000 mm`) và xác định cụm reflector có thể tháo rời để làm adapter.
  * `03_HRBOX2_Research.md` & `04_Reflector_Compatibility_Report.md`: Đánh giá kính donor **HRBOX2** (gương cong kép `144 × 77 mm`) làm nguồn quang học thay thế.
  * `05_Modification_Plan.md`: Kế hoạch thiết kế **Lens Attacher Adapter** giữ nguyên Halo và khay LCD gốc, bổ sung khả năng tinh chỉnh 5 bậc tự do (Pitch `±5°`, Yaw `±3°`, Vertical `±4 mm`, Fore/aft `±6 mm`, Lateral `±3 mm`) kèm quy trình kiểm thử quang học và hiệu chỉnh méo ảnh (distortion calibration).
  * `06_BOM_and_Sourcing.md`: Danh sách linh kiện dự kiến gồm **LCD 6 inch 2K (`1440×2560 @ 60 Hz`, cấu hình OS `2560×1440` landscape)**, bo HDMI-to-MIPI 60 Hz, reflector donor, dây đeo HTC Vive, khung in 3D PLA+, ốc 6 mm và tùy chọn Leap Motion / camera.

---

### 4.5. Kiểm thử tự động (`tests/`) & Tài liệu học thuật (`TaiLieu/`)

* **Kiểm thử Playwright (`tests/`):** Gồm 7 bộ test (`pipeline.mjs`, `inspection.mjs`, `hand-ui.mjs`, `grab.mjs`, `air-rotation.mjs`, `air-depth.mjs`, `library.mjs`) kiểm tra từ lúc nạp model, Exploded View, X-Ray, AI Scan, chọn linh kiện đến giả lập cử chỉ tay.
* **Tài liệu đề cương (`TaiLieu/`):** Chứa file `KTMT&ĐT_ De cuong chi tiet do an tot nghiep_HuynhNGocKhanh_22IT138.doc`.

---

## 5. Hướng dẫn chạy nhanh hệ thống

1. **Cài đặt thư viện JS & đồng bộ vendor:**
   ```powershell
   npm install
   npm run vendor
   ```
2. **Khởi chạy Web Digital Twin Server:**
   ```powershell
   python server.py
   ```
   Sau đó truy cập `http://localhost:8000/` trên Chrome hoặc Edge.
3. **Chạy giả lập IoT & Edge AI (độc lập):**
   ```powershell
   .\.venv\Scripts\python.exe devices\iot_gateway_simulator.py --uri ws://localhost:8001 --mode vibration --joint J2
   ```
4. **Chạy kiểm thử tự động:**
   ```powershell
   npm test
   ```

---

## 6. Hạn chế hiện tại & Định hướng phát triển tiếp theo

1. **Kết nối Telemetry thật:** Thay thế dữ liệu mô phỏng trong `public/app.js` bằng luồng dữ liệu thật từ `iot_gateway_simulator.py` / cảm biến vật lý (nhiệt độ, rung, dòng điện) qua WebSocket hoặc MQTT, ánh xạ `fault_joint` tới đúng `part_name` trên CAD.
2. **Định vị AR trên vật thể thật (Registration):** Bổ sung AprilTag/ArUco hoặc SLAM + hiệu chuẩn camera để mô hình 3D bám khít lên cánh tay robot thật thay vì chỉ đặt trên nền webcam.
3. **Hoàn thiện phần cứng kính AR:** Test màn LCD 6" 2K 60 Hz trên bàn, đo kích thước thực tế reflector donor (HRBOX2) bằng thước kẹp, in 3D thử nghiệm bộ Lens Attacher Adapter và tối ưu giao diện HUD ở độ phân giải `2560 × 1440` landscape.
