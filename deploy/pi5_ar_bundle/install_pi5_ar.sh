#!/usr/bin/env bash
# DATK 2027 - Pi 5 + Triton 6" 2K AR Glasses + OV5647 CSI All-in-One Installer
# Tested on Raspberry Pi 5 (Debian Bookworm/Trixie 64-bit, kernel 6.12+)
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Vui long chay bang sudo: sudo bash $0 [target_user] [sync_server_url]"
  exit 1
fi

BUNDLE_DIR="$(cd "$(dirname "$0")" && pwd)"
FILES_DIR="${BUNDLE_DIR}/files"
TARGET_USER="${1:-${SUDO_USER:-autobin}}"
SYNC_SERVER="${2:-http://192.168.137.1:8000}"
HOME_DIR="$(eval echo "~${TARGET_USER}")"

if [ ! -d "${HOME_DIR}" ]; then
  echo "Khong tim thay thu muc home cho user ${TARGET_USER}: ${HOME_DIR}"
  exit 1
fi

echo "=== [1/8] Cai dat goi he thong can thiet ==="
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ffmpeg v4l-utils grim kanshi git build-essential bc "linux-headers-$(uname -r)" rpicam-apps || \
  apt-get install -y ffmpeg v4l-utils grim kanshi git build-essential bc raspberrypi-kernel-headers rpicam-apps

if ! command -v chromium >/dev/null 2>&1 && ! command -v chromium-browser >/dev/null 2>&1; then
  apt-get install -y chromium || apt-get install -y chromium-browser
fi

echo "=== [2/8] Bien dich & cai dat v4l2loopback (/dev/video10) ==="
rm -rf /tmp/v4l2loopback_build
git clone --depth 1 https://github.com/umlaeute/v4l2loopback.git /tmp/v4l2loopback_build
make -C /tmp/v4l2loopback_build KERNELRELEASE="$(uname -r)"
make -C /tmp/v4l2loopback_build KERNELRELEASE="$(uname -r)" install
depmod -a "$(uname -r)"
rm -rf /tmp/v4l2loopback_build

cp -f "${FILES_DIR}/modules-load_v4l2loopback.conf" /etc/modules-load.d/v4l2loopback.conf
cp -f "${FILES_DIR}/modprobe_v4l2loopback.conf" /etc/modprobe.d/v4l2loopback.conf
modprobe -r v4l2loopback 2>/dev/null || true
modprobe v4l2loopback devices=1 video_nr=10 card_label="Pi5_CSI_OV5647" exclusive_caps=1

echo "=== [3/8] Cai dat EDID firmware Triton 2K@50Hz & initramfs ==="
mkdir -p /lib/firmware/edid
cp -f "${FILES_DIR}/dst_hxxs_qhd.bin" /lib/firmware/edid/dst_hxxs_qhd.bin
chmod 644 /lib/firmware/edid/dst_hxxs_qhd.bin
cp -f "${FILES_DIR}/edid" /etc/initramfs-tools/hooks/edid
chmod +x /etc/initramfs-tools/hooks/edid
update-initramfs -u

echo "=== [4/8] Cau hinh /boot/firmware/config.txt & cmdline.txt ==="
python3 - << 'PY'
import os

cfg_path = "/boot/firmware/config.txt"
if os.path.exists(cfg_path):
    if not os.path.exists(cfg_path + ".bak_pre_datk"):
        with open(cfg_path, "rb") as src, open(cfg_path + ".bak_pre_datk", "wb") as dst:
            dst.write(src.read())
    lines = open(cfg_path, encoding="utf-8").read().splitlines()
    out = []
    for line in lines:
        s = line.strip()
        if s == "arm_boost=1":
            out.append("# arm_boost=1  # disabled for CPU3 stability")
        elif s == "dtoverlay=w1-gpio":
            out.append("# dtoverlay=w1-gpio  # disabled: unused 1-wire polling")
        elif s in ("#dtparam=i2c_arm=on", "dtparam=i2c_arm=on"):
            continue
        elif s.startswith(("arm_freq=", "over_voltage_delta=", "usb_max_current_enable=")):
            continue
        else:
            out.append(line)
    out.extend([
        "",
        "# DATK 2027 Pi 5 stability, MPU-6050 I2C & USB display power",
        "dtparam=i2c_arm=on",
        "arm_freq=2200",
        "over_voltage_delta=25000",
        "usb_max_current_enable=1",
    ])
    tmp = cfg_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, cfg_path)

cmd_path = "/boot/firmware/cmdline.txt"
if os.path.exists(cmd_path):
    if not os.path.exists(cmd_path + ".bak_pre_datk"):
        with open(cmd_path, "rb") as src, open(cmd_path + ".bak_pre_datk", "wb") as dst:
            dst.write(src.read())
    tokens = [t for t in open(cmd_path, encoding="utf-8").read().strip().split()
              if not t.startswith(("drm.edid_firmware=", "video=HDMI-A-"))]
    tokens.append("drm.edid_firmware=HDMI-A-1:edid/dst_hxxs_qhd.bin")
    tmp = cmd_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(" ".join(tokens) + "\n")
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, cmd_path)

os.sync()
PY

echo "=== [5/8] Cau hinh journald persistent (50MB) & Wi-Fi power_save=off ==="
mkdir -p /var/log/journal
python3 - << 'PY'
p = "/etc/systemd/journald.conf"
lines = open(p, encoding="utf-8").read().splitlines()
out = [l for l in lines if not l.strip().startswith(("Storage=", "SystemMaxUse="))]
out.append("Storage=persistent")
out.append("SystemMaxUse=50M")
open(p, "w", encoding="utf-8").write("\n".join(out) + "\n")
PY
systemctl restart systemd-journald || true

mkdir -p /etc/NetworkManager/conf.d
cp -f "${FILES_DIR}/default-wifi-powersave-on.conf" /etc/NetworkManager/conf.d/default-wifi-powersave-on.conf

echo "=== [6/8] Cai dat ma nguon web AR & scripts he thong ==="
mkdir -p "${HOME_DIR}/datk_edge"
if [ -d "${BUNDLE_DIR}/app/public" ]; then
  cp -rf "${BUNDLE_DIR}/app/public" "${HOME_DIR}/datk_edge/"
fi
if [ -d "${BUNDLE_DIR}/app/devices" ]; then
  cp -rf "${BUNDLE_DIR}/app/devices" "${HOME_DIR}/datk_edge/"
fi

sed "s|/home/autobin|${HOME_DIR}|g" "${FILES_DIR}/datk_edge_server.py" > "${HOME_DIR}/datk_edge_server.py"
cp -f "${FILES_DIR}/imu_mpu6050.py" "${HOME_DIR}/imu_mpu6050.py"
cp -f "${FILES_DIR}/edge_sync_client.py" "${HOME_DIR}/edge_sync_client.py"

for s in start_ar_kiosk.sh start_datk_ar_kiosk.sh hdmi_boot_resync.sh; do
  sed "s|/home/autobin|${HOME_DIR}|g" "${FILES_DIR}/${s}" > "${HOME_DIR}/${s}"
  chmod +x "${HOME_DIR}/${s}"
done

# Support both Debian Trixie (/usr/bin/chromium) and Bookworm (/usr/lib/chromium/chromium)
CHROMIUM_BIN="$(command -v chromium || command -v chromium-browser || echo /usr/lib/chromium/chromium)"
if [ "${CHROMIUM_BIN}" != "/usr/lib/chromium/chromium" ]; then
  sed -i "s|/usr/lib/chromium/chromium|${CHROMIUM_BIN}|g" "${HOME_DIR}/start_ar_kiosk.sh" "${HOME_DIR}/start_datk_ar_kiosk.sh"
fi

cp -f "${FILES_DIR}/datk_csi_cam.sh" /usr/local/bin/datk_csi_cam.sh
chmod +x /usr/local/bin/datk_csi_cam.sh

echo "=== [7/8] Cau hinh Wayland (kanshi, labwc, wf-panel, autostart) ==="
mkdir -p "${HOME_DIR}/.config/kanshi" "${HOME_DIR}/.config/labwc" "${HOME_DIR}/.config/autostart"
cp -f "${FILES_DIR}/kanshi_config" "${HOME_DIR}/.config/kanshi/config"
cp -f "${FILES_DIR}/wf-panel-pi.ini" "${HOME_DIR}/.config/wf-panel-pi.ini"
sed "s|/home/autobin|${HOME_DIR}|g" "${FILES_DIR}/datk-ar-kiosk.desktop" > "${HOME_DIR}/.config/autostart/datk-ar-kiosk.desktop"
sed "s|/home/autobin|${HOME_DIR}|g" "${FILES_DIR}/hdmi-resync.desktop" > "${HOME_DIR}/.config/autostart/hdmi-resync.desktop"

if [ -f "${HOME_DIR}/.config/labwc/rc.xml" ]; then
  if ! grep -q 'top="580"' "${HOME_DIR}/.config/labwc/rc.xml"; then
    python3 - "${HOME_DIR}/.config/labwc/rc.xml" << 'PY'
import sys
p = sys.argv[1]
txt = open(p, encoding="utf-8").read()
if "</openbox_config>" in txt and "<margin " not in txt:
    txt = txt.replace("</openbox_config>", '  <margin top="580" bottom="0" left="0" right="0" />\n</openbox_config>')
    open(p, "w", encoding="utf-8").write(txt)
PY
  fi
else
  cp -f "${FILES_DIR}/labwc_rc.xml" "${HOME_DIR}/.config/labwc/rc.xml"
fi

chown -R "${TARGET_USER}:${TARGET_USER}" "${HOME_DIR}/datk_edge" "${HOME_DIR}/.config" \
  "${HOME_DIR}/datk_edge_server.py" "${HOME_DIR}/imu_mpu6050.py" "${HOME_DIR}/edge_sync_client.py" \
  "${HOME_DIR}/start_ar_kiosk.sh" "${HOME_DIR}/start_datk_ar_kiosk.sh" "${HOME_DIR}/hdmi_boot_resync.sh"

echo "=== [8/8] Dang ky & bat systemd services ==="
cp -f "${FILES_DIR}/datk-csi-cam.service" /etc/systemd/system/datk-csi-cam.service
sed -e "s|User=autobin|User=${TARGET_USER}|g" -e "s|/home/autobin|${HOME_DIR}|g" \
  "${FILES_DIR}/datk-edge-web.service" > /etc/systemd/system/datk-edge-web.service
sed -e "s|User=autobin|User=${TARGET_USER}|g" -e "s|/home/autobin|${HOME_DIR}|g" \
  -e "s|http://192.168.137.1:8000|${SYNC_SERVER}|g" \
  "${FILES_DIR}/datk-edge-sync.service" > /etc/systemd/system/datk-edge-sync.service

systemctl daemon-reload
systemctl enable --now datk-csi-cam.service datk-edge-web.service datk-edge-sync.service

sync
echo "=== HOAN TAT CAI DAT! Hay reboot Pi 5 de ap dung config.txt, EDID & v4l2loopback ==="
