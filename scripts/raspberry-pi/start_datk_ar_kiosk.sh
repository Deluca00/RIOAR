#!/usr/bin/env bash
# Launch the Digital Twin UI after the Raspberry Pi Wayland session is ready.
set -euo pipefail

export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
export WAYLAND_DISPLAY="${WAYLAND_DISPLAY:-wayland-0}"

# Labwc and the HDMI-to-MIPI bridge need a short settling period after login.
sleep 10

# Do not open a second kiosk window if the session restarts this entry.
if pgrep -u "$(id -u)" -f 'chromium.*127\.0\.0\.1:8000' >/dev/null; then
  exit 0
fi

exec /usr/bin/chromium \
  --ozone-platform=wayland \
  --kiosk \
  --start-fullscreen \
  --no-first-run \
  --disable-session-crashed-bubble \
  http://127.0.0.1:8000/
