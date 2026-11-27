# ĐẶC TẢ KIẾN TRÚC: QUẢN LÝ ĐỘI KÍNH AR, TÀI KHOẢN NHÂN VIÊN & ĐỒNG BỘ CÓ KIỂM SOÁT (DATK_2027)

> [!NOTE]
> Tài liệu này là bản thiết kế kỹ thuật (chưa triển khai code) dùng để rà soát mô hình **Phân quyền (RBAC)**, **Quản lý nhiều kính AR (Device Fleet)**, **Tài khoản nhân viên theo ca** và **Đồng bộ an toàn (Edge-First Zero-Trust)** trên nền hệ thống hiện có (`server.py`, `admin.html`, `scripts/edge_sync_client.py`, `public/`).

---

## 1. Kiến trúc tổng thể & Nguyên tắc tách lớp

Hệ thống tách làm **3 lớp độc lập** để vừa dễ nhân bản nhiều chiếc kính, vừa kiểm soát chặt dữ liệu CAD và trải nghiệm người đeo:

```mermaid
flowchart TD
    SRV["Central Server (server.py + admin.html)"]
    DB["Registry & Audit Store (SQLite / JSON)"]
    NET["Kênh truyền an toàn (LAN + Token / VPN ACL)"]

    SRV <--> DB
    SRV <-->|"Bearer Device Token + Scoped Manifest"| NET

    NET <--> G1["Kính AR #1 (Pi 5 - Xưởng Robot)"]
    NET <--> G2["Kính AR #2 (Pi 5 - Xưởng CNC)"]
    NET <--> G3["Kính AR #3 (Pi 5 - Dự phòng / Dùng chung)"]

    G1 --> U1["Nhân viên A (Tech - IPD 56mm)"]
    G2 --> U2["Nhân viên B (Supervisor - IPD 63mm)"]
    G3 --> U3["Đăng nhập theo ca (QR Badge / PIN)"]
```

### Nguyên tắc cốt lõi
1. **Tách riêng "Kính vật lý" và "Nhân viên sử dụng":**
   - **Hồ sơ Kính (`Device Profile`)** giữ cố định các thông số phần cứng của kính đó: `EDID`, `transform` (`flipped-270`), `topOffset` (`48%`), `k1`, `k2`, `keystone`, `zoom`.
   - **Hồ sơ Nhân viên (`Employee Profile`)** giữ quyền hạn & chỉ số sinh trắc cá nhân: `role`, danh sách model CAD được phép xem, lịch sử thao tác, và **`IPD` (`centerOffset`) riêng của từng người**.
2. **Edge-First + Offline An toàn:** Kính luôn render cục bộ tại `http://localhost:8000` trên Pi 5. Khi mất Wi-Fi ở hiện trường, kính dùng cache hợp lệ của phiên/ca hiện tại và tự động đẩy nhật ký kiểm tra (`audit_logs`) về Server khi có mạng trở lại.
3. **Zero-Trust Sync:** Mọi API `/api/sync/*` và `/api/admin/*` đều yêu cầu xác thực; không có thiết bị nào tự kéo toàn bộ kho model nếu chưa được Server phân quyền.

---

## 2. Mô hình Phân quyền Nhân viên (RBAC) sát thực tế xưởng

### 2.1. Định nghĩa 4 vai trò chuẩn

| Mã Role | Chức danh thực tế | Mô tả nhiệm vụ chính | Phạm vi mặc định |
| :--- | :--- | :--- | :--- |
| **`ADMIN`** | Quản trị hệ thống / Quản đốc | Quản lý toàn bộ đội kính, tạo/khóa tài khoản, nạp model CAD mới, duyệt cấp quyền sync, kiểm tra nhật ký toàn nhà máy. | Toàn bộ xưởng & mọi kính |
| **`SUPERVISOR`** | Tổ trưởng / Kỹ sư trưởng | Quản lý kỹ thuật viên trong tổ mình phụ trách, xem trạng thái kính trong tổ, bấm đẩy cập nhật model, duyệt báo cáo bất thường. | Giới hạn theo `workshop_id` được giao |
| **`TECHNICIAN`** | Kỹ thuật viên bảo trì / QC | Đeo kính AR kiểm tra thiết bị tại hiện trường: bật camera passthrough, tách lớp `Explode`, `X-Ray`, đo thông số, ghi nhận lỗi/bất thường. | Chỉ các model/máy được gán (`assigned_devices`) |
| **`VIEWER`** | Vận hành viên / Thực tập sinh | Đeo kính xem mô hình 3D trực quan, xem hướng dẫn thao tác từng bộ phận (`part_guide`), không chỉnh sửa hay tải file ngoài phạm vi. | Chỉ đọc (`Read-only`) trên máy được chỉ định |

### 2.2. Ma trận phân quyền chi tiết (Permission Matrix)

| Nhóm chức năng | Quyền cụ thể (`Permission Key`) | `ADMIN` | `SUPERVISOR` | `TECHNICIAN` | `VIEWER` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Quản trị Kính (`Fleet`)** | Tạo / Duyệt (`APPROVE`) / Tạm ngưng kính mới | Có | Tổ mình | Không | Không |
| | Thu hồi Token / Khóa kính từ xa (`REVOKE`) | Có | Khẩn cấp tổ | Không | Không |
| | Chỉnh thông số quang học phần cứng (`k1`, `keystone`, `topOffset`) | Có | Có | Không | Không |
| **Quản trị Nhân viên** | Tạo / Sửa / Khóa tài khoản nhân viên | Có | Không | Không | Không |
| | Gán nhân viên vào kính / model CAD | Có | Tổ mình | Không | Không |
| **Quản lý Đồng bộ (`Sync`)** | Nạp ZIP / STEP / STL mới lên kho thư viện (`import-zip`) | Có | Tổ mình | Không | Không |
| | Chuyển chế độ sync (`AUTO` / `MANUAL` / `LOCKED`) | Có | Tổ mình | Không | Không |
| | Bấm **Đẩy cập nhật ngay (`Push Sync`)** xuống kính | Có | Tổ mình | Không | Không |
| **Tương tác AR trên Kính** | Xem 3D Digital Twin & chọn linh kiện | Có | Có | Có | Có |
| | Mở `X-Ray`, `Explode View`, `AI Scan`, cầm kéo chi tiết | Có | Có | Có | Chỉ `Explode` |
| | Bật `AR Camera` + Điều khiển cử chỉ / giọng nói | Có | Có | Có | Có |
| | Tinh chỉnh `IPD` cá nhân (`centerOffset`) trên kính | Có | Có | Có (lưu profile) | Có (tạm thời) |
| | Xác nhận kiểm tra / Báo cáo bất thường (`Anomaly Sign-off`) | Có | Có | Có | Không |
| **Giám sát & Nhật ký** | Xem `admin.html` (nhiệt độ Pi, trạng thái sync, log lỗi) | Toàn xưởng | Tổ mình | Cá nhân | Không |
| | Xuất báo cáo bảo trì / Audit log | Có | Tổ mình | Không | Không |

### 2.3. Phân quyền theo Phạm vi Dữ liệu (Scope Isolation)

Ngoài `Role`, mỗi tài khoản và mỗi kính được gắn **2 lớp lọc dữ liệu**:

| Lớp lọc | Trường dữ liệu | Ý nghĩa thực tế | Ví dụ |
| :--- | :--- | :--- | :--- |
| **Theo Xưởng / Tổ** | `workshop_id` | Ngăn tổ này thấy trạng thái kính hoặc dữ liệu của tổ khác | `XUONG_ROBOT`, `XUONG_CNC` |
| **Theo Danh mục máy** | `allowed_models[]` | Server lọc thẳng trong `/api/sync/manifest` — kính chỉ tải đúng thư mục `public/library/<model_id>` được phép | `["robot-arm-4dof"]` (không tải model mật khác) |
| **Theo Ca làm việc** | `shift_expires_at` | Phiên offline trên kính tự hết hạn sau 8–12 tiếng; quá hạn phải xác thực lại hoặc đồng bộ lại | Ca sáng `07:30–17:30` |

---

## 3. Quản lý Vòng đời Kính AR & Tách Hồ sơ Cấu hình

### 3.1. Vòng đời trạng thái của một chiếc kính (`Device Status`)

| Trạng thái | Điều kiện xảy ra | Kính có chạy web local không? | Kính có được Sync file từ Server không? |
| :--- | :--- | :---: | :---: |
| **`PENDING`** | Pi mới cài xong, lần đầu gửi heartbeat kèm `hardware_serial` lên Server | Có (màn hình chờ kích hoạt) | **Không** (chờ Admin bấm Duyệt trên `admin.html`) |
| **`ACTIVE`** | Đã được Admin duyệt & cấp `device_token` | Có | **Có** (theo chế độ sync được gán) |
| **`LOCKED_DEMO`** | Admin khóa phiên bản ổn định để mang đi trình diễn / vận hành | Có (chạy bản đã khóa) | **Không** (bỏ qua file mới trên Server dù online) |
| **`PAUSED`** | Tạm ngưng đồng bộ khi đang sửa Server / bảo trì kính | Có | **Không** (vẫn gửi heartbeat báo nhiệt độ) |
| **`REVOKED`** | Kính bị mất / hỏng / nghi lộ token | **Tự khóa phiên** (yêu cầu đăng nhập lại hoặc xóa cache CAD) | **Bị từ chối (`401 / 403`)** |

### 3.2. Tách thuộc tính lưu trữ: Kính vs Nhân viên

| Thuộc tính | Lưu ở `Device Profile` (Theo kính) | Lưu ở `Employee Profile` (Theo người) | Ghi chú kỹ thuật |
| :--- | :---: | :---: | :--- |
| `device_id`, `hardware_serial`, `token_hash` | ✅ | ❌ | Nhận diện đúng bo Pi 5 |
| `display_mode` (`1440x2560@49.992`, `flipped-270`) | ✅ | ❌ | Phụ thuộc phần cứng LCD & gương Triton |
| `k1`, `k2`, `keystone`, `zoom`, `topOffset` (`48%`) | ✅ | ❌ | Gắn với cơ khí gá gương của từng kính |
| `emp_id`, `full_name`, `role`, `workshop_id` | ❌ | ✅ | Quản lý danh tính nhân sự |
| `pin_hash` / `qr_badge_secret` | ❌ | ✅ | Dùng đăng nhập ca làm việc |
| `ipd_offset` (`centerOffset`, VD `-0.08` ≈ 56mm) | ❌ | ✅ | Tự áp theo mắt người đeo khi login |
| `allowed_models[]` | Tối đa theo xưởng | Chi tiết theo người | Giao điểm quyền: Kính ∩ Nhân viên |

---

## 4. Cơ chế Đồng bộ Có Kiểm soát & Chế độ Hoạt động

### 4.1. Ba chế độ đồng bộ (`sync_policy`) cho từng kính

| Chế độ | Khi nào dùng? | Hành vi của `edge_sync_client.py` |
| :--- | :--- | :--- |
| **`AUTO`** | Kính đang phát triển / thử nghiệm trong phòng lab | Tự kiểm tra `/api/sync/manifest` mỗi 15s; hễ SHA-256 trên server đổi là tải delta ngay. |
| **`MANUAL_PUSH`** | Kính đang dùng chạy thật ngoài xưởng | Chỉ gửi heartbeat (nhiệt độ, pin/quạt, hash hiện tại). Chỉ khi Admin bấm **"Sync Now"** trên `admin.html` (`sync_nonce` tăng lên) thì kính mới kéo bản mới. |
| **`LOCKED`** | Kính mang đi demo / bảo vệ đồ án | Đóng băng hoàn toàn ở `pinned_bundle_hash`, không tải thêm hay xóa file dù server có thay đổi. |

### 4.2. Luồng Vận hành Chuẩn (Provisioning → Ca làm việc → Thu hồi)

```mermaid
sequenceDiagram
    participant Admin as "Admin (admin.html)"
    participant Srv as "Central Server (server.py)"
    participant Pi as "Kính AR Pi 5 (edge_sync_client)"
    participant Tech as "Nhân viên (Đeo kính)"

    Note over Admin,Pi: "Giai đoạn 1: Cấp phát kính mới"
    Admin->>Srv: "Tạo slot glass-02 + chọn model được phép"
    Srv-->>Admin: "Sinh Provision Code / Device Token 1 lần"
    Pi->>Srv: "POST /api/sync/heartbeat (Serial + Token)"
    Srv-->>Pi: "200 OK (status=ACTIVE, optics_profile, sync_policy)"

    Note over Pi,Tech: "Giai đoạn 2: Nhân viên nhận kính vào ca"
    Tech->>Pi: "Quét QR thẻ nhân viên (hoặc nhập ID + PIN)"
    Pi->>Srv: "POST /api/auth/shift-login (nếu Online)"
    Srv-->>Pi: "Session Token (TTL 8h) + IPD cá nhân + allowed_models"
    Pi->>Pi: "Áp IPD của nhân viên + mở đúng model được giao"

    Note over Admin,Pi: "Giai đoạn 3: Thu hồi khi mất kính / đổi ca"
    Admin->>Srv: "Bấm REVOKE glass-02 hoặc Khóa tài khoản"
    Pi->>Srv: "Heartbeat / Manifest tiếp theo"
    Srv-->>Pi: "403 REVOKED (command: wipe_session_cache)"
    Pi->>Pi: "Khóa giao diện AR & xóa bản CAD cache nhạy cảm"
```

---

## 5. An toàn thông tin & Chống lộ dữ liệu

| Nguy cơ | Giải pháp áp dụng trên `DATK_2027` | Mức ưu tiên |
| :--- | :--- | :---: |
| **Người cùng Wi-Fi quét port `8000` tải hết CAD** | Bắt buộc `Authorization: Bearer <device_token>` cho `/api/sync/*`; tách riêng giao diện quản trị `/api/admin/*` yêu cầu đăng nhập Admin. | Bắt buộc |
| **Kính không được cấp phép vẫn tải tất cả model** | Server sinh manifest động theo từng `device_id` (chỉ liệt kê model trong `allowed_models[]` + file lõi `public/`). | Bắt buộc |
| **Mất kính ngoài hiện trường làm lộ file CAD mật** | Hỗ trợ cờ `REVOKED` + lệnh `wipe_library_cache` khi kính kết nối lại; phiên nhân viên hết hạn sau ca (`8–12h`) tự khóa UI nếu không đăng nhập lại. | Cao |
| **Lộ mật khẩu / mã PIN khi lưu trên máy** | Chỉ lưu hash (`hashlib.scrypt` hoặc `pbkdf2_hmac` + salt ngẫu nhiên) — không bao giờ lưu PIN dạng plaintext. | Bắt buộc |
| **Đồng bộ qua nhiều Wi-Fi / 4G bị lộ lưu lượng** | Trong LAN nội bộ: dùng **UDP Discovery + Token** và Firewall chỉ mở cho Private/Hotspot. Nếu qua Internet/4G: dùng **WireGuard / Tailscale ACL** khóa cứng chỉ 2 chiều giữa Server và từng kính. | Cao |

---

## 6. Thiết kế Bảng Dữ liệu & Mở rộng API (cho giai đoạn Code tiếp theo)

### 6.1. Cấu trúc bảng dữ liệu đề xuất (SQLite `data/fleet.db`)

| Tên bảng | Các cột chính | Mục đích |
| :--- | :--- | :--- |
| **`employees`** | `emp_id (PK)`, `full_name`, `workshop_id`, `role`, `pin_hash`, `qr_secret`, `ipd_offset`, `is_active` | Lưu tài khoản nhân viên, quyền hạn và `IPD` cá nhân |
| **`devices`** | `device_id (PK)`, `name`, `hardware_serial`, `token_hash`, `workshop_id`, `status`, `sync_policy`, `optics_json`, `last_seen`, `temp_c` | Quản lý từng chiếc kính, trạng thái duyệt và thông số quang học |
| **`assignments`** | `id (PK)`, `target_type (device/employee)`, `target_id`, `model_id`, `can_inspect`, `can_signoff` | Phân quyền chi tiết ai/kính nào được xem & thao tác model CAD nào |
| **`sync_commands`** | `device_id`, `requested_nonce`, `applied_nonce`, `pinned_bundle_hash`, `wipe_requested` | Điều khiển đẩy đồng bộ thủ công (`Push Sync`) và thu hồi từ xa |
| **`audit_logs`** | `id`, `ts`, `device_id`, `emp_id`, `action`, `model_id`, `detail_json` | Lưu lịch sử đăng nhập ca, đồng bộ, báo lỗi thiết bị |

### 6.2. Các API mở rộng từ `server.py` hiện có

| Endpoint | Phương thức | Người gọi | Chức năng |
| :--- | :---: | :--- | :--- |
| `/api/sync/manifest` | `GET` | Pi 5 (kèm `Device Token`) | Trả danh sách file đã lọc theo `allowed_models` của kính/nhân viên |
| `/api/sync/file` | `GET` | Pi 5 (kèm `Device Token`) | Cho phép tải nếu `path` thuộc phạm vi được cấp phép của kính |
| `/api/sync/heartbeat` | `POST` | Pi 5 (kèm `Device Token`) | Báo nhiệt độ, hash, `active_emp_id`; nhận lệnh `sync_policy`, `optics_profile`, `wipe` |
| `/api/auth/shift-login` | `POST` | Web trên Kính | Xác thực nhân viên (PIN hoặc QR), trả `session_token` + `ipd_offset` + quyền UI |
| `/api/admin/devices` | `GET / POST` | `admin.html` (Admin) | Xem đội kính, duyệt/khóa kính, gán model, bấm `Push Sync` |
| `/api/admin/employees` | `GET / POST` | `admin.html` (Admin) | Tạo/khóa nhân viên, đặt PIN, in mã QR thẻ nhân viên |
| `/api/admin/audit` | `GET` | `admin.html` (Admin/Supervisor) | Xem nhật ký sử dụng kính & lịch sử đồng bộ |

---

## 7. Các điểm cần chốt trước khi bắt tay vào code

| Hạng mục | Lựa chọn A (Đơn giản, làm nhanh) | Lựa chọn B (Đầy đủ cho nhiều người dùng chung) |
| :--- | :--- | :--- |
| **1. Gán kính – nhân viên** | 1 Kính gắn cố định 1 nhân viên trên `admin.html` | Kính cố định phần cứng; nhân viên đăng nhập theo ca (QR thẻ / PIN) |
| **2. Cách đăng nhập trên kính** | Tự vào thẳng nếu kính đã được Admin gán nhân viên | Màn hình khóa nhẹ chọn tên + nhập PIN 4–6 số (hoặc giơ thẻ QR trước webcam) |
| **3. Cơ sở dữ liệu Server** | File JSON (`fleet_state.json`) — 0 thư viện ngoài | **SQLite (`sqlite3` có sẵn trong Python)** — truy vấn log & phân quyền sạch sẽ |
| **4. Mạng kết nối** | LAN / Hotspot + UDP Auto-Discovery + Token | Thêm VPN (WireGuard / Tailscale ACL) nếu test qua 4G/khác Wi-Fi |
