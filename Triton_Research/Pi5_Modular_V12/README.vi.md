# Triton Pi 5 Mount — Phiên bản V12 (Gia cường chân `+X`, khoang `-X` mở trống, khe microSD `13,7 × 7,6 mm` hở đáy)

Bản V12 xử lý hoàn chỉnh:
- Đúng hướng **Trái ↔ Phải** theo quy tắc bàn tay phải (`Y=0` phía trán ở trên, `Y=55` bẹ FPC ở dưới; `+X` trái ảnh, `-X` phải ảnh).
- **Phần A (`34,68 cm³`):** Bỏ vách luồn dây bên `-X` để khoang dưới dầm `Z = 41 mm` mở trống hoàn toàn; gia cường bên `+X` bằng thanh nối chân `3,5 mm` suốt `Y = -1..50`, nới 2 chân vòm lên `14 mm` và dầm dọc lên `17 mm`.
- **Phần B (`42,43 cm³`):** Khoét **khe microSD `13,7 × 7,6 mm`** (`R0,6` góc trên) **thông xuyên hoàn toàn xuống mép đáy `Z = 0`** (sâu `10,0 mm` giống hệt vỏ gốc `Retro Pi Case`) để đưa ngón tay vào móc/cắm thẻ từ dưới dễ dàng, đồng thời vẫn chừa nguyên cột vách ngăn trước **lỗ tròn nút nguồn (`Ø4,5 mm`)**, lỗ LED và toàn bộ nan tản nhiệt chéo.

## 1. Hệ tọa độ & Khớp đúng chiều Trái/Phải

| Hướng trên hệ kính / Ảnh chụp từ trên xuống | Tọa độ thế giới (mm) | Chi tiết lắp đặt trên V12 |
|---|---|---|
| **Phía trên ảnh (Đệm trán / Head Press)** | `Y = 0.0` (vết chữ V) | Mép sau Phần A (`Y = -1..9`), mặt sau Part B sát mép `Y = 0` (cổng USB-A/LAN) |
| **Phía dưới ảnh (Mặt kính / LCD)** | `Y = 55.0` (mép thẳng) | Bẹ FPC màn hình đi ra trước; **khe microSD `13,7 × 7,6 mm` hở đáy** & nút nguồn quay về trước (`+Y = 96.5`) |
| **Bên Trái ảnh (Cánh trống người dùng cầm)** | **`+X`** (`X = 82.4..166.4`) | **Thanh nối chân `3,5 mm`** dài suốt `Y = -1..50` (`X = 151.0..166.4`), 2 chân vòm R4 nới rộng **`14 mm`** (`Y = -1..13` & `36..50`), dầm dọc **`17 mm`** (`X = 116..133`), thành vỏ `+X` đặc + gân `3 mm` |
| **Bên Phải ảnh (Cửa ra HDMI & USB nguồn)** | **`-X`** (`X = -1.4..82.6`) | Thanh đáy `3,5 mm` (`X = -1.4..14.0`) luồn dưới đầu HDMI, trụ vòm Sau `Y = -1..16`, toàn bộ khoang `Y = 16..50, Z = 3,5..41 mm` **mở trống hoàn toàn**, và cổng **USB-C / 2× micro-HDMI của Pi 5** cùng hướng về `-X` |

## 2. Danh sách file in 3D & kiểm tra (tất cả watertight, `1` khối đơn)

- **Phần A (tư thế in khuyến nghị — lật úp mặt phẳng `Z=46` xuống bàn in):**
  - `V12_PartA_Bridge_Frame_PRINT_UPSIDEDOWN.stl` / `.3mf` (`167,8 × 53,0 × 46,0 mm`, `34,68 cm³`)
- **Phần B (tư thế in khuyến nghị — đặt đáy phẳng xuống bàn in, vách +2 mm, khe microSD `13,7 × 7,6 mm` thông đáy):**
  - `V12_PartB_Pi5_Case_Plus2mm_PRINT_FLAT.stl` / `.3mf` (`87,0 × 98,0 × 27,0 mm`, `42,43 cm³`)
- **File lắp ráp tham chiếu:**
  - `V12_PartA_Bridge_Frame_ASSEMBLY.stl` / `.3mf`
  - `V12_Full_Assembly_With_Driver_PCB.glb`
  - `V12_3D_assembly_and_exploded.png`, `V12_dimensioned_blueprint.png`, `V12_dimensions_and_checks.json`

## 3. Kết quả kiểm tra tự động (`V12_dimensions_and_checks.json`)

- Va chạm Phần A ↔ Phần B / `LCD Driver Mount.stl` / bo mạch LCD / đầu cắm HDMI & micro-USB / vùng cấm `-X`: **`0,0 mm³`**
- Khoang dưới dầm `-X` (`hdmi_side_underbeam_open_clash_mm3`): **`0,0 mm³`**
- Lấn khoang trong Pi 5 (`inner_cavity_intrusion`): **`6.46e-5 mm³`**
- Kiểm tra khe microSD `13,7 × 7,6 mm` thông đáy: không chạm trụ PCB (`0,0 mm³`), mở thông hoàn toàn xuống đáy (`sd_window_blocked_mm3: 0,0 mm³`), **vách ngăn lỗ nút nguồn nguyên vẹn (`power_button_separator_mm3: 4.48 mm³`)**.
