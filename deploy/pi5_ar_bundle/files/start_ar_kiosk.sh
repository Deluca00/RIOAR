#!/usr/bin/env bash
killall -9 chromium 2>/dev/null || true
sleep 0.5
export WAYLAND_DISPLAY=wayland-0
export XDG_RUNTIME_DIR=/run/user/1000
CHROMIUM_BIN="$(command -v chromium || echo /usr/lib/chromium/chromium)"
exec setsid "$CHROMIUM_BIN" \
  --disable-features=WebRtcPipeWireCamera,Translate \
  --enable-gpu-rasterization \
  --no-default-browser-check \
  --use-angle=gles \
  --kiosk \
  --ozone-platform=wayland \
  --force-device-scale-factor=1.6 \
  --password-store=basic \
  --use-fake-ui-for-media-stream \
  --noerrdialogs \
  --disable-infobars \
  --remote-debugging-port=9222 \
  'http://localhost:8000/?cam=1&stereo=1&glasses=1&top=54&grid=1&imu=1&optics=wide' >/tmp/chromium_ar.log 2>&1 </dev/null &
