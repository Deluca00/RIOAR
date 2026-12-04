# Triton Pi 5 Mount — Phiên Bản V11 (Sửa Đúng Chiều Kính + Lỗ M2.5 Ø2,9 mm + Đủ Mô Hình Mạch Driver & Đầu Cắm HDMI)

## 1. Những lỗi thực tế đã phát hiện và sửa ở V11

Qua ảnh chụp thực tế cụm kính Triton đang lắp bo mạch điều khiển màn hình (`LCD Driver Mount.stl`) và đo trực tiếp các lỗ trên `Top Cover.stl`:

1. **Sửa đúng 100% chiều hướng trước / sau của `Top Cover`:**
   - Mép **có vết vát chữ V** là **PHÍA TRÁN / SAU (`Y = 0 mm`, cạnh `Head Press`)** — đây là nơi cụm **mạch Driver nghiêng lên cao nhất (`Z = 23,5 mm + tab 3,5 mm`)**.
   - Mép **cạnh thẳng** là **PHÍA TRƯỚC / MÀN HÌNH (`Y = 55 mm`)** — nơi bẹ cáp trắng **FPC** chui ra phía trước xuống màn hình 6".
   - Cổng **HDMI cỡ lớn** (`Y ≈ 38..54 mm`) và **micro-USB nguồn** (`Y ≈ 26..36 mm`) của bo màn hình chĩa ngang sang **BÊN PHẢI (`+X`)**, đi thẳng **phía trên lỗ góc Trước-Phải `(161,4; 45,0)`**.
2. **Sửa kích thước 4 lỗ góc ngoài chuẩn M2.5 (`Ø2,90 mm`):**
   - Đo trực tiếp trên `Top Cover.stl` cho thấy 4 lỗ ngoài (`157,8 × 41 mm`) là **lỗ xuyên `Ø2,70 mm` + phễu âm đầu côn `Ø5,23 mm`** (chuẩn ốc **M2.5** của Triton, không phải M2 `Ø2,4 mm`). Phần A V11 mở rộng thành **`Ø2,90 mm`** để xỏ vít M2.5 trơn tru.
3. **Khoét hở hoàn toàn bên phải (`Y = 16..50 mm`) né đầu cắm HDMI & nguồn:**
   - Thay vì dựng 2 chân đứng đối xứng ở trước-phải (chắn ngang đầu HDMI như V10), bên phải của **Phần A V11** dùng **thanh đáy thấp `3,5 mm` (`X = 151..166,4`, `Z = 0..3,5 mm`)** nối dưới gầm lỗ `(161,4; 45,0)` về **Trụ vòm Sau-Phải dày `17 mm` (`Y = -1..16 mm`)** phía sau phích cắm.
   - Giữ trống hoàn toàn khoang mở **`34 mm` dọc bên phải (`Y = 16..50 mm`, `Z = 3,5..29 mm`)** để cắm/rút dây HDMI cỡ lớn và micro-USB dễ dàng mà không cấn bất kỳ thanh đỡ nào.
4. **Dựng sát mép trán `Y = 0` + Thêm mô hình mạch Driver, FPC, đầu HDMI & micro-USB vào file lắp ghép:**
   - **Phần B V11** đặt từ `Y = 0..96,5 mm` (không thò ngược ra phía sau đệm trán `Head Press`), đầu thẻ microSD & nút nguồn ở mặt sau `Y = 0`, sườn cổng USB-C/micro-HDMI của Pi 5 hướng sang `+X` ngay trên khe vách luồn dây **`24 × 9,5 mm`** (`Z = 31..40,5 mm`).
   - Bổ sung đúng **`LCD Driver Mount.stl`** + bo mạch **PCB nghiêng ~14,2°**, bẹ **FPC**, phích **HDMI**, phích **micro-USB** thật vào `V11_Full_Assembly_With_Driver_PCB.glb` và kiểm tra va chạm `0,00 mm³`.

---

## 2. Danh sách tệp xuất & Kiểm chứng (`V11_dimensions_and_checks.json`)

| Tệp | Kích thước bao (`mm`) | Thể tích (`cm³`) | Trạng thái / Công dụng |
| :--- | :---: | :---: | :--- |
| `V11_PartA_Bridge_Frame_PRINT_UPSIDEDOWN.3mf` / `.stl` | `167,8 × 53,0 × 46,0` | `29,85` | Phần A: Khung cầu né HDMI + Vách luồn dây (**lật úp Z=46 để in phẳng**) |
| `V11_PartA_Bridge_Frame_ASSEMBLY.3mf` / `.stl` | `167,8 × 53,0 × 46,0` | `29,85` | Phần A đúng cao độ lắp ghép (`Z = 0..46 mm`) |
| `V11_PartB_Pi5_Case_Plus2mm_PRINT_FLAT.3mf` / `.stl` | `87,0 × 98,0 × 27,0` | `41,72` | Phần B: Vỏ Retro Pi 5 `+2 mm` + Cửa SD + 4 tai M3 (**in phẳng đáy**) |
| `V11_Full_Assembly_With_Driver_PCB.glb` | — | — | Bộ lắp ghép đủ Nắp Triton + Gá Driver + PCB + FPC + HDMI + Phần A & B |
| `V11_3D_assembly_and_exploded.png` | — | — | Phối cảnh 3D lắp hoàn chỉnh & tách nổ đúng chiều ảnh thực tế |
| `V11_dimensioned_blueprint.png` | — | — | Bản vẽ kỹ thuật 4 góc chiếu (mặt bằng xoay Trán lên trên khớp ảnh) |

### Kết quả kiểm tra va chạm tự động (Manifold / Trimesh)
- Cả **Phần A** & **Phần B** đều là 1 khối đơn kín nước (`watertight: true`, `bodies: 1`, kiểm tra STL khứ hồi OK).
- Va chạm với `LCD Driver Mount.stl` (`dm_clash`): **`0,00 mm³`**.
- Va chạm với mô hình bo PCB nghiêng, phích HDMI và phích micro-USB (`pcb / hdmi / usb / keepout`): **`0,00 mm³`**.
- Lấn khoang mạch Pi 5: **`0,0009 mm³`** (sai số float32); 4 trụ bắt bo bị cắt bởi cửa SD: **`0,00 mm³`**.
- Thông suốt cửa microSD (`24 × 11 mm`), khe vách luồn dây (`24 × 9,5 mm`), 4 lỗ `Ø2,90 mm` và 4 lỗ M3: **100% thông**.

---

## 3. Hướng dẫn In 3D & Lắp Ráp

- **Ốc vít cần chuẩn bị:**
  - **4× vít M2,5** dài hơn ốc zin khoảng `4 mm` (thường dùng **M2,5×10 mm** hoặc **M2,5×12 mm** đầu chìm/đầu côn lắp xuyên chân `3,5 mm` qua phễu trên `Top Cover`).
  - **4× vít M3×8 mm** + **4× đai ốc lục giác M3** (thả vào 4 hốc chìm dưới hai dầm ngang Phần A).
- **In 3D (PETG / PLA+, `0,2 mm` layer, `4` wall, `25–35%` infill):**
  - **Phần A (`PRINT_UPSIDEDOWN`):** Đã lật úp phẳng mặt `Z=46` xuống bàn nhiệt; chỉ cần bật *tree support touching buildplate* nhẹ dưới rìa vách luồn dây.
  - **Phần B (`PRINT_FLAT`):** Đặt đáy phẳng xuống bàn in.
- **Lắp nhanh:** Thả 4 tán M3 vào hốc Phần A → bắt Phần A lên 4 lỗ góc `Top Cover` (lồng qua phía trên mạch Driver & rút nhẹ đầu HDMI qua khe mở bên phải) → đặt Pi 5 vào Phần B → đặt Phần B lên mặt phẳng `Z=46` của Phần A và vặn 4 vít M3×8 → luồn dây micro-HDMI & nguồn từ sườn phải Pi 5 qua khe `24 × 9,5 mm` cắm vào mạch màn hình.
