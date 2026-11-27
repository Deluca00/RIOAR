# Tóm tắt hệ thống AR CAD Digital Twin

Ứng dụng là một trình xem CAD 3D theo phong cách AR. Mỗi thiết bị được nạp từ thư viện, hiển thị bằng Three.js và có thể thao tác bằng chuột, cảm ứng hoặc cử chỉ bàn tay qua camera.

## Các chức năng đã có

- Nạp nhiều thiết bị từ thư viện CAD mà không cần sửa mã nguồn ứng dụng.
- Hiển thị STL theo từng linh kiện; di chuột vào linh kiện để làm sáng, bấm để xem chi tiết.
- Phóng to, thu nhỏ, xoay, kéo di chuyển góc nhìn và đưa camera về góc mặc định.
- Tách lớp thiết bị (**Exploded View**) rồi lắp lại về vị trí ban đầu.
- Hiệu ứng quét mô hình từ dưới lên khi nạp thiết bị.
- Chế độ **X-RAY**: vỏ trong mờ cyan, có đường viền hologram để quan sát phần bên trong.
- Bảng thông tin kỹ thuật của linh kiện: tên, mã, vật liệu, vai trò, khối lượng và kích thước.
- Chọn linh kiện rồi cô lập nó để xem, xoay, zoom và đặt lại riêng từng part.
- Điều khiển bằng tay: trỏ tay làm con trỏ, chạm ngón cái với ngón trỏ để click, chụm để cầm/kéo part, vút tay để xoay, dùng hai tay để zoom và xoay cổ tay để xoay đối tượng.

## Thư viện thiết bị

Danh sách thiết bị được lưu trong [`index.json`](index.json). Mỗi thiết bị là một thư mục riêng:

```text
public/library/
├── index.json
├── robot-arm-4dof/
│   ├── manifest.json
│   ├── thumbnail.svg
│   └── parts/
└── ten-thiet-bi-moi/
    ├── manifest.json
    ├── thumbnail.png
    └── parts/
```

`manifest.json` mô tả tên thiết bị, ảnh đại diện, đơn vị đo, metadata và đường dẫn STL của từng part. Khi mở **THƯ VIỆN** trong ứng dụng, người dùng có thể tìm kiếm, lọc và chuyển sang thiết bị khác.

## Thêm model bằng file ZIP

1. Khởi động hoặc **restart** server để nhận API import mới.
2. Trong ứng dụng, mở **THƯ VIỆN**.
3. Nhập tên model nếu cần.
4. Kéo-thả file `.zip` vào vùng **KÉO ZIP CAD VÀO ĐÂY**, hoặc bấm vùng đó để chọn file.

Hệ thống tự kiểm tra ZIP, tạo thư mục thiết bị mới, sinh `manifest.json`, đăng ký vào `index.json` và tự nạp model vừa nhập.

| Nội dung ZIP | Cách hệ thống xử lý |
| --- | --- |
| Có `.STEP` hoặc `.STP` | Ưu tiên assembly STEP lớn nhất để giữ vị trí lắp ráp của từng linh kiện, sau đó xuất các STL nhị phân. |
| Chỉ có `.STL` | Sao chép từng STL vào thư viện và tạo metadata mặc định. |
| Chỉ có `.SLDASM`/`.SLDPRT` | Cần xuất sang STEP/STP hoặc STL trước khi nhập. |

Giới hạn: ZIP tải lên tối đa **250 MB**; tổng dữ liệu sau giải nén tối đa **500 MB**. ZIP có đường dẫn không an toàn hoặc symbolic link sẽ bị từ chối.

## Nhập STEP bằng dòng lệnh

Dùng khi muốn chủ động đặt mã thiết bị hoặc nhập file CAD ngoài giao diện:

```powershell
.\.venv\Scripts\python.exe scripts\import_step_to_library.py `
  "duong-dan\assembly.STEP" `
  --id my-device --name "Tên thiết bị" `
  --category "Robot" --thumbnail "duong-dan\thumbnail.png"
```

Thêm `--replace` khi muốn tạo lại một thiết bị đã có cùng `id`.

## Các file chính

| File | Vai trò |
| --- | --- |
| [`../app.js`](../app.js) | Three.js viewer, thư viện, tương tác part, X-RAY và điều khiển giao diện. |
| [`../../server.py`](../../server.py) | Static server và API nhận ZIP. |
| [`../../scripts/import_step_to_library.py`](../../scripts/import_step_to_library.py) | Chuyển assembly STEP thành device trong thư viện. |
| [`../../scripts/import_zip_to_library.py`](../../scripts/import_zip_to_library.py) | Kiểm tra và nhập ZIP chứa STEP/STP/STL. |
| [`device-template/manifest.template.json`](device-template/manifest.template.json) | Mẫu manifest để tạo thiết bị thủ công. |
