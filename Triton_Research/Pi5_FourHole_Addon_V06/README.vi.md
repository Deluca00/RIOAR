# V06 — gá thêm trên bốn lỗ ngoài Top Cover Triton

Thiết kế theo ý tưởng người dùng: giữ toàn bộ part cũ, dùng bốn lỗ ngoài của nắp, thêm bốn bàn chân và chân nghiêng đỡ sàn Pi ở giữa; mở cửa để dây từ Pi xuống driver, có vách thấp dẫn dây. Đây là mô hình CAD mẫu thử, không phải ảnh AI.

## Các file

- `V06_four_hole_addon_design.png`: phối cảnh gá trên nắp gốc, bao PCB Pi, mặt bằng, mặt bên.
- `V06_four_hole_addon_design.svg`: bản vector.
- `triton_pi5_four_hole_addon_V06_PROTOTYPE.stl`: **chỉ part bổ sung**, không gồm nắp cũ hoặc PCB Pi.
- `four_hole_addon_parametric.scad`: nguồn chỉnh chiều cao H, lỗ và vách bằng OpenSCAD; chưa biên dịch bằng OpenSCAD tại môi trường này. STL được tạo bằng script Python/manifold.
- `parameters_and_checks.json`: số đo, thông số và kiểm tra hình học.
- `assembly_reference_V06.glb`: cụm tham khảo nắp gốc + part mới + bao PCB, nếu có; không phải toàn bộ headset.

## Kích thước mẫu

Tất cả mm. Gốc tọa độ XY giữ theo `Top Cover.stl`; Z0 của part mới là mặt tiếp xúc trên nắp cũ (Z5 của STL nắp gốc).

| Hạng mục | Giá trị mẫu |
|---|---:|
| Tâm chân trái trước/sau | (3,60;4,00) / (3,60;45,00) |
| Tâm chân phải trước/sau | (161,40;4,00) / (161,40;45,00) |
| Khoảng tâm bốn chân | 157,80 × 41,00 |
| Lỗ xuyên mới ở chân | Ø2,40 cho vít M2, cần thử sai số in |
| Lỗ xuyên nguyên bản | Ø2,70; hốc đầu vít khoảng Ø5,2 |
| Bàn chân | 17,4 × 10 × 3 |
| Sàn Pi | 95 × 78; dày 3, vùng mở thoáng |
| Đáy sàn so với mặt nắp H | 35, chỉ là chiều cao mẫu |
| Hai thanh/gân chịu lực | Rộng 8, tổng sâu 10 gồm sàn; đáy gân Z28 |
| Bốn lỗ Pi | Tâm 58 × 49, Ø2,40 |
| Bốn trụ Pi | Cao 6, OD6, lỗ xuyên |
| Cửa dây phía cạnh Y cao | Mở 26 × 14 |
| Vách dẫn | Dày 2, cao 8 trên sàn |

Chưa gán cạnh Y cao là trước/sau của người đeo: phải kiểm tra phép lắp nắp trong cả cụm và hướng cổng Pi trước khi chốt vị trí cửa dây.

## Cách bắt vào cụm có sẵn

Part mới chồng lên nắp cũ và trùng bốn lỗ ngoài. Việc này không yêu cầu in lại hay khoan nắp cũ. Tuy nhiên vít M2 xuyên nắp chưa đảm bảo bắt được vào Halo: cần xác định vít/ren nguyên bản và khả năng đặt đai ốc ở mặt dưới.

Chỉ dùng M2 xuyên + đai ốc nếu có chỗ tiếp cận, đủ mặt tựa và không chạm phần khác. Nếu phải giữ ren nguyên bản thì vít thay dài hơn phải cùng chuẩn ren, và lỗ của part mới phải phù hợp vít đó. Không ép vít M2 vào một lỗ ren khác. Không lấy chiều dài vít giữ Pi làm chiều dài vít chân.

Bốn trụ Pi được tích hợp vào sàn và khoan xuyên. M2×16 là ứng viên cho stack: đệm cách điện 0,5 + PCB 1,6 + trụ 6 + sàn 3 + đệm 0,3 + Nyloc 2,8 =14,2; đầu vít thừa 1,8. Cần đo bo/đệm/đai ốc thật và kiểm tra vùng linh kiện quanh trụ.

## Kiểm tra đã làm và chưa làm

Đã kiểm tra mesh kín, một khối liên thông và bốn lỗ chân thông. Tâm lỗ lấy ở mặt cắt phần xuyên Z1,2 của nắp, tránh nhầm với hốc đầu vít Z3.

Chiều cao H35, kích thước cửa dây và trụ vẫn là mẫu. Đáy gân thấp hơn đáy sàn 7 mm; kiểm tra driver/FPC cả ở vùng gân và đầu vít, không chỉ đo mặt sàn. Đầu vít Pi dự kiến nhô dưới sàn 4,9 mm. Khoảng hở yêu cầu phụ thuộc vị trí linh kiện/cáp thực tế.

Chưa kiểm tra toàn bộ Halo, khay LCD nghiêng, Head Press, dây đeo, đầu cáp, chiều dài vít chân hay độ bền/độ rão in. Cửa dây cần đo theo đầu cắm hoặc lắp cáp ngang qua cửa mở; bo mép cạnh dây khi chốt CAD.

Nhịp chịu lực hiệu dụng của mẫu khoảng 90 mm, khác giả thiết 70 mm ở bản tính V04. Với mô hình hai dầm tựa đơn rộng 8 × sâu 10, tải V04 tổng 18,826 N và giả thiết E600 MPa, độ võng dầm ước tính 0,357 mm. Con số này chỉ sàng lọc thanh thẳng, không bao gồm độ mềm chân nghiêng, độ rão hay liên kết nắp; không phải xác nhận khả năng chịu lực của gá.

STL giữ cạnh nguyên mẫu; cần đánh giá hướng in, support, bo góc chân/vách, coupon lỗ và lắp thử trước chế tạo cuối. Không in lại part gốc.
