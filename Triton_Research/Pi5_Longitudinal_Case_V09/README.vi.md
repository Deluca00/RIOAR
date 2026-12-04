# V09 — hộp Pi chạy dọc kính, chân bo và cửa microSD

Đã sửa CAD từ đúng file `Retro Pi Case - Bottom (IO Pins).3mf` người dùng cung cấp, theo yêu cầu xoay hộp dọc kính, mở cửa lấy thẻ nhớ và bo chân/thanh chéo. Đây là bản **thử lắp**. File nguồn và các bản V07/V08 được giữ nguyên.

## Cấu trúc

Hộp xoay −90° quanh trục Z, vẫn nằm ngang trên gá; chiều dài hộp chạy theo phương trước–sau kính. Không dựng đứng bo Pi. Cửa bên của mẫu Retro hướng sang phải (+X), cùng hướng cắm dây driver trong ảnh tham khảo. Đầu có khe microSD gốc hướng về phía trước (−Y) theo quy ước bản vẽ. Đây là hướng thiết kế; ảnh người dùng không cung cấp hệ tọa độ đo toàn cụm.

Bốn bàn chân bắt vào bốn lỗ ngoài nắp Triton. Hai hàng thanh chéo đỡ hai dầm ngang, rồi mới đỡ hộp Pi ở giữa. Giữ dầm ngang rộng để không kéo các thanh chéo vào sát bo driver khi hộp được xoay hẹp lại. Không cần in lại nắp cũ. Mô hình xuất là một chi tiết mới tích hợp hộp, dầm và chân.

## Kích thước

Đơn vị mm. Mốc Z0 là **mặt trên nắp Triton hiện tại**, không phải mặt bàn in hay mặt đáy STL nắp gốc.

| Hạng mục | Giá trị |
|---|---:|
| Bao hộp sau gia cường, ngang × dọc | 65 × 96,5 |
| Hộp gốc trước gia cường | 92,5 × 61 × 25 |
| Vật liệu tăng ra ngoài các thành phẳng | 2 |
| Lớp đáy tăng bên dưới vỏ gốc | 2 |
| Cao gầm dưới đáy/dầm ngang | Z35 |
| Đáy vỏ nguồn sau đặt lên lớp đỡ | Z37 |
| Mép cao nhất vỏ | Z62 |
| Dầm ngang | rộng theo Y10, cao Z35…39 |
| Bao ngang dầm đỡ trên | X34,25…130,75 |
| Bàn chân danh nghĩa | 17,4 × 10 × 3 |
| Bo góc bàn chân theo mặt bằng XY | R2 |
| Bo nối lõm chân–thanh chéo–dầm, trong mặt phẳng XZ | R3 |
| Bo góc lồi biên thanh trong mặt phẳng XZ | R1,2 |
| Lỗ chân mới | Ø2,4, lỗ thoáng cho đề xuất M2 |
| Tâm lỗ theo X × Y | 157,8 × 41 |
| Bao toàn part mới | 167,8 × 96,5 × 62 |

Tâm bốn lỗ: (3,6;4), (161,4;4), (3,6;45), (161,4;45). Hai hàng chân cách nhau 41. Các cung bo được dựng trong hình học thật, không chỉ tô trên ảnh. R3 là bo nối trong mặt cắt chịu lực XZ; không phải bo cầu R3 mọi cạnh 3D. Lòng hộp và trụ giữ bo kế thừa mẫu nguồn, không scale cả hộp.

## Cửa thẻ nhớ

Đã xác định khe gốc tại đầu vách có nan thông gió của mẫu 3MF: tâm Y30,5 trong hệ vỏ nguồn, rộng 13,5 (Y23,75…37,25). V09 mở rộng **đúng khe này**, không khoét một đầu khác tùy ý.

- Rộng cửa: 22.
- Cao tối đa tính từ gầm mới Z35 đến Z45: 10; góc cửa bo R2.
- Sâu vào 10 từ mép ngoài mới tại đầu hộp.
- Khoét xuyên lớp đáy gia cường, nên lớp đáy mới không che lối lấy thẻ.
- Giữ nguyên bốn trụ bắt bo. Kiểm tra giao với bốn vùng trụ: 0 mm³.

Cửa này là **cửa thao tác**, không phải kích thước của thẻ microSD. Vị trí dựa vào khe đã có trong file Retro. Cần đặt Pi 5 thật vào đế để chốt trùng khớp socket, khoảng nhô thẻ và khả năng dùng ngón tay. Pattern trụ 58 × 49 của đế nguồn không đủ để chứng minh mọi cửa cổng/tản nhiệt vừa Pi 5. Đã tham khảo [bản vẽ cơ khí chính thức Pi 5](https://datasheets.raspberrypi.com/rpi5/raspberry-pi-5-mechanical-drawing.pdf); tài liệu cũng yêu cầu đối chiếu bo thật do không thể hiện toàn bộ linh kiện.

## Kiểm tra đã thực hiện

- Boolean hợp nhất: một khối liên thông, mesh kín.
- Xuất và nhập lại cả STL lẫn 3MF: vẫn một khối kín; kích thước khớp trong 0,001 mm.
- Đầu dò trong lòng bốn lỗ Ø2,4: không có vật liệu bít.
- Đầu dò trong cửa SD, gồm cả phần xuyên đáy: thể tích cản 0 mm³.
- Dao cắt SD không giao vùng bao bốn trụ giữ bo.
- Vật liệu thêm trong hộp bảo vệ lòng đế nguồn: khoảng 0,001108 mm³, dưới ngưỡng sai số Boolean float32 0,002 mm³. Đây là kiểm tra vùng lòng chính, không chứng minh mọi mặt trong được giữ tuyệt đối.
- Đã xem ảnh phối cảnh hai hướng và bản vẽ kích thước tạo từ chính mesh xuất.

Số liệu đầy đủ và ma trận đặt hộp nằm trong `V09_dimensions_and_checks.json`.

## Những điểm còn phải thử lắp

1. Hộp dọc nhô 20,75 ở mỗi đầu so với bao Y0…55 của nắp. Cần đối chiếu tấm LCD nghiêng, phần tì trán và dây đeo. GLB chỉ chứa nắp + part mới, không phải toàn kính đã lắp có kiểm chứng giao thoa.
2. Gầm 35 là cao độ mặt dưới đáy/dầm. Thanh chéo vẫn nằm ở hai bên nên **không có nghĩa toàn vùng bên dưới là một hộp rỗng cao 35**. Chưa đo được thể tích chiếm chỗ của driver, vỏ đầu HDMI/nguồn và đường uốn dây từ ảnh.
3. Cửa HDMI/nguồn/USB và tản nhiệt Pi 5 còn phải đối chiếu bo thật. Thành tăng ngoài có thể làm đầu cắm bị thụt sâu hơn. Cửa bên kế thừa mẫu nguồn; không khẳng định đã kiểm chứng Pi 5 hoàn chỉnh.
4. Lớp đỡ đáy phủ hoạ tiết/lỗ bên dưới của mẫu gốc, ngoại trừ cửa SD vừa mở lại. Các khe bên còn theo nguồn. Chưa thử nhiệt và độ bền.
5. Lỗ mới Ø2,4 là lỗ thoáng; ren và chiều dài vít xuyên xuống bộ kính hiện tại phải đo trước khi chọn vít. Không tự suy ra ren cũ là M2 từ đường kính lỗ thoáng.

## File giao

- `triton_longitudinal_case_H35_V09_FITCHECK.3mf`: hình học chi tiết mới, đơn vị mm; mở trong slicer để thử lắp, chưa kèm profile in.
- `triton_longitudinal_case_H35_V09_FITCHECK.stl`: cùng hình học, STL quy ước mm.
- `V09_case_and_cover_assembly.glb`: xanh = chi tiết mới; xám = nắp cũ.
- `V09_3D_preview.png`: hai phối cảnh.
- `V09_dimensioned_design.png` / `.svg`: bản vẽ gồm bố trí từ trên, mặt cắt chân và chi tiết cửa SD.
- `V09_dimensions_and_checks.json`: thông số và kết quả kiểm tra xuất.

Tái tạo bằng Python có numpy, trimesh, manifold3d, matplotlib:

```powershell
python Triton_Research/tools/design_longitudinal_case_v09.py
```
