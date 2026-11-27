#!/usr/bin/env bash
exec >/tmp/hdmi_resync.log 2>&1
export WAYLAND_DISPLAY="${WAYLAND_DISPLAY:-wayland-0}"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"

echo "[$(date)] hdmi_boot_resync starting..."
for i in $(seq 1 20); do
  if wlr-randr 2>/dev/null | grep -q "^HDMI-A-1 "; then
    echo "[$(date)] HDMI-A-1 detected at attempt $i"
    break
  fi
  sudo -n /usr/local/bin/datk_hdmi_drm_reset.sh detect >/dev/null 2>&1 || true
  sleep 1
done

if ! wlr-randr 2>/dev/null | grep -q "^HDMI-A-1 "; then
  echo "[$(date)] HDMI-A-1 not connected, skipping."
  exit 0
fi

# Give labwc, kanshi, and the HDMI-to-MIPI bridge time to finish init
sleep 4

echo "[$(date)] Step 1: Kernel DRM HDMI-A-1 off (2.0s) -> detect"
sudo -n /usr/local/bin/datk_hdmi_drm_reset.sh reset || true
sleep 2.0

echo "[$(date)] Step 2: Mode clock kick 1080x1920@59.996Hz (1.2s)"
wlr-randr --output HDMI-A-1 --on --mode 1080x1920@59.995998 --transform flipped-270 --pos 0,0 || true
sleep 1.2

echo "[$(date)] Step 3: Native 1440x2560@49.992Hz flipped-270"
wlr-randr --output HDMI-A-1 --on --mode 1440x2560@49.992001 --transform flipped-270 --pos 0,0 || true
sleep 1.0

if ! wlr-randr 2>/dev/null | grep -A 12 "^HDMI-A-1 " | grep -q "1440x2560 px, 49.992.*current"; then
  echo "[$(date)] Re-applying 1440x2560@49.992001..."
  wlr-randr --output HDMI-A-1 --on --mode 1440x2560@49.992001 --transform flipped-270 --pos 0,0 || true
fi

echo "[$(date)] Done. Current wlr-randr:"
wlr-randr | grep -A 15 "^HDMI-A-1 "
