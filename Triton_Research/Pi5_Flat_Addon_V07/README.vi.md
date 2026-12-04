# V07 — tấm trên phẳng, người dùng tự đo và khoét

Theo yêu cầu mới, bỏ toàn bộ lỗ Pi, trụ, khe thoáng, cửa/vách dây và gân dưới tấm của V06. Chỉ giữ bốn chân và bốn lỗ chân Ø2,4 theo pattern gốc 157,8 ×41 mm. Không sửa hoặc in lại part gốc.

## Chiều cao đã chọn

Người dùng trả lời “35mm độ cao là đc”. Bản V07 hiểu đây là **chiều cao gầm mong muốn**, không phải số đo khẳng định driver đã cắm dây cao 35 mm.

- H35 được đo từ mặt trên nắp cũ đến mặt dưới tấm phẳng mới.
- Tấm trên 95 ×68 ×6 mm; mặt trên cao 41 mm từ mặt nắp cũ.
- Không có gân hay trụ giữa nhô xuống trừ vào 35 mm gầm.
- Phần gầm giữa kiểm tra hình học không bị xâm lấn: X45,1…119,9; Y−6,4…61,4 mm. Các chân nghiêng vẫn chiếm vùng bên ngoài hộp giữa này.

## Điều kiện không cấn

`H >= Dmax + S + C`, trong đó:

- Dmax: chiều cao lớn nhất của driver + linh kiện + đầu cắm + dây đã đi đúng tuyến, đo từ mặt trên nắp cũ.
- S: phần vít/đai ốc hoặc gá mới nhô xuống dưới tấm sau khi người dùng khoan lắp.
- C: khe hở thiết kế.

Với H35 và S0, Dmax phải ≤30 mm để chừa C5 mm, hoặc ≤27 mm để chừa C8 mm. Nếu Dmax thực sự là 35 mm thì H35 không đủ khe hở; khi đó cần H40 trở lên cho C5 và phải cộng S.

Không khẳng định toàn bộ thiết bị không cấn khi chưa có Dmax và hệ tọa độ lắp hoàn chỉnh. Cần kiểm tra thêm chân nghiêng, khay LCD, Head Press, dây đeo và đường cắm/rút cáp. Tấm nắp STL cũ được giữ nguyên.

## Tại sao tấm dày 6 mm

Sàng lọc tấm nguyên chưa khoét bằng dầm tương đương rộng 68 mm, nhịp 90 mm, tải giữa 18,826 N (giữ giả thiết tải V04), E hiệu dụng giả thiết 600 MPa:

- I=bt³/12=1224 mm⁴.
- Độ võng xấp xỉ 0,389 mm.
- Ứng suất uốn danh nghĩa 1,038 MPa.

Đây không phải kiểm định độ bền toàn gá: chưa tính độ mềm chân/nắp, độ rão, nhiệt và tính dị hướng lớp in. Khoét tấm có thể thay đổi độ cứng; giữ phần chịu lực gần chân và tính lại nếu khoét rộng.

## File và kiểm tra

- `triton_flat_addon_V07_H35_PROTOTYPE.stl`: duy nhất part mới, mẫu H35.
- `V07_cover_and_flat_addon.glb`: cụm xem gồm nắp gốc và part mới, không phải toàn headset.
- `flat_addon_parametric.scad`: nguồn sửa H/T; chưa chạy OpenSCAD tại môi trường này.
- `V07_flat_plate_preview.png`: phối cảnh.
- `V07_flat_plate_design.png` và `.svg`: bản vẽ mặt bằng/mặt bên có điều kiện khe hở.
- `V07_dimensions_and_checks.json`: thông số và kiểm tra từ script.

STL được tạo bằng Python/trimesh/manifold. Đã kiểm tra mesh kín, chỉ một khối, tấm trên có một mặt cắt hình chữ nhật không có lỗ/khe và bốn trục lỗ chân thông. Chưa thử in và lắp vật lý. Vít bắt chân phải phù hợp ren hoặc giải pháp đai ốc của Halo hiện có; Ø2,4 trên gá mới không xác nhận ren Halo là M2. Chiều dài vít chân vẫn phải đo theo stack thật.

Chạy lại: `python Triton_Research/tools/design_flat_addon_v07.py --height 35`.
