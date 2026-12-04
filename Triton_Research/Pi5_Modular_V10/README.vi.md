# Triton Pi 5 Mount — Phiên Bản V10 (Tách 2 Phần Rời, Dễ In 3D & Hầm HDMI Rộng)

## 1. Tổng quan thiết kế

**V10** thiết kế lại cụm gá Raspberry Pi 5 trên kính AR Triton thành **2 part rời lắp ghép bằng 4 vít M3**, tận dụng trực tiếp 4 lỗ góc ngoài nguyên bản của `Top Cover.stl` (không phải in lại bất kỳ part nào của bộ kính cũ) và lòng vỏ `Retro Pi Case - Bottom (IO Pins).3mf` đặt **nằm dọc**:

1. **Phần A — Khung chân cầu + Vách luồn dây (`V10_PartA_Bridge_Frame`)**
   - Bắt vào **4 lỗ góc ngoài `157,8 × 41 mm` (`Ø2,4 mm`)** của Nắp Triton (`[3,6; 4]`, `[161,4; 4]`, `[3,6; 45]`, `[161,4; 45]`).
   - **Vòm chân cao né đầu cắm HDMI & nguồn LCD Driver:** Hạ chân đứng dựng dốc sát mép ngoài đến cao độ `Z = 20 mm`, giữ lòng hầm rộng tới **`122 mm` (`X = 21,5..143,5 mm`)** ở phía dưới nên đầu cắm HDMI cỡ lớn và cáp micro-USB từ mạch màn hình hướng sang phải (`+X`) đi thẳng ra ngoài không bị vướng chân cầu.
   - **Bo tròn mượt toàn bộ chân và khớp góc:** Bo lõm tiếp tuyến `R4` ở gót chân / khuỷu nối / vai dầm, bo lồi `R1,2` dọc biên đứng và bo `R2,5` theo mặt bằng 4 bàn chân — triệt tiêu các góc vuông gắt dễ nứt gãy lớp in.
   - **Vách luồn dây bên phải (`+X`, `X = 128..133 mm`):** Nằm cao ở vùng `Z = 25,5..43,0 mm` (hoàn toàn phía trên vùng cắm HDMI `Z <= 24 mm`), khoét rãnh thuôn **`28 × 11,5 mm` (bo `R3,5`)** giúp luồn gọn dây micro-HDMI & dây nguồn từ bên phải Pi 5 đi xuống cắm thẳng vào mạch màn hình bên dưới.
   - **Liên kết với Phần B:** Có sẵn **4 lỗ M3 (`Ø3,3 mm`)** tại `[45; 4]`, `[120; 4]`, `[45; 45]`, `[120; 45]` kèm **hốc chìm bắt tán lục giác M3** ở mặt dưới dầm (`Z = 38..40,6 mm`).

2. **Phần B — Đế vỏ Retro Pi 5 gia cường `+2 mm` (`V10_PartB_Pi5_Case_Plus2mm`)**
   - Xoay vỏ gốc **`Retro Pi Case - Bottom (IO Pins).3mf`** góc `-90°` để chạy **nằm dọc** (`65 × 96,5 × 27 mm`): cổng USB-C / micro-HDMI quay sang **bên phải (`+X`)**, đầu thẻ nhớ **microSD** và nút nguồn quay về **phía trước (`-Y`)**.
   - **Gia cường vỏ thêm `+2 mm`:** Đắp tăng dày `+2 mm` mặt đáy dưới và 4 vách ngoài; **giữ nguyên 100%** lòng trong và **4 trụ bắt bo mạch Pi 5** như file gốc.
   - **Khoét lỗ thẻ nhớ microSD kỹ lưỡng:** Mở rộng thành cửa **`24 × 11 mm` (sâu `10 mm`, bo góc `R2,5`)** xuyên qua cả lớp đáy thêm `2 mm` và thành trước để ngón tay thò vào nhấn/rút thẻ thoải mái mà không chạm các trụ giữ mạch.
   - **4 tai bắt vít M3 ngoài thân (`Z = 43..47,5 mm`, lỗ `Ø3,4 mm`):** Đặt ngoài thành vỏ để bắt nối vào Phần A mà không khoan xuyên vào khoang bo mạch. Riêng tai trước-phải `(120, 4)` giữ phẳng sát mặt `47,5 mm` (không làm gân cao) để nằm hoàn toàn dưới mép cắt cổng micro-HDMI / USB-C (`Z >= 50 mm`), tránh cấn đầu cáp.

---

## 2. Danh sách tệp xuất & Kiểm chứng CAD (`V10_dimensions_and_checks.json`)

| Tệp | Kích thước bao (`mm`) | Thể tích (`cm³`) | Trạng thái / Ghi chú |
| :--- | :---: | :---: | :--- |
| `V10_PartA_Bridge_Frame_PRINT_UPSIDEDOWN.3mf` / `.stl` | `167,8 × 53,0 × 43,0` | `26,39` | Khung cầu + vách luồn dây (**đã lật úp sẵn để in phẳng**) |
| `V10_PartA_Bridge_Frame_ASSEMBLY.3mf` / `.stl` | `167,8 × 53,0 × 43,0` | `26,39` | Đúng tọa độ lắp ghép `Z = 0..43 mm` |
| `V10_PartB_Pi5_Case_Plus2mm_PRINT_FLAT.3mf` / `.stl` | `87,0 × 96,5 × 27,0` | `41,67` | Đế Pi 5 `+2 mm` + cửa microSD + 4 tai M3 (**in phẳng đáy**) |
| `V10_Full_Assembly_With_Cover.glb` | — | — | Mô hình lắp ghép 3D kèm `Top Cover.stl` & vùng bao HDMI |
| `V10_3D_exploded_and_assembled.png` | — | — | Ảnh phối cảnh lắp hoàn chỉnh & tách nổ 2 phần |
| `V10_dimensioned_blueprint.png` | — | — | Bản vẽ kỹ thuật 4 góc chiếu đầy đủ kích thước |

### Kết quả kiểm tra tự động (Manifold / Trimesh)
- Cả **Phần A** và **Phần B** đều là khối đơn kín nước (`watertight: true`, `bodies: 1`), đã kiểm tra xuất/nhập STL khứ hồi.
- Va chạm giữa Phần A và Phần B: **`0,00 mm³`**.
- Lấn vào khoang bảo vệ bo mạch Pi 5: **`0,001 mm³`** (sai số làm tròn float32); 4 trụ bắt bo bị cắt bởi cửa microSD: **`0,00 mm³`**.
- Cửa microSD (`24 × 11 mm`), khe luồn dây (`28 × 11,5 mm`), 4 lỗ chân Triton (`Ø2,4`) và 4 lỗ M3: thông suốt **`100%`**.
- Va chạm với vùng bao giả lập bo LCD driver & đầu cắm HDMI/micro-USB bên phải: **`0,00 mm³`**.

---

## 3. Hướng dẫn In 3D & Lắp Ráp

### Chuẩn bị ốc vít (BOM nhỏ gọn)
- **4× vít M2 / M2,5** dài hơn loại gốc ~3–4 mm (xuyên qua bàn chân dày `3,5 mm` vào 4 lỗ góc của `Top Cover`).
- **4× vít M3×8 mm** (đầu dù hoặc đầu lục giác chìm).
- **4× đai ốc lục giác M3** tiêu chuẩn (thả vào 4 hốc lục giác dưới gầm dầm Phần A).

### Thiết lập in 3D khuyến nghị (PETG / ABS / PLA+, `0,2 mm` layer, `4` wall loops, `25–35%` gyroid infill)
1. **`V10_PartA_Bridge_Frame_PRINT_UPSIDEDOWN.3mf`:** Đã lật úp sẵn mặt `Z=43` phẳng xuống bàn nhiệt. Các chân vòm nghiêng ~49° và khe luồn dây vòm tròn nên in gần như **không cần support** (chỉ bật *tree support touching buildplate* nhẹ dưới rìa khe luồn dây nếu cần).
2. **`V10_PartB_Pi5_Case_Plus2mm_PRINT_FLAT.3mf`:** Đáy hộp phẳng hoàn toàn xuống bàn in. Khoang trong không cần support; tùy máy in có thể bật support nhẹ dưới phần tai ngang hoặc khe tản nhiệt/IO hẹp.

### Thứ tự lắp ráp
1. Thả **4 tán M3** vào 4 hốc lục giác phía dưới hai thanh dầm ngang của **Phần A** (có thể chấm 1 giọt keo hoặc ép chặt trước khi gá lên kính).
2. Căn **Phần A** trùng 4 lỗ góc trên `Top Cover` cũ (mạch LCD Driver + cáp HDMI/nguồn nằm gọn dưới hầm bên phải) rồi siết 4 ốc nắp kính.
3. Đặt **Pi 5** vào lòng **Phần B** (kiểm tra thẻ microSD qua khe trước `-Y` và nút nguồn), sau đó đặt **Phần B** lên mặt phẳng `Z=43` của **Phần A** và vặn **4 vít M3×8** từ trên xuống.
4. Cắm cáp **micro-HDMI** & **USB-C nguồn** từ sườn phải Pi 5, luồn thẳng qua khe **`28 × 11,5 mm`** trên vách dẫn dây xuống nối vào bo màn hình bên dưới.

---

## 4. Lưu ý kiểm tra thực tế khi in thử
- Vùng bao đầu cắm HDMI + nguồn dưới hầm được kiểm tra theo hộp kích thước dự phòng `Y = 10,5..39,5 mm`, `Z = 4..24 mm`; thực tế cần ướm kiểm tra bán kính uốn cong cứng của phần chuôi nhựa cáp HDMI bạn đang dùng (trong ảnh thực tế) tại góc bên phải.
- Nếu bo Pi 5 có gắn tản nhiệt Active Cooler hoặc vỏ kim loại dày hơn lòng Retro Case, kiểm tra khe thoát khí và độ cao ốc bắt bo trước khi siết cố định.
