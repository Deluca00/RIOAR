#!/usr/bin/env bash
set -euo pipefail
# OV5647 120-deg wide lens center-mounted on Triton AR glasses:
# Hardware ISP center crop --roi 0.12,0.12,0.76,0.76 (76% center -> ~82x62 deg rectilinear FOV)
# Balances natural AR FOV with wide enough hand-tracking capture area.
# A second loopback makes the camera observable over LAN without competing
# with Chromium for the kiosk capture node.
if [[ ! -e /dev/video11 ]]; then
  v4l2loopback-ctl add -n "Pi5_CSI_Monitor" -o 4 -x 1 11
fi

exec /bin/bash -c 'rpicam-vid -t 0 --width 640 --height 480 --framerate 25 --rotation 180 --roi 0.12,0.12,0.76,0.76 --codec yuv420 --nopreview -o - | ffmpeg -hide_banner -loglevel warning -f rawvideo -pix_fmt yuv420p -s 640x480 -r 25 -i - -map 0:v -c:v rawvideo -f tee "[f=v4l2]/dev/video10|[f=v4l2]/dev/video11"'
