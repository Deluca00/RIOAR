# Gói triển khai trọn bộ AR Kính Triton 2K + Pi 5 lên thẻ nhớ 64GB mới

Thư mục này chứa toàn bộ cấu hình đã tinh chỉnh và kiểm chứng trên Pi 5, sẵn sàng cài lên thẻ nhớ **64GB** mới chỉ với **1 lệnh**.

## Bao gồm những gì?
1. **Giao diện Web AR & AI nhận diện tay Offline:** Toàn bộ `public/` (MediaPipe local WASM/model, quang học 2 mắt Triton `stereo-warp.js`, góc nhìn POV không đảo gương, pill & telemetry trạng thái Wi-Fi Online/Offline) + `devices/` + `datk_edge_server.py`.
2. **Camera CSI `ov5647` góc nhìn ~60°×45°:** Biên dịch `v4l2loopback` tự động theo kernel mới, script `/usr/local/bin/datk_csi_cam.sh` (`--roi 0.22,0.22,0.56,0.56`), service `datk-csi-cam.service` tạo `/dev/video10` (`Pi5_CSI_OV5647`).
3. **Màn hình kính Triton `1440×2560 @ 49.992 Hz`:** Firmware EDID sạch `dst_hxxs_qhd.bin`, nhúng vào `initramfs`, cấu hình `kanshi`, `labwc`, `wf-panel-pi.ini` và `hdmi_boot_resync.sh` cho cả 2 cổng HDMI.
4. **Độ ổn định Pi 5 & Tự mở Kiosk:** `arm_freq=2200`, `over_voltage_delta=25000`, `usb_max_current_enable=1`, tắt `w1-gpio`, tắt `wifi.powersave`, bật `journald` `Storage=persistent` (giới hạn 50MB), và tự bật Chromium AR Kiosk (`--password-store=basic`, `--disable-features=WebRtcPipeWireCamera`, `http://localhost:8000/?cam=1&stereo=1&glasses=1&top=48`).

---

## Cách cài lên thẻ nhớ 64GB mới

### Bước 1: Cài Raspberry Pi OS (64-bit Desktop) lên thẻ 64GB
- Dùng **Raspberry Pi Imager**:
  - Chọn thiết bị: **Raspberry Pi 5**
  - Chọn hệ điều hành: **Raspberry Pi OS (64-bit)** (Desktop, bản Bookworm hoặc Trixie đều chạy được)
  - Trong mục **OS Customisation**:
    - Đặt Username/Password riêng cho Pi 5 (ví dụ: `autobin` / `<YOUR_PI_PASSWORD>`)
    - Cấu hình sẵn Wi-Fi (`RIO_5G`) và **bật SSH**
    - Nếu dùng camera CSI, cắm sẵn cáp camera và cáp HDMI kính vào cổng `HDMI-A-1` (sát cổng USB-C) trước khi bật nguồn.

### Bước 2: Chạy 1 lệnh từ máy tính Windows để cài đặt toàn bộ
Khi Pi 5 khởi động xong vào Wi-Fi (xem IP của Pi mới, ví dụ `192.168.0.150`), mở PowerShell và chạy:

```powershell
cd E:\DATK_2027\deploy\pi5_ar_bundle
.\deploy_to_new_pi.ps1 -PiIp 192.168.0.150 -PiUser autobin -PiPassword <YOUR_PI_PASSWORD>
```

Script sẽ tự động:
1. Đóng gói `public/`, `devices/` mới nhất + toàn bộ cấu hình Pi 5.
2. Chép sang Pi 5 mới và chạy `install_pi5_ar.sh` (cài gói, build `v4l2loopback`, nạp EDID + initramfs, sửa `config.txt` & `cmdline.txt`, bật 3 services + autostart Kiosk).
3. Tự động `reboot` Pi 5 lần cuối — sau ~35 giây là kính tự lên giao diện AR hoàn chỉnh!
