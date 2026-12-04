# V08 — dùng Retro Pi Case Bottom trên gá Triton

## File nguồn và thay đổi

Đọc trực tiếp `../Pi5_Flat_Addon_V07/Retro Pi Case - Bottom (IO Pins).3mf`. 3MF khai báo đơn vị millimeter và chứa một object có build transform. Đã áp dụng build transform, đưa đáy về Z0 để đo; không sửa file nguồn.

Vỏ nguồn có bao 92,5 ×61 ×25 mm. Dùng hình học nguyên bản, không scale cả vỏ. Tăng 2 mm ra ngoài tại các thành theo phương X/Y bằng cách lấy dải da ngoài 0,4 mm rồi kéo dài về phía ngoài; phần biến đổi này không dịch trụ hay thu hẹp lòng trong. Kết quả bao 96,5 ×65 ×25 mm. Đây là tăng thành ngoài theo các mặt phẳng, không phải offset pháp tuyến 2 mm đồng đều cho mọi góc cong, vân và khe nhỏ.

Thêm tấm đỡ 2 mm **bên dưới** đáy nguyên bản và nối với bốn chân từ bản V07. Lớp này phủ các hoạ tiết/khe ở mặt đáy nguồn; phần âm chữ dưới đáy sâu khoảng 0,65 mm được lấp thêm 0,7 mm để không tạo túi rỗng kín trong khối. Phần lòng/trụ giữ bo phía trên không được chủ ý thay đổi. Cửa bên và các rãnh bên được giữ theo mẫu nguồn, kéo dài theo thành mới.

Nếu cần giữ lỗ thông khí hoặc hoạ tiết xuyên ở đáy, phải bổ sung lại chúng trước bản in cuối. V08 hiện ưu tiên lớp đỡ đáy liên tục.

## Kích thước lắp

Đơn vị mm; mốc Z0 là mặt trên Top Cover cũ:

| Hạng mục | Giá trị |
|---|---:|
| Gầm dưới lớp đỡ | 35 |
| Đáy gia cường ngoài thêm | 2 |
| Đáy hình học vỏ nguồn | Z37 |
| Mép cao nhất vỏ | Z62 |
| Bao đế sau gia cường | 96,5 ×65 |
| Tâm bốn lỗ chân Triton | 157,8 ×41 |
| Lỗ chân mới | Ø2,4, theo đề xuất M2 |
| Bề dày bàn chân | 3 |

Pattern trụ/bo nguồn đo được ở các vị trí danh nghĩa (28,5;6), (86,5;6), (28,5;55), (86,5;55), tương ứng 58 ×49 mm trong hệ vỏ đã chuẩn hóa. Không thay đổi các vị trí này.

Hướng bo được quyết định bởi đế nguồn. Pattern lỗ không chứng minh cửa USB/HDMI/nguồn/CSI và quạt/tản nhiệt vừa Pi 5. Đặc biệt thành dày thêm có thể khiến đầu cắm phải đi sâu hơn; cần đối chiếu bo và dây thật. Chưa có CAD linh kiện/bo Pi 5 để kiểm chứng cổng.

Gầm35 là số người dùng đã chọn, không phải chiều cao driver đã đo. Điều kiện không cấn: chiều cao driver + đầu cắm/dây + phần gá/vít nhô xuống + khe hở ≤35 mm; cần kiểm tra cả chân nghiêng, LCD và các part của toàn headset.

## Đầu ra

- `triton_retro_case_plus2_bridge_V08_PROTOTYPE.3mf`: part bổ sung tích hợp vỏ và bốn chân; đã áp dụng transform và chuẩn hóa, vị trí trên bàn in có thể khác nguồn.
- `triton_retro_case_plus2_bridge_V08_PROTOTYPE.stl`: cùng hình học, đơn vị quy ước mm.
- `V08_case_and_cover_assembly.glb`: part mới màu xanh trên Top Cover cũ màu xám; không gồm toàn headset.
- `V08_retro_case_bridge_preview.png`: phối cảnh.
- `V08_retro_case_bridge_design.png` / `.svg`: bản vẽ có kích thước.
- `V08_dimensions_and_checks.json`: kích thước, phương pháp và kết quả kiểm tra.
- Các STL có tên `REFERENCE` là bản đối chiếu, không phải file in cuối.

## Kiểm tra

STL kết quả kín và có một vỏ liên thông. Kiểm tra Boolean trong hộp bảo vệ lòng đế: X2,5…90; Y4,5…56,5; Z2,6…25,01 của vỏ nguồn. Thể tích vật liệu thêm trong hộp khoảng 0,000108 mm³, dưới ngưỡng sai số tính toán 0,001 mm³. Đây là kiểm tra hộp lòng chính, không phải phép chứng minh mọi chi tiết mặt trong/cửa cổng được giữ tuyệt đối ở mọi điểm.

Chưa thử in, độ bền, nhiệt, độ rão, toàn cụm headset hay ren/vít tại Halo. File là mẫu CAD xem xét. Các góc chân và vách nguồn giữ dạng mesh nguồn; cần chọn hướng in/support, thử dung sai lỗ và kiểm tra cáp trước khi chốt sản xuất.

Tái tạo: `python Triton_Research/tools/design_retro_case_addon_v08.py`.
