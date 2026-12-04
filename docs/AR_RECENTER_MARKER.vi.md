# Đặt lại hướng nhìn bằng tay phải và thử neo hướng bằng camera

Ngày: 01/12/2026. Bản này bổ sung thao tác tay phải và thử nghiệm theo dõi **góc xoay** bằng marker cố định. Chưa phải SLAM/6DoF hay neo chính xác mô hình lên máy công nghiệp.

## Thao tác

1. Bật camera và chế độ menu vòng tay. Tay trái vẫn dành cho menu.
2. Đóng menu trái, hạ tay trái khỏi vùng camera. Xòe tay phải, giữ khoảng 0,55 giây để biểu tượng ↻ chuyển sang màu vàng.
3. Xoay cổ tay trong mặt phẳng ảnh khoảng 55 độ, giữ góc đó ít nhất 0,16 giây. Không cần lật sang mu bàn tay.
4. Giao diện về góc trước mặt. Thả/hạ tay ít nhất 0,35 giây trước lần tiếp theo; khóa lặp ít nhất 1,2 giây.

Không kích hoạt khi menu trái đang mở, có tay trái trong ảnh, đang cầm part, đang scan, camera đang chuyển cảnh hoặc đang dùng chuột. Khi mất tracking trên 300 ms, bắt đầu xác nhận lại. Cần handedness Right tin cậy >=0,75 theo cùng quy ước tay đang dùng trong menu. Cần kiểm tra lại nhãn Left/Right trên camera thực tế nếu nguồn bị lật.

Ở chế độ thường, reset trả camera ảo về góc mặc định của thiết bị; không đo được hướng đầu thật. Ở chế độ neo marker, reset đồng thời lấy hướng kính đang đo được làm hướng chuẩn mới. Nếu mất marker thì từ chối đặt gốc và hiện CẦN THẤY MARKER.

## Thử neo hướng không có MPU

- Mở `public/marker-0.svg`, in giữ viền trắng (ô đen ngoài 100 mm khi in đúng tỉ lệ) hoặc hiển thị trên màn hình khác cố định. Đây là marker ID0 **dictionary ArUco gốc của js-aruco**, không phải bất kỳ QR/DICT_4X4_50 nào.
- Bật **CÔNG CỤ → NEO HƯỚNG**, có ở dock và menu vòng tay trái.
- Đưa marker vào camera, giữ cố định marker rồi quay đầu nhẹ. Phần mềm cập nhật quaternion của camera Three.js; giữ nguyên vị trí mắt ảo.
- Dùng tay phải đặt lại gốc khi vẫn thấy marker. Quay ra ngoài marker sẽ báo mất theo dõi, giữ góc cuối; trở lại marker sẽ tiếp tục.
- Chế độ mặc định tắt và không lưu qua reboot, vì chưa hiệu chuẩn camera/quang học.

Nhận diện chạy trong Worker ở ảnh rộng 320 px, cách lần gửi tối thiểu 150 ms, một yêu cầu đang xử lý tại một thời điểm. Camera/MediaPipe dùng luồng hình hiện tại, không mở thêm thiết bị CSI. Thư viện lưu cục bộ nên không cần CDN khi chạy. Góc ước tính bằng POSIT; lọc sai số reprojection <4 px, không nhận pose quá 500 ms. Tiêu cự đang giả định bằng chiều rộng ảnh; chưa bù méo ống kính, chưa hiệu chuẩn vùng crop và quan hệ camera–mắt. Vì vậy đây là thử nghiệm hướng nhìn, không chứng minh độ chính xác AR không gian.

## Kiểm tra và phần còn lại

`node tests/recenter.mjs`: kiểm tra tay trái không reset, giữ–xoay–xác nhận, chống lặp, mất tracking, khóa theo tương tác; trình duyệt đọc ảnh SVG thật qua Worker, lấy pose hữu hạn, reset camera và từ chối reset khi marker chưa được thấy.

`node tests/palm-menu.mjs`: hồi quy menu trái, hai mắt, đóng/mở, tương tác và desktop. `node tests/pipeline.mjs`: hồi quy cảnh, chọn/cầm part, thư viện và các thao tác sẵn có.

Để đạt mục tiêu nhìn quanh 360°: cần SLAM hoặc mạng marker có chung hệ tọa độ, cộng hiệu chuẩn/quản lý mất tracking. Thử nghiệm hiện tại không tái tạo vị trí 3D khi đi lại và không nhìn xuyên sau lưng marker. Muốn neo cả bảng HUD cần đưa bảng vào hệ tọa độ không gian; các panel DOM hiện tại vẫn là HUD theo màn hình.

Nguồn thư viện: https://github.com/jcmellado/js-aruco — bốn file cv.js, aruco.js, svd.js, posit1.js trong public/vendor/aruco, giữ nguyên MIT license ở đầu mỗi file. Hướng dẫn: https://github.com/jcmellado/js-aruco#3d-pose-estimation .
