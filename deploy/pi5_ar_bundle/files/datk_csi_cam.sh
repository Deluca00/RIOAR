#!/usr/bin/env bash
set -e
# OV5647 120-deg wide lens center-mounted on Triton AR glasses:
# Hardware ISP center crop --roi 0.12,0.12,0.76,0.76 (76% center -> ~82x62 deg rectilinear FOV)
# Balances natural AR FOV with wide enough hand-tracking capture area.
exec /bin/bash -c 'rpicam-vid -t 0 --width 640 --height 480 --framerate 25 --roi 0.12,0.12,0.76,0.76 --codec yuv420 --nopreview -o - | ffmpeg -hide_banner -loglevel warning -f rawvideo -pix_fmt yuv420p -s 640x480 -r 25 -i - -f v4l2 -pix_fmt yuv420p /dev/video10'
