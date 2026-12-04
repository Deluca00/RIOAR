#!/usr/bin/env bash
set -euo pipefail

export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
export WAYLAND_DISPLAY="${WAYLAND_DISPLAY:-wayland-0}"

# Wait for labwc, kanshi, and hdmi_boot_resync.sh to finish kernel DRM + clock reset
for i in $(seq 1 22); do
  if grep -q "Done. Current wlr-randr:" /tmp/hdmi_resync.log 2>/dev/null; then
    break
  fi
  sleep 1
done
sleep 1

if pgrep -u "$(id -u)" -f 'chromium.*localhost:8000' >/dev/null; then
  exit 0
fi

CHROMIUM_BIN="$(command -v chromium || echo /usr/lib/chromium/chromium)"
exec "$CHROMIUM_BIN" \
  --disable-features=WebRtcPipeWireCamera,Translate \
  --enable-gpu-rasterization \
  --no-default-browser-check \
  --no-first-run \
  --use-angle=gles \
  --kiosk \
  --ozone-platform=wayland \
  --force-device-scale-factor=1.6 \
  --password-store=basic \
  --use-fake-ui-for-media-stream \
  --noerrdialogs \
  --disable-infobars \
  --disable-session-crashed-bubble \
  --remote-debugging-port=9222 \
  'http://localhost:8000/?cam=1&stereo=1&glasses=1&top=54&grid=1&imu=1&optics=wide' >/tmp/chromium_ar.log 2>&1
