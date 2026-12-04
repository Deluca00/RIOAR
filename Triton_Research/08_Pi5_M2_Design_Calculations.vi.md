# Gá Pi 5 trên Triton — tính liên kết M2, bản V04

Trạng thái: tính sơ bộ có kiểm chứng hình học nguồn; chưa phát hành bản vẽ chế tạo.

## 1. Cơ sở bố trí

Dùng ảnh lắp nguyên bản `reference_BuiltView.jpg`, ảnh `reference_screw_topcover.jpg` và bản vẽ bung `TritonProject/Mechanical/imgs/labeledDrawing.png` làm chuẩn kiến trúc. Pi nằm trên cụm driver, sau khay LCD nghiêng. Hình concept V03 chỉ mô tả bố trí.

Phần bổ sung gồm gá cầu có chân nằm ngoài PCB driver, khay Pi tháo được và các điểm giữ cáp. Tải phải truyền về phần nhựa kết cấu. Chưa chốt chân gá tại bốn vít nắp vì còn cần kiểm tra đường truyền lực, liên kết Halo và khả năng tiếp cận đai ốc ở cụm lắp.

Vít M2×0,4 áp dụng cho liên kết mới. Không suy diễn đường kính vít Triton nguyên bản từ mô tả “6 mm screws”: đó không phải thông tin đủ để xác định cỡ ren.

## 2. Đo trực tiếp STL

Mặt phẳng đo là tọa độ của từng file STL, chưa phải hệ tọa độ của toàn cụm lắp. Các số dưới đây làm tròn; không phải dung sai chế tạo.

### Top Cover

- Bao ngoài: 165 × 55 mm, bề dày bao 4 mm, Z từ 1 đến 5 mm.
- Bốn lỗ ngoài có tâm (3,60; 4,00), (161,40; 4,00), (3,60; 45,00), (161,40; 45,00) mm.
- Khoảng tâm ngoài: 157,80 × 41,00 mm.
- Mặt cắt thấp Z=1,2 mm cho thấy lỗ xuyên Ø2,70 mm.
- Mặt cắt Z=3 mm cho thấy hốc đầu vít khoảng Ø5,22–5,25 mm. **Hốc này không phải đường kính lỗ xuyên.**
- Ba lỗ giữa: (76,178; 37,50), Ø2,00 mm; (103,178; 26,50), Ø2,50 mm; (103,178; 48,50), Ø2,50 mm.

### LCD Driver Mount

Mặt cắt chân Z=−14 mm: ba lỗ Ø2,50 mm có tâm (39,00; 34,50), (11,00; 23,00), (11,00; 45,50) mm.

So sánh bộ ba lỗ chân và bộ ba lỗ giữa nắp:

| Khoảng tâm | Top Cover | LCD Driver Mount |
|---|---:|---:|
| Cạnh gần thẳng hàng Y | 22,000 mm | 22,500 mm |
| Hai cạnh còn lại | 29,155 / 29,155 mm | 30,270 / 30,083 mm |

Đã thử cả 6 cách ghép bộ ba và phép khớp cứng phẳng tối ưu. Trường hợp tốt nhất có RMS lệch tâm 0,518 mm; sai lệch tâm lớn nhất 0,670 mm. Khoảng cách giữa tâm là bất biến khi di chuyển/quay, nên chỉ đổi gốc tọa độ không xóa được khác biệt này. Nguyên nhân có thể là khác phiên bản STL hoặc thiết kế cho phép điều chỉnh; chưa xác minh được.

Hệ quả: không lấy hai bộ ba làm hai mặt ghép chính xác, không scale STL để ép khớp. Mặt adapter phải thiết kế theo datum được chọn trên cụm thật; nếu dùng rãnh điều chỉnh thì hướng, hành trình và diện tích đệm phải được tính sau khi xác định phép lắp.

## 3. Quy cách liên kết mới

| Hạng mục | Đề xuất tính toán | Mức chốt |
|---|---|---|
| Ren | M2×0,4 | Theo yêu cầu người dùng |
| Lỗ xuyên nhựa | Ø2,40 mm **sau gia công/hiệu chỉnh in** | Mục tiêu lắp, cần coupon thử |
| Lỗ Ø2,00 trên STL nắp | Không coi là lỗ thoáng M2 | Phải chọn phương án giao tiếp riêng |
| Đai ốc | M2 Nyloc, AF 4 mm, cao tổng 2,8 mm | Phải đúng mã mua thực tế |
| Hốc giữ đai ốc thử | AF 4,3 mm, sâu 3,1 mm | Chỉ là kích thước coupon FDM, chưa chốt |
| Đệm dưới đai ốc | M2: ID 2,2; OD 5; dày 0,3 mm | Theo loại DIN 125A đã tra |
| Đệm tiếp xúc PCB | Cách điện; giả thiết dày 0,5 mm | Chọn mã, đo và kiểm tra vùng trống PCB |
| Mặt đỡ quanh lỗ mới | Bề rộng pad tối thiểu dự kiến 10 mm | Cần kiểm tra đủ chỗ trên cụm thật |
| Đỡ PCB Pi | 4 vị trí, đệm/trụ cách điện và vít M2 | Giữ nguyên lỗ PCB, không khoan bo |

Ø2,4 là đường kính lỗ thoáng, không phải đường kính ren cần in. Không in ren M2 chịu lực trực tiếp trong thành nhựa mỏng. Hốc đai ốc cần coupon vì sai số theo máy in/vật liệu.

PCB Pi 5 có bao 85 × 56 mm, pattern tâm 58 × 49 mm. Tọa độ danh nghĩa từ một góc PCB: (3,5; 3,5), (61,5; 3,5), (3,5; 52,5), (61,5; 52,5) mm. Hướng PCB thực tế phải xét cổng USB, HDMI, nguồn và đầu CSI; chưa chốt góc đó là trước/trái của kính.

## 4. Tính chiều dài vít giữ Pi

Phương án **vít xuyên trụ trơn**, không dùng cùng lúc với trụ ren:

| Lớp tính từ mặt dưới đầu vít | Dày giả thiết |
|---|---:|
| Đệm cách điện trên PCB | 0,5 mm |
| PCB | 1,6 mm |
| Trụ trơn cách điện | 6,0 mm |
| Pad khay cục bộ | 3,0 mm |
| Đệm dưới pad | 0,3 mm |
| Đai ốc Nyloc | 2,8 mm |
| Tổng tới hết đai ốc | **14,2 mm** |

Yêu cầu đầu vít vượt đai ốc ít nhất hai bước ren: 2×0,4 = 0,8 mm. Chiều dài cần ≥15,0 mm; lựa chọn sơ bộ **M2×16**, đo chiều dài dưới đầu vít. Đầu thừa danh nghĩa 1,8 mm.

Đai ốc + đệm + đầu vít nằm dưới mặt khay tổng cộng **4,9 mm**. Chừa thêm 3 mm so với linh kiện cao nhất của driver: khoảng cách từ đỉnh linh kiện driver tới mặt dưới khay phải **≥7,9 mm**, làm tròn mục tiêu 8 mm trước khi xét sai số và chuyển động cáp. Không đo từ mặt PCB trống.

Nếu pad dày hơn, dùng trụ ren, đổi PCB/đệm hoặc đổi đai ốc thì tính lại chiều dài; M2×16 không áp dụng tự động cho vít chân gá hay vít nắp.

## 5. Kiểm tra tải và độ võng sơ bộ

Các giá trị dưới đây là **giả thiết sàng lọc**, chưa phải khối lượng hoặc đặc tính vật liệu đã đo:

- Tổng cụm Pi + tản + gá + phần cáp mang theo: 0,15 kg.
- Gia tốc thiết kế sơ bộ: 3g, được coi là tổng hệ số tải quán tính, không cộng thêm 1g lần nữa.
- Lực kéo cáp quy ước: 5 N cùng hướng xấu nhất.
- Hệ số nhân tải bổ sung: 2.
- Cánh tay đòn 35 mm; hai hàng vít cách 35 mm; mỗi hàng hai vít.

F làm việc = 0,15×9,80665×3 + 5 = **9,413 N**.

F tính toán = 2×9,413 = **18,826 N**.

M tính toán = 18,826×35 = **658,91 N·mm = 0,659 N·m**.

Một vít chịu thành phần trực tiếp quy ước F/4 = 4,706 N và thành phần mômen quy ước M/(2×35) = 9,413 N. Cộng bảo thủ để sàng lọc: **14,119 N/vít**. Phân bố thật tùy hướng tải, độ cứng và hình học. Đây không phải mô hình phân bố preload hoặc phân tích FEA.

Với tiết diện kéo danh nghĩa ren M2 khoảng 2,07 mm², ứng suất kéo danh nghĩa quy ước là **6,82 MPa**. Chưa chọn cấp bền vít nên không công bố hệ số an toàn vít. Nhựa quanh pad, độ rão, hướng lớp in và khả năng kéo tuột tại Halo vẫn phải kiểm tra riêng. Diện tích chiếu d×t chỉ có ý nghĩa kiểm tra ép mặt với thành phần lực ngang, không chứng minh được sức chống kéo xuyên pad.

### Thanh đỡ khay

Mô hình hai thanh, mỗi thanh nhịp tựa đơn 70 mm, rộng 8 mm, tải tập trung giữa nhịp bằng F tính toán/2. Công thức δ=PL³/(48EI); I=bt³/12. E là giả thiết hiệu dụng và không được xem là datasheet PETG.

| Chiều cao tiết diện | E=600 MPa | E=1000 MPa | E=1500 MPa |
|---|---:|---:|---:|
| 3 mm | 6,23 mm | 3,74 mm | 2,49 mm |
| 4 mm | 2,63 mm | 1,58 mm | 1,05 mm |
| 5 mm | 1,35 mm | 0,81 mm | 0,54 mm |
| 6 mm | 0,78 mm | 0,47 mm | 0,31 mm |
| 8 mm | 0,33 mm | 0,20 mm | 0,13 mm |

Các số là độ võng ước tính, không bao gồm biến dạng chân, liên kết hay vặn xoắn toàn cụm. Mục tiêu sơ bộ 0,5 mm gợi ý cần tiết diện khoảng 8×8 mm trong trường hợp E=600 MPa. Có thể giảm chiều cao bằng nhịp ngắn hơn hoặc tăng gân, nhưng phải tính lại. Pad vít có thể giữ dày 3 mm cục bộ còn thanh/gân sâu 8 mm; nếu tăng pad thì phải đổi stack vít ở mục 4.

Chưa chốt vật liệu: PETG chỉ là ứng viên. Cần xác nhận máy in, hướng lớp, số thành và điều kiện nhiệt. Không suy ra bền từ tỷ lệ infill đơn lẻ.

## 6. Các dữ kiện cần có trước bản vẽ chi tiết

1. Bo driver đang dùng: dài/rộng, tâm và đường kính lỗ, chiều cao lớn nhất tính từ mặt lắp, đầu HDMI/FPC ở trạng thái cắm cáp.
2. Bộ tản/quạt Pi thực tế, chiều cao lắp hoàn chỉnh phía trên và linh kiện phía dưới PCB.
3. Khoảng hở tới khay LCD nghiêng, Head Press, dây đeo và đường cắm/rút microSD, USB-C, CSI.
4. Điểm chân gá được phép bắt, chiều dày chồng thực tế và chỗ đưa đai ốc/dụng cụ vào. Vít nguyên bản bắt Halo phải nhận dạng riêng.
5. Khối lượng cụm và vật liệu/hướng in để cập nhật mô hình tính.

Tài liệu tính không dùng để đặt chiều cao gá hoặc khoan lỗ trên bo. Khi có dữ kiện, phát hành bản vẽ có datum, tọa độ lỗ, dung sai, các hình chiếu, mặt cắt stack, BOM vít theo từng mối ghép và kết quả kiểm tra giao thoa toàn cụm.

## Nguồn và cách tái tạo

- [Triton assembly](https://gatlee21.github.io/TritonProject-Guide/mechanical.html): thứ tự và kiến trúc lắp.
- [Pi 5 mechanical drawing](https://pip-assets.raspberrypi.com/categories/892-raspberry-pi-5/documents/RP-008347-DS-1-raspberry-pi-5-mechanical-drawing.pdf): kích thước tham khảo PCB; tác giả yêu cầu đối chiếu bo thực tế trước chế tạo.
- [Pi Active Cooler mechanical drawing](https://pip-assets.raspberrypi.com/categories/993-raspberry-pi-active-cooler/documents/RP-008187-DS-1-raspberry-pi-active-cooler-mechanical-drawing.pdf?disposition=inline): chỉ dùng nếu đúng loại; chiều dày khối không tự đồng nghĩa chiều cao lắp trên PCB.
- [Accu M2 DIN985](https://www.accu.co.uk/hexagon-nylon-locking-nuts/7942-HNN-M2-A2): M2×0,4; AF 4; chiều cao tổng 2,8 mm.
- [RS washer datasheet](https://docs.rs-online.com/9567/A700000008814774.pdf): M2 ID 2,2; OD 5; dày 0,3 mm.
- Script `tools/calculate_pi5_m2_mount.py`: đọc các mặt cắt STL và tính; kết quả `pi5_m2_calculations_v04.json`.

Chạy tại thư mục dự án: `python Triton_Research/tools/calculate_pi5_m2_mount.py`.
