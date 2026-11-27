# HỆ THỐNG DIGITAL TWIN TÍCH HỢP AI CHO KIỂM TRA THIẾT BỊ CÔNG NGHIỆP

> **Tên đề tài:** Nghiên cứu và xây dựng hệ thống Digital Twin tích hợp trí tuệ nhân tạo cho kiểm tra thiết bị công nghiệp.  
> **Tên tiếng Anh:** Research and Development of an AI-Integrated Digital Twin System for Industrial Equipment Inspection.  
> **Nguyên mẫu hiện tại:** Cánh tay robot 4 bậc tự do, giao diện AR chạy trên trình duyệt, nhập liệu bằng chuột/cảm ứng/camera nhận diện bàn tay.  
> **Không gian mã nguồn:** `E:\DATK_2027`

---

## 1. Tóm tắt dự án

Đề tài xây dựng một nguyên mẫu **Digital Twin** cho thiết bị công nghiệp. Người dùng nhìn thấy mô hình CAD 3D của thiết bị, dữ liệu kỹ thuật theo từng cụm, trạng thái kiểm tra và gợi ý chẩn đoán trên cùng một giao diện AR. Hệ thống hướng tới việc hỗ trợ kỹ thuật viên kiểm tra nhanh thiết bị tại hiện trường: nhận diện cụm cần xem, mở thông tin kỹ thuật, quan sát cấu tạo, phát hiện thông số vượt ngưỡng và theo dõi tình trạng qua dữ liệu cảm biến.

Phiên bản hiện tại dùng cánh tay robot cộng đồng 4-DOF làm đối tượng thử nghiệm. Ứng dụng hiển thị camera webcam ở nền, đặt mô hình 3D và HUD lên trên, nhận bàn tay bằng MediaPipe, sau đó cho phép chọn hoặc thao tác linh kiện bằng cử chỉ chụm ngón cái–trỏ.

Hệ thống được thiết kế theo hướng có thể thay model CAD. Một thiết bị mới chỉ cần được nhập vào thư viện dưới dạng assembly STEP hoặc tập STL, sau đó ứng dụng tạo manifest, nạp mô hình, hiển thị metadata và các tương tác chung.

### Mục tiêu chính

1. Trực quan hóa thiết bị bằng Digital Twin 3D có thể thao tác.
2. Cung cấp giao diện AR gọn, ưu tiên ngữ cảnh thiết bị thay vì kiểu dashboard thông thường.
3. Tra cứu metadata CAD theo từng linh kiện: mã, vật liệu, kích thước, khối lượng, vai trò kỹ thuật.
4. Hỗ trợ tháo rời ảo, X-Ray và quét mô hình để quan sát cấu tạo.
5. Tạo luồng kiểm tra bằng camera và cử chỉ tay.
6. Chuẩn bị pipeline nhận telemetry IoT và đánh giá bất thường AI tại edge.
7. Làm nền tảng để đưa giao diện lên kính AR tự chế theo kiến trúc Triton/North Star.

---

## 2. Phạm vi nguyên mẫu và trạng thái triển khai

| Hạng mục | Trạng thái | Mô tả thực tế |
| --- | --- | --- |
| Trình xem CAD 3D | Hoàn thành | Tải STL từng part bằng Three.js; có thể thay model qua thư viện CAD. |
| Thư viện thiết bị | Hoàn thành | Tìm kiếm, lọc, chuyển thiết bị, nhập ZIP chứa STEP/STP/STL. |
| AR camera nền | Hoàn thành ở mức webcam | Video webcam được đặt làm nền của UI; chưa phải passthrough quang học hay SLAM. |
| HUD không gian | Hoàn thành | Hotspot, đường dẫn tới part, card chẩn đoán, telemetry, scan, target lock. |
| Chọn linh kiện | Hoàn thành | Chuột, cảm ứng, hotspot và cử chỉ tay đều có thể chọn part. |
| Exploded View | Hoàn thành | Tách từng linh kiện theo hướng từ tâm assembly, sau đó lắp lại. |
| X-Ray | Hoàn thành | Mô hình bán trong suốt và đường viền hologram. |
| Nhận bàn tay | Hoàn thành ở mức webcam | MediaPipe Hand Landmarker, hai bàn tay, con trỏ, pinch, kéo, xoay, zoom. |
| Telemetry giao diện | Mô phỏng trong UI | FPS, latency, nhiệt độ, rung và chẩn đoán đang được tạo demo trong `app.js`. |
| Edge AI | Có module độc lập | `IsolationForest` và IoT Gateway Simulator đã có, chưa nối trực tiếp vào HUD web. |
| Kết nối cảm biến thật | Chưa triển khai | Cần gateway MQTT/WebSocket, thiết bị cảm biến và mapping ID cảm biến ↔ part CAD. |
| Định vị AR theo không gian thật | Chưa triển khai | Chưa có marker, AprilTag, SLAM hay hiệu chuẩn camera–mô hình. |
| Kính AR phần cứng | Đang chuẩn bị | Đã xác nhận bộ màn 6 inch 2K 60 Hz có thể xoay bằng hệ điều hành; chưa lắp hoàn chỉnh. |

> **Lưu ý quan trọng:** Các nhãn `SIMULATION`, nhiệt độ, rung, latency MQTT và AI confidence trong web demo hiện không phải số liệu hiện trường. Khi làm báo cáo hoặc demo, cần gọi đây là **dữ liệu mô phỏng** cho tới khi có đường truyền telemetry thật.

---

## 3. Kiến trúc tổng thể

```mermaid
flowchart LR
    A[Thiết bị công nghiệp / Robot] --> B[Cảm biến nhiệt độ, rung, dòng điện]
    B --> C[Gateway Edge]
    C --> D[AI phát hiện bất thường]
    D --> E[Telemetry JSON qua MQTT hoặc WebSocket]
    E --> F[Web Digital Twin]

    G[CAD STEP / STL] --> H[Pipeline nhập thư viện CAD]
    H --> F

    I[Webcam / Camera kính] --> J[MediaPipe Hand Landmarker]
    J --> F

    F --> K[Three.js: mô hình 3D]
    F --> L[HUD AR: hotspot, thông số, cảnh báo]
    F --> M[Màn hình kính AR / màn hình PC]
```

### Các luồng dữ liệu

| Luồng | Đầu vào | Xử lý | Đầu ra |
| --- | --- | --- | --- |
| CAD | STEP, STP hoặc STL | Tách part, chuẩn hóa units, sinh manifest | Mesh 3D có metadata và màu |
| Camera | Webcam/kính | `getUserMedia`, MediaPipe nhận 21 landmark mỗi tay | Con trỏ tay và lệnh cử chỉ |
| Tương tác | Chuột, chạm, trỏ tay, pinch | Raycast Three.js và hit-test DOM | Chọn part, bấm nút, kéo, xoay, zoom |
| Telemetry demo | Hàm tạo dữ liệu trong giao diện | Tính trạng thái nominal/watch/critical | Card diagnostics và dao động ký |
| Telemetry edge | Sensor frame JSON | `RobotAnomalyDetector` | Cảnh báo Normal/Warning/Critical |

---

## 4. Công nghệ sử dụng

| Nhóm | Công nghệ | Vai trò |
| --- | --- | --- |
| Frontend | HTML, CSS, JavaScript ES Modules | Giao diện AR/HUD và điều khiển ứng dụng |
| Đồ họa 3D | Three.js 0.128.0 | Nạp STL, ánh sáng, camera, raycast, renderer alpha |
| Animation | GSAP 3.12.5 | Exploded View, camera move, scan và phản hồi chọn |
| Nhận diện bàn tay | MediaPipe Tasks Vision 0.10.14 | Landmark tay, pinch và vẽ skeleton |
| Backend cục bộ | Python `http.server` mở rộng | Phục vụ static files, API metadata, API nhập ZIP |
| CAD conversion | OpenCascade Python (`OCP`) | Đọc STEP assembly và xuất STL theo part |
| AI edge | scikit-learn Isolation Forest | Phát hiện bất thường nhiệt độ, rung và dòng điện |
| IoT demo | Python WebSockets | Phát khung telemetry 10 Hz |
| Kiểm thử | Playwright | Test tải model, tương tác chuột và cử chỉ giả lập |

---

## 5. Cấu trúc thư mục

```text
DATK_2027/
├── public/                         # Ứng dụng web được server phục vụ
│   ├── index.html                  # Khung giao diện AR/HUD
│   ├── style.css                   # FUI/HUD, layout responsive, animation
│   ├── app.js                      # Điều phối scene, CAD, HUD, camera, library
│   ├── hands.js                    # MediaPipe Hand Landmarker + webcam
│   ├── hand-controls.js            # Máy trạng thái cử chỉ
│   ├── hand-ui.js                  # Hit-test nút HUD bằng con trỏ tay
│   ├── gestures.js                 # Hình học landmark và nhận pinch
│   ├── air-gestures.js             # Xoay/zoom bằng một hoặc hai tay
│   ├── interactions.js             # Raycast part và exploded view
│   ├── part-grab.js                # Cầm và di chuyển part
│   ├── object-rotation.js          # Xoay model hoặc part đã chọn
│   ├── view-controls.js            # Focus, pan, orbit, zoom camera
│   ├── scan-effect.js              # Shader quét từ dưới lên
│   ├── xray-effect.js              # Vật liệu X-Ray
│   ├── library/                    # Index và manifest thiết bị CAD
│   ├── models/hand_landmarker.task # Model nhận diện bàn tay cục bộ
│   └── vendor/                     # Three.js, OrbitControls, STLLoader, GSAP
├── devices/
│   ├── edge_ai_detector.py         # Isolation Forest và luật ngưỡng
│   └── iot_gateway_simulator.py    # Simulator sensor telemetry 10 Hz
├── scripts/
│   ├── import_step_to_library.py   # STEP assembly → thư viện CAD
│   ├── import_zip_to_library.py    # ZIP STEP/STL → thư viện CAD
│   └── sync-vendor.mjs             # Đồng bộ dependency trình duyệt
├── tests/                          # Kiểm thử Playwright
├── Triton_Research/                # Nghiên cứu kính AR và BOM
├── server.py                       # HTTP server + API import CAD
├── package.json                    # Dependency Node và script test
├── FUNCTIONS.vi.md                 # Danh mục hàm chi tiết
└── PROJECT_DOCUMENTATION.vi.md     # Tài liệu này
```

---

## 6. Thiết bị mẫu: Community Robot Arm 4-DOF

Ứng dụng hiện dùng các part của một cánh tay robot 4 bậc tự do. Mỗi part trong `manifest.json` có STL, màu, transform, metadata và vai trò kỹ thuật.

| Mã | Tên hiển thị | Vai trò kiểm tra |
| --- | --- | --- |
| BASE | Chân đế cố định | Kiểm tra trạng thái gá sàn, tải trọng và điểm liên kết |
| J0 – WAIST | Khớp quay trục 1 | Theo dõi chuyển động quay ngang và truyền động trục đứng |
| J1 – SHOULDER | Tay đòn chính | Theo dõi tải nâng và nhiệt động cơ cụm vai |
| J2 – ELBOW | Tay đòn thứ cấp | Theo dõi rung cơ khí, bạc đạn và tầm với |
| J3 – WRIST | Cổ tay và đầu công tác | Theo dõi end-effector, đầu kẹp hoặc cảm biến |

Metadata CAD được hiển thị cho part đang chọn:

- tên tiếng Việt và joint code;
- mô tả chức năng kỹ thuật;
- khối lượng CAD;
- vật liệu;
- kích thước hộp bao X × Y × Z;
- vai trò trong hệ thống.

---

## 7. Giao diện AR và trải nghiệm kiểm tra

### 7.1 Nguyên tắc giao diện

Giao diện được xây dựng theo phong cách **FUI / sci-fi HUD** nhưng ưu tiên việc quan sát thiết bị:

- video camera là nền;
- canvas WebGL trong suốt nằm lên video;
- không dùng sidebar cố định che vùng model;
- hotspot chỉ là điểm nhỏ khi chưa được focus;
- tên part chỉ mở ra khi người dùng trỏ ổn định;
- thẻ thông số chỉ mở sau khi chọn part;
- line leader nối vị trí 3D của part với card thông tin;
- cyan dùng cho trạng thái bình thường, amber cho theo dõi, crimson cho mức nghiêm trọng.

### 7.2 Các trạng thái tương tác

```mermaid
stateDiagram-v2
    [*] --> Tổng_quan
    Tổng_quan --> Focus: Trỏ chuột/ngón trỏ vào part
    Focus --> Tổng_quan: Rời mục tiêu
    Focus --> Kiểm_tra: Click hoặc pinch rồi thả
    Kiểm_tra --> Tổng_quan: Đóng thông số / Escape
    Tổng_quan --> Quét: AI Scan
    Quét --> Tổng_quan: Quét hoàn tất
    Tổng_quan --> Exploded: Explode View
    Exploded --> Tổng_quan: Lắp lại
    Tổng_quan --> XRay: X-Ray bật
    XRay --> Tổng_quan: X-Ray tắt
```

### 7.3 Thành phần giao diện

| Thành phần | Chức năng |
| --- | --- |
| Top bar | Tên hệ thống, camera, trạng thái cử chỉ, tiến trình tháo rời |
| Telemetry rail | FPS, latency mô phỏng, tọa độ không gian, mức anomaly |
| Hotspot | Vùng bấm lớn, biểu tượng nhỏ; tên mở ra khi hover/focus |
| Spatial cursor | Con trỏ theo ngón trỏ, báo có thể chọn, đang pinch hoặc đang kéo |
| Action rail | Camera, Explode, X-Ray, AI Scan, reset part, reset view, thư viện |
| Component index | Chọn nhanh part từ danh sách dưới cùng |
| Inspection card | Chẩn đoán mô phỏng, biểu đồ rung, thông số CAD mở rộng |
| AI Scan overlay | Mặt quét, reticle và hiệu ứng target lock |

### 7.4 Chẩn đoán trong UI

Khi người dùng chọn một part, card hiển thị:

- nhiệt độ;
- vibration;
- demo confidence;
- đồ thị dao động ký thời gian thực;
- trạng thái `NOMINAL`, `WATCH` hoặc `CRITICAL`;
- thông điệp chẩn đoán mô phỏng.

Ngưỡng hiển thị demo hiện tại:

| Điều kiện | Trạng thái |
| --- | --- |
| Nhiệt độ dưới 70 °C và rung dưới 3.4 mm/s | NOMINAL |
| Nhiệt độ từ 70 °C hoặc rung từ 3.4 mm/s | WATCH |
| Nhiệt độ từ 75 °C hoặc rung từ 3.8 mm/s | CRITICAL |

Các ngưỡng trên chỉ điều khiển hiệu ứng UI. Khi kết nối cảm biến thật, chúng cần được thay bằng ngưỡng kỹ thuật của motor, bearing, hộp giảm tốc và quy trình bảo trì tương ứng.

---

## 8. Tương tác chuột, cảm ứng và bàn tay

### 8.1 Chuột/cảm ứng

| Thao tác | Kết quả |
| --- | --- |
| Di chuột lên model | Raycast và highlight một part |
| Click part/hotspot/pill | Mở thẻ kiểm tra part |
| Kéo chuột trái | Xoay góc nhìn |
| Kéo chuột phải | Pan góc nhìn |
| Cuộn | Zoom |
| Nút reset view | Trở lại góc nhìn tổng quan |

### 8.2 Cử chỉ bàn tay qua webcam

| Cử chỉ | Kết quả |
| --- | --- |
| Trỏ ngón trỏ | Di chuyển spatial cursor và focus mục tiêu |
| Chụm ngón cái + trỏ trên nút | Bấm một lần vào nút HUD |
| Chụm ngắn trên part rồi thả | Chọn part và mở inspection card |
| Chụm giữ trên part, sau đó di chuyển | Cầm và kéo part |
| Xòe tay rồi di chuyển | Xoay model/góc nhìn theo module air gesture |
| Hai tay thay đổi khoảng cách | Zoom |
| Nắm/yên tay | Hãm chuyển động/quán tính |

### 8.3 Cơ chế chống bấm hụt

Camera webcam có độ trễ và nhiễu lớn hơn phần cứng AR chuyên dụng. Module `hand-controls.js` đã dùng các biện pháp sau:

1. Lọc cử chỉ bằng `GestureDebouncer` trong ba frame liên tiếp.
2. Làm mượt vị trí con trỏ theo hàm low-pass.
3. Khóa mục tiêu ở frame đầu khi ngón tay bắt đầu chụm (`pendingAim`).
4. Giữ mục tiêu đã khóa khi ngón trỏ dịch vị trí lúc chụm.
5. Chỉ kích hoạt một lần cho mỗi lần chụm; bắt buộc thả ngón trước lần bấm tiếp theo.
6. Dùng vùng hitbox lớn hơn biểu tượng hotspot nhìn thấy.
7. Phân biệt tap ngắn và kéo part bằng quãng đường di chuyển và thời gian giữ pinch.

Điều này tương đương với mô hình “point then commit” thường dùng trong MR: trỏ mục tiêu trước, sau đó pinch để xác nhận. Khi chuyển sang kính có eye tracking, luồng tối ưu là **nhìn để target, pinch để xác nhận**.

---

## 9. Chế độ quan sát mô hình

### Exploded View

Mỗi mesh được xác định tâm hình học. Khi bật Exploded View, part được dịch ra xa tâm assembly theo vector từ tâm chung tới tâm part. GSAP nội suy vị trí để hoạt ảnh mượt; thanh `TEARDOWN` hiển thị mức tiến trình.

### X-Ray

Chế độ X-Ray chỉnh vật liệu part sang trong suốt, thêm viền hologram cyan và duy trì khả năng chọn part. Mục tiêu là giúp kỹ thuật viên quan sát các cụm bị che bởi vỏ ngoài.

### AI Scan

Khi model vừa tải hoặc người dùng chạy scan lại, shader reveal mô hình theo trục Y từ dưới lên. Trong thời gian quét, thao tác chọn và các nút liên quan được khóa để tránh chọn vùng chưa render xong.

### Inspection card

Chọn part không làm biến mất các part còn lại. Đây là chủ ý để giữ ngữ cảnh không gian như giao diện AR. Card hiển thị ở cạnh màn hình, leader line bám từ tâm part tới card, và phần thông số CAD được đặt trong mục mở rộng để không che model.

---

## 10. Thư viện CAD và pipeline nhập model

### 10.1 Cấu trúc thư viện

```text
public/library/
├── index.json
└── <device-id>/
    ├── manifest.json
    ├── thumbnail.svg | thumbnail.png
    └── parts/
        ├── part-001.stl
        ├── part-002.stl
        └── ...
```

`index.json` đăng ký mỗi thiết bị qua `id` và đường dẫn manifest. `manifest.json` mô tả tên, category, source, units, thumbnail, tag, joints và mảng `parts`.

Ví dụ metadata tối thiểu của part:

```json
{
  "part_name": "Base3",
  "stl_file": "parts/base3.stl",
  "mass": 0.0,
  "color": [0.02, 0.71, 0.83],
  "translation": [0, 0, 0],
  "rotation": [1, 0, 0, 0, 1, 0, 0, 0, 1],
  "name_vi": "TAY ĐÒN THỨ CẤP",
  "joint_code": "J2 - ELBOW",
  "description": "Mô tả kỹ thuật của linh kiện.",
  "material": "Hợp kim nhôm",
  "role": "Điều chỉnh tầm với"
}
```

### 10.2 Nhập CAD bằng giao diện

1. Khởi động server Python.
2. Mở **THƯ VIỆN**.
3. Đặt tên thiết bị nếu cần.
4. Kéo file ZIP chứa STEP/STP hoặc STL vào vùng import.
5. Server kiểm tra ZIP, giải nén an toàn và chọn assembly STEP lớn nhất nếu có.
6. STEP được tách part bằng OpenCascade, xuất STL và giữ placement của assembly.
7. Server tạo manifest, thumbnail placeholder nếu cần, rồi đăng ký vào `library/index.json`.
8. Web app tải lại thư viện và mở model vừa nhập.

### 10.3 Nhập CAD bằng dòng lệnh

```powershell
.\.venv\Scripts\python.exe scripts\import_step_to_library.py `
  "D:\CAD\assembly.step" `
  --id my-machine `
  --name "Máy kiểm tra mẫu" `
  --category "Thiết bị công nghiệp" `
  --thumbnail "D:\CAD\thumbnail.png"
```

Thêm `--replace` nếu cần ghi đè thiết bị đã tồn tại cùng `id`.

### 10.4 Giới hạn import hiện tại

- ZIP upload tối đa 250 MB.
- Dữ liệu giải nén tối đa 500 MB.
- ZIP có symbolic link hoặc đường dẫn không an toàn bị từ chối.
- STEP assembly được ưu tiên vì bảo toàn vị trí lắp ráp.
- Chỉ có STL vẫn nhập được, nhưng vị trí assembly và metadata thường cần chỉnh tay.
- SLDASM/SLDPRT phải được xuất sang STEP/STP hoặc STL trước.

---

## 11. AI edge và telemetry IoT

### 11.1 Bộ phát hiện bất thường

File `devices/edge_ai_detector.py` tạo `RobotAnomalyDetector` với ba đặc trưng:

```text
X = [nhiệt độ, rung RMS, dòng điện]
```

Mô hình `IsolationForest` được fit trên baseline tổng hợp. Kết quả mô hình được kết hợp với các ngưỡng luật rõ ràng để tạo cảnh báo dễ giải thích.

| Tín hiệu | Ngưỡng bất thường | Mức nghiêm trọng cao |
| --- | --- | --- |
| Nhiệt độ | > 75 °C | > 85 °C |
| Rung RMS | > 5.5 m/s² | > 7.0 m/s² |
| Dòng điện | > 4.2 A | > 5.0 A |

### 11.2 IoT Gateway Simulator

`devices/iot_gateway_simulator.py` mô phỏng robot bốn khớp tại 10 Hz. Nó tạo góc khớp, nhiệt độ, rung, dòng điện, mô-men và chạy detector cho joint cần theo dõi.

Các mode có sẵn:

| Mode | Kịch bản |
| --- | --- |
| `normal` | Điều kiện làm việc danh định |
| `overheat` | Motor nóng lên khoảng 86.5 °C |
| `vibration` | Rung cao mô phỏng lệch tâm hoặc mòn bearing |
| `jam` | Dòng điện tăng, rung cao và góc khớp bị kẹt |

Ví dụ chạy gateway:

```powershell
.\.venv\Scripts\python.exe devices\iot_gateway_simulator.py `
  --uri ws://localhost:8001 `
  --mode vibration `
  --joint J2
```

### 11.3 Định dạng payload

```json
{
  "source": "IOT_GATEWAY_NODE",
  "timestamp": 1730000000.0,
  "mode": "vibration",
  "joints": [0.0, 0.0, 0.0, 0.0],
  "sensors": {
    "temp": 43.0,
    "vibration_rms": 7.4,
    "current": 1.8,
    "torque": 33.0,
    "joint_temps": [40.0, 42.0, 43.0, 38.0],
    "joint_vibs": [1.5, 1.8, 7.4, 1.2]
  },
  "ai_diagnostic": {
    "is_anomaly": true,
    "severity": "CRITICAL",
    "anomaly_score": 0.88,
    "fault_type": "Rung động cơ khí vượt ngưỡng",
    "fault_joint": "J2",
    "message": "CẢNH BÁO [Khớp J2]: ..."
  }
}
```

### 11.4 Việc cần làm để nối telemetry thật vào web

1. Chọn giao thức: MQTT broker + WebSocket bridge, hoặc WebSocket trực tiếp.
2. Tạo client kết nối trong web app.
3. Map `fault_joint`/sensor ID sang `part_name` CAD.
4. Thay `diagnosticFor()` bằng dữ liệu frame mới nhất có timestamp.
5. Hiển thị trạng thái mất kết nối, độ trễ thật và thời gian cập nhật cuối.
6. Lưu lịch sử telemetry vào database/time-series database nếu cần phân tích dài hạn.
7. Hiệu chuẩn ngưỡng bằng dữ liệu cảm biến thật thay vì baseline tổng hợp.

---

## 12. Phần cứng kính AR định hướng triển khai

### 12.1 Kiến trúc quang học được tham chiếu

Nguyên mẫu phần cứng tham khảo hướng Triton Project: một màn LCD 6 inch đặt phía trên/vùng trước mắt, hình ảnh được phản xạ bởi cặp free-space combiner reflectors vào mắt người dùng. Reflector là linh kiện lấy từ kính AR donor, không tự thiết kế quang học từ đầu.

Triton sử dụng một màn 6 inch 2K, độ phân giải native **1440 × 2560, 60 Hz**, sau đó cấu hình hệ điều hành theo **2560 × 1440, landscape** để phù hợp hướng lắp kính. Hướng dẫn Triton cũng nêu rõ phải mua LCD cùng bo điều khiển 60 Hz.

### 12.2 Màn hình đã xác nhận với người bán

Người bán đã trả lời:

- bộ hàng bao gồm **màn LCD 6 inch và bo HDMI**;
- màn native **1440 × 2560 ở 60 Hz**;
- có thể cấu hình đầu ra **2560 × 1440 ở 60 Hz landscape** bằng hệ điều hành;
- bo HDMI không có nút xoay phần cứng, nhưng không phải trở ngại.

Điều này phù hợp với hướng setup màn của Triton. Việc xoay cần thực hiện tại PC Windows hoặc Raspberry Pi OS, không cần bo HDMI có chức năng rotate riêng.

### 12.3 Danh sách phần cứng đề xuất cho nguyên mẫu

| Thành phần | Vai trò | Trạng thái/gợi ý |
| --- | --- | --- |
| LCD 6 inch 2K 1440 × 2560, 60 Hz | Nguồn ảnh cho HUD | Đã xác nhận cấu hình với người bán |
| HDMI-to-MIPI driver board | Điều khiển LCD từ máy tính/Pi | Phải đúng driver đi kèm panel |
| Reflector/free-space combiner donor | Phản xạ ảnh vào mắt, vẫn nhìn xuyên cảnh thật | Cần đối chiếu kích thước và điểm gá với khung in 3D |
| Khung kính/halo in 3D | Giữ màn, reflector, bo mạch và dây | Cần thiết kế theo kích thước panel thực tế |
| Raspberry Pi hoặc máy tính | Render giao diện/web app và xuất HDMI | PC phù hợp cho demo; Pi dùng cho bản portable |
| Camera Pi Module 3 hoặc webcam UVC | Video nền và nhận diện tay | Camera webcam đủ cho demo; cần calibration khi gắn kính |
| Leap Motion / Ultraleap hoặc webcam MediaPipe | Theo dõi bàn tay | Ultraleap thường ổn định hơn webcam với cử chỉ gần |
| Pin, BMS, DC-DC | Nguồn di động | Chỉ triển khai sau khi đo công suất thực tế |
| Dây HDMI, FPC/MIPI, gá chống gãy dây | Liên kết tín hiệu | FPC panel dễ rách, không gấp gắt |

### 12.4 Kiểm tra trước khi lắp vào kính

1. Cắm LCD và driver trên bàn, không lắp vào khung ngay.
2. Trên Windows: vào Display Settings → Multiple displays → Extend these displays.
3. Chọn độ phân giải 2560 × 1440 và refresh rate 60 Hz.
4. Chọn Display orientation: Landscape hoặc Landscape (flipped) theo hướng lắp thực tế.
5. Hiển thị ảnh test grid, chữ nhỏ, ảnh trắng/đen/đỏ/xanh/lục để kiểm tra pixel, độ sáng và màu.
6. Kiểm tra panel không nháy sau tối thiểu 15–30 phút hoạt động.
7. Đo chiều dài/rộng/dày panel, vị trí FPC và bo driver trước khi in khung.
8. Không kéo, vặn hoặc gấp gắt cáp FPC; cố định dây bằng strain relief.

### 12.5 Giới hạn AR quang học

Màn + reflector tạo được HUD see-through, nhưng để “mô hình bám chính xác vào máy thật” cần thêm tracking không gian. Lộ trình tăng dần:

1. **Demo desktop:** video webcam nền + model thao tác tự do.
2. **Marker-based AR:** đặt AprilTag/ArUco lên máy, ước lượng pose marker từ camera.
3. **Registration:** gắn transform marker → hệ tọa độ CAD.
4. **Calibration:** hiệu chuẩn intrinsics camera và transform camera → màn/eye.
5. **Markerless/SLAM:** dùng thiết bị hỗ trợ tracking không gian hoặc pipeline SLAM phù hợp.

---

## 13. Cách chạy dự án

### 13.1 Điều kiện môi trường

- Windows 10/11 được khuyến nghị.
- Python 3.x.
- Node.js có npm.
- Trình duyệt Chrome hoặc Edge mới.
- Webcam và quyền camera nếu dùng hand tracking.
- Môi trường `.venv` có OpenCascade/OCP nếu cần import STEP.

### 13.2 Cài dependency JavaScript

```powershell
npm install
npm run vendor
```

### 13.3 Khởi động web app

```powershell
python server.py
```

Mở:

```text
http://localhost:8000/
```

### 13.4 Dùng camera và nhận bàn tay

1. Trong giao diện bấm **AR CAMERA**.
2. Cho phép trình duyệt truy cập webcam.
3. Chờ MediaPipe nạp model nhận diện tay.
4. Đưa một tay vào vùng camera, trỏ ngón trỏ để thấy con trỏ.
5. Trỏ ổn định lên hotspot/nút rồi chụm ngón cái với ngón trỏ để bấm.
6. Thả ngón trước khi thực hiện lần bấm tiếp theo.

### 13.5 Kiểm thử

```powershell
npm test
```

Test gồm pipeline mô hình, exploded view, scan, X-Ray, thao tác inspection, cử chỉ air rotation, zoom, grab và hand UI. Các test cần Playwright/Edge hoạt động bình thường; nếu server cục bộ đang treo hoặc trình duyệt không mở được model, test có thể dừng ở bước chờ trạng thái `ready`.

---

## 14. API cục bộ

| Endpoint | Phương thức | Mục đích |
| --- | --- | --- |
| `/` | GET | Phục vụ ứng dụng web |
| `/api/parts` | GET | Metadata assembly cũ từ `assembly.json`, hỗ trợ tương thích |
| `/api/library/import-zip` | POST | Nhận ZIP CAD, nhập thư viện; body là dữ liệu ZIP |

Ví dụ import ZIP qua HTTP:

```text
POST /api/library/import-zip?filename=robot.zip&name=Robot%20Demo
Content-Type: application/zip
```

---

## 15. Kế hoạch hoàn thiện đề tài

### Giai đoạn 1 — Hoàn thiện Digital Twin web

- Chuẩn hóa metadata CAD cho robot và ít nhất một thiết bị công nghiệp khác.
- Cải thiện responsive layout trên màn LCD thực tế của kính.
- Thêm âm thanh/feedback khi lock, select, warning và critical.
- Đo độ ổn định pinch bằng webcam thật ở nhiều điều kiện ánh sáng.

### Giai đoạn 2 — Telemetry và AI thật

- Kết nối sensor nhiệt độ, rung và dòng điện.
- Dùng MQTT hoặc WebSocket bridge để streaming data vào web.
- Lưu dữ liệu vận hành, huấn luyện baseline từ dữ liệu thực.
- Đánh giá precision, recall, false alarm và thời gian phản hồi cảnh báo.

### Giai đoạn 3 — AR registration

- Gắn AprilTag/ArUco lên thiết bị thử nghiệm.
- Tính pose từ camera, đồng bộ pose CAD vào ảnh camera.
- Đánh giá sai số overlay theo mm/pixel ở các khoảng cách khác nhau.

### Giai đoạn 4 — Kính AR di động

- Test LCD 2K 60 Hz cùng driver board trước khi in khung.
- Chọn reflector donor, đo kích thước và thiết kế gá in 3D.
- Đặt camera, compute unit và nguồn sao cho cân bằng trọng lượng.
- Chạy giao diện landscape 2560 × 1440 trên màn kính.
- Thay webcam tracking bằng camera phù hợp hoặc Ultraleap nếu cần độ ổn định cao.

---

## 16. Rủi ro kỹ thuật và hướng xử lý

| Rủi ro | Ảnh hưởng | Hướng xử lý |
| --- | --- | --- |
| Webcam mất landmark tay | Bấm hụt, con trỏ rung | Tăng ánh sáng, nền ít nhiễu, smoothing, hitbox lớn, dùng Ultraleap/camera depth khi có kinh phí |
| Không có SLAM/marker | Model không bám vật thật | Dùng AprilTag/ArUco trước, sau đó nâng cấp tracking |
| FPC LCD dễ rách | Hỏng panel | Không gấp gắt, cố định dây, test khi chưa lắp khung |
| 60 Hz gây cảm giác chưa mượt | Mỏi mắt/blur khi chuyển động nhanh | Tối ưu UI, giữ icon tĩnh, giảm animation không cần thiết; 90 Hz là nâng cấp sau |
| AI train bằng dữ liệu tổng hợp | Không phản ánh máy thật | Thu thập baseline thực, gắn nhãn fault và hiệu chuẩn ngưỡng |
| STL không giữ assembly pose | Model vỡ vị trí | Ưu tiên import STEP assembly hoặc khai báo transform trong manifest |
| Pin và nhiệt khi đeo kính | Khó chịu/không an toàn | Test nguồn trên bàn, đặt compute/pin ra sau đầu hoặc pack ngoài trước |

---

## 17. Tiêu chí đánh giá đề tài

### Phần mềm

- Nạp thành công model CAD nhiều part.
- Chọn đúng part bằng chuột, touch và hand pinch.
- Độ trễ từ thao tác tới phản hồi UI.
- Tỷ lệ pinch click thành công và tỷ lệ bấm nhầm.
- Exploded/X-Ray/scan hoạt động ổn định.
- Hiển thị đúng mapping part ↔ metadata ↔ telemetry.

### AI/IoT

- Độ trễ sensor → gateway → HUD.
- Tỷ lệ phát hiện đúng các mode overheat, vibration, jam.
- Tỷ lệ false positive trong điều kiện nominal.
- Khả năng giải thích cảnh báo: joint nào, tín hiệu nào, vượt ngưỡng bao nhiêu.

### Phần cứng AR

- LCD hoạt động 2560 × 1440, 60 Hz ổn định.
- Độ sáng HUD đủ nhìn trong môi trường dự kiến.
- Trường nhìn, vị trí reflector và comfort khi đeo.
- Sai số overlay CAD lên thiết bị thật sau calibration.

---

## 18. Tài liệu tham khảo chính

1. [Triton Assembly Guide](https://gatlee21.github.io/TritonProject-Guide/mechanical.html) — BOM, màn 6 inch 2K, reflector donor, quy trình lắp.
2. [Triton Software Guide](https://gatlee21.github.io/TritonProject-Guide/software.html) — cấu hình 2560 × 1440 landscape, Leap Motion và launcher.
3. [Raspberry Pi Display Configuration](https://www.raspberrypi.com/documentation/computers/configuration.html) — cấu hình rotation đầu ra bằng hệ điều hành.
4. [Meta Hands UI Best Practices](https://developers.meta.com/vr/design/hands-ui-best-practices/) — kích thước hit target, pinch jitter, phản hồi khi bấm.
5. [Microsoft Point and Commit with Hands](https://learn.microsoft.com/en-us/windows/mixed-reality/design/point-and-commit) — mô hình trỏ trước, xác nhận sau trong mixed reality.
6. [Apple Spatial Input](https://developer.apple.com/videos/play/wwdc2023/10260/) — target bằng mắt/tay và tương tác không gian.

---

## 19. Ghi chú cho trình bày/demo

Khi thuyết trình, nên trình bày hệ thống theo chuỗi sau:

1. **Bài toán:** kỹ thuật viên khó tra cứu nhanh cấu tạo và tình trạng thiết bị tại hiện trường.
2. **Giải pháp:** Digital Twin 3D + AI diagnostics + AR interaction.
3. **Demo model:** mở robot, chọn hotspot hoặc pinch, hiển thị metadata và diagnostics.
4. **Demo kỹ thuật:** Exploded View, X-Ray, AI Scan, hand tracking.
5. **Demo dữ liệu:** chạy Gateway Simulator với `normal`, sau đó chuyển `vibration` hoặc `overheat`.
6. **Lộ trình thật:** sensor → gateway → telemetry live → marker/SLAM → kính AR.

Nên nói rõ ba mức triển khai:

- **Đã chạy:** Digital Twin tương tác, CAD library, webcam AR, hand tracking, UI diagnostics mô phỏng.
- **Đã có module:** IoT gateway simulator và Isolation Forest edge AI.
- **Đang phát triển:** kết nối sensor thật, overlay bám máy thật và headset hoàn chỉnh.

