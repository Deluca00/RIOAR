# Nguồn tham chiếu chính — Triton / AR donor

## Triton Mechanical Assembly Guide — nguồn gốc

- URL: <https://gatlee21.github.io/TritonProject-Guide/mechanical.html>
- Tác giả/dự án: Graham Atlee, The Triton Project.
- Vai trò: **nguồn chính** cho cấu tạo cơ khí, BOM và tháo/lắp reflector của Triton.

## Các dữ kiện sẽ dùng trong đề tài

1. Triton có 24 chi tiết mô-đun, trong đó 17 chi tiết in 3D.
2. Ba phần thương mại chính là LCD, head strap và optical reflector.
3. Màn hình gốc: LCD 6 inch, 1440(RGB) × 2560, 60 Hz, kèm driver phù hợp.
4. Reflector không tự thiết kế; được tháo từ kính donor “Intelligent AR Glasses 3D”.
5. Quy trình donor: tháo ốc → tách hai vỏ → tháo optics bracket → tháo Lens Attacher → lấy hai reflector.
6. Quy trình tích hợp Triton: ghép hai chi tiết Lens Attacher vào lỗ phía trên reflector, lắp reflector vào Halo và bắt ốc.
7. Optical architecture được gọi là **free-space combiner**.

### Mã màn hình gốc đã đối chiếu

- Link BOM của Triton dẫn tới AliExpress item `33017161000`.
- Listing lịch sử của item này ghi panel **LS060R1SX01**, sau đó có revision **LS060R1SX02**.
- Panel: 6 inch, 1440 × 2560, giao tiếp **MIPI**; kit bán kèm board chuyển **HDMI-to-MIPI** cho VR DIY.
- Bắt buộc chọn board/firmware hỗ trợ **60 Hz** như hướng dẫn Triton; không mua panel rời nếu chưa có board driver tương thích.
- Nguồn lưu trữ listing: <https://www.pricearchive.org/aliexpress.com/item/33017161000>
- Alternative listing supplied by user: AliExpress item `33021847942` — also indexed as **LS060R1SX01, 6 inch, 1440 × 2560, MIPI, HDMI-to-MIPI driver board**. This is a valid 6-inch alternative, not the 5.5-inch LS055 series. Source: <https://www.pricearchive.org/aliexpress.com/item/33021847942>

## Áp dụng cho Digital Twin công nghiệp

Tài liệu này là căn cứ để thiết kế adapter giữ reflector donor HRBOX2/Smart AR. Adapter phải thay thế hoặc chỉnh phần tiếp xúc của Lens Attacher; không được giả định reflector khác SKU gắn thẳng vừa Triton.

## Các nguồn liên quan

- Bài phát triển prototype: <https://gatlee.medium.com/the-long-winding-road-of-building-an-ar-headset-pt-1-9d70656fe7ba>
- Source CAD/STL: <https://github.com/gatlee21/TritonProject>
- WisorXR optics: <https://wisorxr.com/docs/hardware/optics/>
- WisorXR Triton attribution: <https://wisorxr.com/docs/licensing-third-parties/>
