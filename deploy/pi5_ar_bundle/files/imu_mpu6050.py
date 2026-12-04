"""Real-time MPU-6050 6-axis IMU reader and Mahony AHRS tracker for DATK AR Glasses.

Provides:
- Auto-discovery of MPU-6050 (0x68 / 0x69) on Raspberry Pi I2C (/dev/i2c-1)
- ~125 Hz Mahony complementary quaternion filter with Earth-vertical (+Y) gravity lock
- Automatic startup and stationary gyro-bias calibration (ZUPT)
- Arbitrary physical mounting calibration (gravity level + upward-nod pitch axis + 90-deg yaw trim)
- Non-blocking snapshot JSON state + SSE stream consumption
"""

from __future__ import annotations

import json
import math
import os
import struct
import threading
import time
from pathlib import Path
from typing import Any

try:
    import smbus2  # type: ignore
except Exception:  # pragma: no cover - not present on desktop Windows
    smbus2 = None


MPU_REG_SMPLRT_DIV = 0x19
MPU_REG_CONFIG = 0x1A
MPU_REG_GYRO_CONFIG = 0x1B
MPU_REG_ACCEL_CONFIG = 0x1C
MPU_REG_ACCEL_XOUT_H = 0x3B
MPU_REG_PWR_MGMT_1 = 0x6B
MPU_REG_WHO_AM_I = 0x75

KNOWN_WHO_AM_I = {0x68, 0x69, 0x70, 0x71, 0x73}
GRAVITY_LSB_PER_G = 16384.0  # +-2g full scale
GYRO_LSB_PER_DPS = 65.5      # +-500 deg/s full scale
DEG2RAD = math.pi / 180.0
RAD2DEG = 180.0 / math.pi


def _v_norm(v: list[float]) -> list[float]:
    n = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if n < 1e-9:
        return [0.0, 0.0, 0.0]
    return [v[0] / n, v[1] / n, v[2] / n]


def _v_dot(a: list[float], b: list[float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _v_cross(a: list[float], b: list[float]) -> list[float]:
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]


def _mat_mul_vec(m: list[list[float]], v: list[float]) -> list[float]:
    return [
        m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
        m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
        m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
    ]


def _mat_mul(a: list[list[float]], b: list[list[float]]) -> list[list[float]]:
    out = [[0.0, 0.0, 0.0], [0.0, 0.0, 0.0], [0.0, 0.0, 0.0]]
    for i in range(3):
        for j in range(3):
            out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]
    return out


def _orthonormalize_y_up(y_raw: list[float], forward_hint: list[float], right_hint: list[float] | None = None) -> list[list[float]]:
    """Build a right-handed 3x3 rotation matrix R (head_vec = R * imu_vec).

    Rows of R are the head axes (+X right, +Y up, +Z back) expressed in IMU coordinates.
    """
    y_axis = _v_norm(y_raw)
    if _v_dot(y_axis, y_axis) < 0.5:
        y_axis = [0.0, 1.0, 0.0]

    if right_hint is not None:
        proj_r = [right_hint[i] - _v_dot(right_hint, y_axis) * y_axis[i] for i in range(3)]
        if math.sqrt(_v_dot(proj_r, proj_r)) > 1e-4:
            x_axis = _v_norm(proj_r)
            z_axis = _v_norm(_v_cross(x_axis, y_axis))
            x_axis = _v_norm(_v_cross(y_axis, z_axis))
            return [x_axis, y_axis, z_axis]

    # Pick a stable horizontal hint not collinear with y_axis.
    candidates = [forward_hint, [0.0, 0.0, -1.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]]
    z_back = [0.0, 0.0, 1.0]
    for cand in candidates:
        proj = [cand[i] - _v_dot(cand, y_axis) * y_axis[i] for i in range(3)]
        if math.sqrt(_v_dot(proj, proj)) > 0.15:
            # cand is forward (-Z_head), so +Z_head is -proj
            z_back = _v_norm([-proj[0], -proj[1], -proj[2]])
            break
    x_axis = _v_norm(_v_cross(y_axis, z_back))
    z_axis = _v_norm(_v_cross(x_axis, y_axis))
    return [x_axis, y_axis, z_axis]


def _quat_norm(q: list[float]) -> list[float]:
    n = math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3])
    if n < 1e-9:
        return [0.0, 0.0, 0.0, 1.0]
    return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]


def _quat_conj(q: list[float]) -> list[float]:
    return [-q[0], -q[1], -q[2], q[3]]


def _quat_mul(a: list[float], b: list[float]) -> list[float]:
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return [
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    ]


def _quat_from_gravity_y(a_head: list[float]) -> list[float]:
    """Initial orientation quaternion [x,y,z,w] aligning a_head with world +Y=[0,1,0]."""
    u = _v_norm(a_head)
    if _v_dot(u, u) < 0.5:
        return [0.0, 0.0, 0.0, 1.0]
    # Rotate u -> (0, 1, 0)
    dot = max(-1.0, min(1.0, u[1]))
    if dot > 0.99999:
        return [0.0, 0.0, 0.0, 1.0]
    if dot < -0.99999:
        return [1.0, 0.0, 0.0, 0.0]
    axis = _v_cross(u, [0.0, 1.0, 0.0])
    s = math.sqrt((1.0 + dot) * 2.0)
    invs = 1.0 / s
    return _quat_norm([axis[0] * invs, axis[1] * invs, axis[2] * invs, s * 0.5])


def _quat_to_euler_deg(q: list[float]) -> list[float]:
    """Approximate intrinsic YXZ Euler [pitch_x, yaw_y, roll_z] in degrees for telemetry."""
    x, y, z, w = q
    sinp = max(-1.0, min(1.0, 2.0 * (w * x - y * z)))
    pitch = math.asin(sinp)
    yaw = math.atan2(2.0 * (w * y + x * z), 1.0 - 2.0 * (x * x + y * y))
    roll = math.atan2(2.0 * (w * z + x * y), 1.0 - 2.0 * (x * x + z * z))
    return [round(pitch * RAD2DEG, 2), round(yaw * RAD2DEG, 2), round(roll * RAD2DEG, 2)]


PRESET_MATRICES: dict[str, list[list[float]]] = {
    # Standard GY-521 chip lying flat (+Z_chip up, +X_chip right, -Y_chip forward)
    "flat_z_up": [
        [1.0, 0.0, 0.0],
        [0.0, 0.0, 1.0],
        [0.0, -1.0, 0.0],
    ],
    # Same as OpenGL native identity (+X right, +Y up, +Z back)
    "opengl_native": [
        [1.0, 0.0, 0.0],
        [0.0, 1.0, 0.0],
        [0.0, 0.0, 1.0],
    ],
    # Mounted vertically on right temple (+X_chip forward, +Z_chip right)
    "right_temple": [
        [0.0, 0.0, 1.0],
        [0.0, 1.0, 0.0],
        [-1.0, 0.0, 0.0],
    ],
    # Mounted vertically on left temple (-X_chip forward, -Z_chip right)
    "left_temple": [
        [0.0, 0.0, -1.0],
        [0.0, 1.0, 0.0],
        [1.0, 0.0, 0.0],
    ],
    # Upside down flat (-Z_chip up)
    "upside_down": [
        [-1.0, 0.0, 0.0],
        [0.0, 0.0, -1.0],
        [0.0, -1.0, 0.0],
    ],
}


class MPU6050Tracker:
    """Background 125 Hz MPU-6050 reader + Mahony AHRS orientation tracker."""

    def __init__(self, config_dir: Path | str | None = None):
        self.config_dir = Path(config_dir) if config_dir else Path(".")
        self.mount_file = self.config_dir / "imu_mount.json"

        self._lock = threading.Lock()
        self._cond = threading.Condition(self._lock)
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

        self.bus_num: int | None = None
        self.addr: int | None = None
        self.who_am_i: int | None = None
        self.available = False
        self.connected = False
        self.last_error = ""

        # Raw calibration state
        self.mount_preset = "flat_z_up"
        self.mount_matrix: list[list[float]] = [row[:] for row in PRESET_MATRICES["flat_z_up"]]
        self.gyro_bias_imu = [0.0, 0.0, 0.0]  # deg/s in raw IMU coordinates

        # AHRS filter state
        self.quat = [0.0, 0.0, 0.0, 1.0]  # [x, y, z, w] raw head-in-earth
        self.origin_quat = [0.0, 0.0, 0.0, 1.0]
        self.epoch = 1
        self.ahrs_initialized = False
        self.integral_fb = [0.0, 0.0, 0.0]
        self.gyro_dps = [0.0, 0.0, 0.0]
        self.accel_g = [0.0, 1.0, 0.0]
        self.raw_accel_g = [0.0, 0.0, 1.0]
        self.raw_gyro_dps = [0.0, 0.0, 0.0]
        self.temp_c = 0.0
        self.stationary = False
        self.stationary_since = 0.0
        self.hz = 0.0
        self.sample_seq = 0
        self.last_sample_ts = 0.0

        # Interactive mount calibration helpers
        self.cal_state = "ready"
        self._nod_active = False
        self._nod_gyro_sum = [0.0, 0.0, 0.0]
        self._nod_samples = 0
        self._nod_gravity = [0.0, 0.0, 1.0]

        self._load_mount_config()

    def _load_mount_config(self) -> None:
        if not self.mount_file.is_file():
            return
        try:
            data = json.loads(self.mount_file.read_text(encoding="utf-8"))
            mat = data.get("mount_matrix")
            if (
                isinstance(mat, list)
                and len(mat) == 3
                and all(isinstance(r, list) and len(r) == 3 and all(isinstance(x, (int, float)) for x in r) for r in mat)
            ):
                self.mount_matrix = [[float(x) for x in r] for r in mat]
                self.mount_preset = str(data.get("mount_preset", "custom"))
            bias = data.get("gyro_bias_imu")
            if isinstance(bias, list) and len(bias) == 3 and all(isinstance(x, (int, float)) for x in bias):
                self.gyro_bias_imu = [float(x) for x in bias]
        except Exception:
            pass

    def _save_mount_config(self) -> None:
        try:
            self.config_dir.mkdir(parents=True, exist_ok=True)
            payload = {
                "mount_preset": self.mount_preset,
                "mount_matrix": self.mount_matrix,
                "gyro_bias_imu": [round(x, 5) for x in self.gyro_bias_imu],
                "updated_at": round(time.time(), 3),
            }
            tmp = self.mount_file.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            os.replace(tmp, self.mount_file)
        except Exception:
            pass

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run_loop, name="datk-mpu6050", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        with self._cond:
            self._cond.notify_all()
        if self._thread:
            self._thread.join(timeout=1.5)

    def _open_device(self):
        if smbus2 is None:
            self.last_error = "smbus2 not installed"
            return None
        buses_env = os.environ.get("DATK_MPU_BUS", "")
        buses = [int(buses_env)] if buses_env.isdigit() else [1, 4, 11]
        addr_env = os.environ.get("DATK_MPU_ADDR", "")
        addrs = [int(addr_env, 0)] if addr_env else [0x68, 0x69]

        for bus_num in buses:
            dev_path = Path(f"/dev/i2c-{bus_num}")
            if not dev_path.exists():
                continue
            try:
                bus = smbus2.SMBus(bus_num)
            except Exception as exc:
                self.last_error = f"i2c-{bus_num}: {exc}"
                continue
            for addr in addrs:
                try:
                    wai = bus.read_byte_data(addr, MPU_REG_WHO_AM_I)
                    if wai not in KNOWN_WHO_AM_I and wai != 0:
                        continue
                    # Initialize MPU-6050 at 125 Hz, +-500 dps, +-2g
                    bus.write_byte_data(addr, MPU_REG_PWR_MGMT_1, 0x01)
                    time.sleep(0.02)
                    bus.write_byte_data(addr, MPU_REG_CONFIG, 0x03)
                    bus.write_byte_data(addr, MPU_REG_SMPLRT_DIV, 0x07)
                    bus.write_byte_data(addr, MPU_REG_GYRO_CONFIG, 0x08)
                    bus.write_byte_data(addr, MPU_REG_ACCEL_CONFIG, 0x00)
                    time.sleep(0.03)
                    self.bus_num = bus_num
                    self.addr = addr
                    self.who_am_i = wai
                    self.available = True
                    self.connected = True
                    self.last_error = ""
                    return bus
                except Exception:
                    continue
            try:
                bus.close()
            except Exception:
                pass
        self.connected = False
        return None

    def _calibrate_initial_bias(self, bus: Any) -> None:
        sum_g = [0.0, 0.0, 0.0]
        sum_a = [0.0, 0.0, 0.0]
        count = 0
        for _ in range(32):
            if self._stop.is_set():
                return
            try:
                raw = bus.read_i2c_block_data(self.addr, MPU_REG_ACCEL_XOUT_H, 14)
                ax, ay, az, _, gx, gy, gz = struct.unpack(">hhhhhhh", bytes(raw))
                sum_a[0] += ax / GRAVITY_LSB_PER_G
                sum_a[1] += ay / GRAVITY_LSB_PER_G
                sum_a[2] += az / GRAVITY_LSB_PER_G
                sum_g[0] += gx / GYRO_LSB_PER_DPS
                sum_g[1] += gy / GYRO_LSB_PER_DPS
                sum_g[2] += gz / GYRO_LSB_PER_DPS
                count += 1
            except Exception:
                break
            time.sleep(0.008)
        if count >= 12:
            with self._lock:
                self.gyro_bias_imu = [g / count for g in sum_g]
                a_imu = [a / count for a in sum_a]
                a_head = _mat_mul_vec(self.mount_matrix, a_imu)
                self.quat = _quat_from_gravity_y(a_head)
                self.origin_quat = list(self.quat)
                self.epoch += 1
                self.ahrs_initialized = True
                self.integral_fb = [0.0, 0.0, 0.0]

    def _step_mahony(self, accel_imu: list[float], gyro_imu_dps: list[float], dt: float) -> None:
        # Remove gyro bias in IMU coordinates first.
        gx_i = gyro_imu_dps[0] - self.gyro_bias_imu[0]
        gy_i = gyro_imu_dps[1] - self.gyro_bias_imu[1]
        gz_i = gyro_imu_dps[2] - self.gyro_bias_imu[2]

        raw_gyro_mag = math.sqrt(gx_i * gx_i + gy_i * gy_i + gz_i * gz_i)
        accel_mag = math.sqrt(accel_imu[0] ** 2 + accel_imu[1] ** 2 + accel_imu[2] ** 2)
        now = time.monotonic()

        # Zero-Velocity Update (ZUPT) adaptive gyro bias tracking
        if raw_gyro_mag < 2.4 and abs(accel_mag - 1.0) < 0.08:
            if not self.stationary_since:
                self.stationary_since = now
            self.stationary = (now - self.stationary_since) >= 0.25
            if self.stationary:
                alpha = 0.015
                self.gyro_bias_imu = [
                    self.gyro_bias_imu[0] + alpha * (gyro_imu_dps[0] - self.gyro_bias_imu[0]),
                    self.gyro_bias_imu[1] + alpha * (gyro_imu_dps[1] - self.gyro_bias_imu[1]),
                    self.gyro_bias_imu[2] + alpha * (gyro_imu_dps[2] - self.gyro_bias_imu[2]),
                ]
                gx_i = gyro_imu_dps[0] - self.gyro_bias_imu[0]
                gy_i = gyro_imu_dps[1] - self.gyro_bias_imu[1]
                gz_i = gyro_imu_dps[2] - self.gyro_bias_imu[2]
                if math.sqrt(gx_i * gx_i + gy_i * gy_i + gz_i * gz_i) < 0.14:
                    gx_i = gy_i = gz_i = 0.0
        else:
            self.stationary = False
            self.stationary_since = 0.0

        # Transform IMU vectors into head/glasses frame (+X right, +Y up, +Z back)
        a_head = _mat_mul_vec(self.mount_matrix, accel_imu)
        g_head_dps = _mat_mul_vec(self.mount_matrix, [gx_i, gy_i, gz_i])
        self.accel_g = a_head
        self.gyro_dps = g_head_dps

        if self._nod_active:
            # Accumulate angular rate around non-gravity horizontal axes while nodding UP
            self._nod_gyro_sum[0] += gyro_imu_dps[0] - self.gyro_bias_imu[0]
            self._nod_gyro_sum[1] += gyro_imu_dps[1] - self.gyro_bias_imu[1]
            self._nod_gyro_sum[2] += gyro_imu_dps[2] - self.gyro_bias_imu[2]
            self._nod_samples += 1

        if not self.ahrs_initialized:
            self.quat = _quat_from_gravity_y(a_head)
            self.ahrs_initialized = True
            return

        qx, qy, qz, qw = self.quat
        gx = g_head_dps[0] * DEG2RAD
        gy = g_head_dps[1] * DEG2RAD
        gz = g_head_dps[2] * DEG2RAD

        # Gravity horizon lock: trust accel most near 1g, taper off during rapid linear motion.
        if 0.65 < accel_mag < 1.35:
            an = _v_norm(a_head)
            # Estimated world +Y = [0,1,0] rotated into head/body frame (second column of R^T = row of R(q))
            vx = 2.0 * (qx * qy + qw * qz)
            vy = qw * qw - qx * qx + qy * qy - qz * qz
            vz = 2.0 * (qy * qz - qw * qx)

            # Error is cross(measured_up_in_body, estimated_up_in_body)
            ex = an[1] * vz - an[2] * vy
            ey = an[2] * vx - an[0] * vz
            ez = an[0] * vy - an[1] * vx

            kp = 1.8 if abs(accel_mag - 1.0) < 0.1 else 0.45
            ki = 0.025
            self.integral_fb[0] += ki * ex * dt
            self.integral_fb[1] += ki * ey * dt
            self.integral_fb[2] += ki * ez * dt
            gx += kp * ex + self.integral_fb[0]
            gy += kp * ey + self.integral_fb[1]
            gz += kp * ez + self.integral_fb[2]

        # Quaternion derivative: q_dot = 0.5 * q * [gx, gy, gz, 0]
        hx = 0.5 * gx * dt
        hy = 0.5 * gy * dt
        hz = 0.5 * gz * dt
        nx = qx + (qw * hx + qy * hz - qz * hy)
        ny = qy + (qw * hy - qx * hz + qz * hx)
        nz = qz + (qw * hz + qx * hy - qy * hx)
        nw = qw + (-qx * hx - qy * hy - qz * hz)
        self.quat = _quat_norm([nx, ny, nz, nw])

    def _run_loop(self) -> None:
        bus = None
        last_t = time.monotonic()
        rate_t0 = last_t
        rate_frames = 0
        try:
            while not self._stop.is_set():
                if bus is None:
                    bus = self._open_device()
                    if bus is None:
                        time.sleep(1.0)
                        continue
                    self._calibrate_initial_bias(bus)
                    last_t = time.monotonic()
                    rate_t0 = last_t
                    rate_frames = 0

                try:
                    raw = bus.read_i2c_block_data(self.addr, MPU_REG_ACCEL_XOUT_H, 14)
                    ax, ay, az, temp_raw, gx, gy, gz = struct.unpack(">hhhhhhh", bytes(raw))
                except Exception as exc:
                    self.last_error = f"I2C read error: {exc}"
                    self.connected = False
                    try:
                        bus.close()
                    except Exception:
                        pass
                    bus = None
                    time.sleep(0.5)
                    continue

                now = time.monotonic()
                dt = min(0.05, max(0.001, now - last_t))
                last_t = now

                accel_imu = [ax / GRAVITY_LSB_PER_G, ay / GRAVITY_LSB_PER_G, az / GRAVITY_LSB_PER_G]
                gyro_imu = [gx / GYRO_LSB_PER_DPS, gy / GYRO_LSB_PER_DPS, gz / GYRO_LSB_PER_DPS]
                temp_c = temp_raw / 340.0 + 36.53

                with self._cond:
                    self.raw_accel_g = accel_imu
                    self.raw_gyro_dps = gyro_imu
                    self.temp_c = temp_c
                    self._step_mahony(accel_imu, gyro_imu, dt)
                    self.sample_seq += 1
                    self.last_sample_ts = time.time()
                    rate_frames += 1
                    if now - rate_t0 >= 0.5:
                        self.hz = round(rate_frames / (now - rate_t0), 1)
                        rate_frames = 0
                        rate_t0 = now
                    self._cond.notify_all()

                # Pace around ~125 Hz cleanly while allowing OS scheduling headroom
                elapsed = time.monotonic() - now
                sleep_s = 0.008 - elapsed
                if sleep_s > 0.001:
                    time.sleep(sleep_s)
        finally:
            if bus is not None:
                try:
                    bus.close()
                except Exception:
                    pass

    def wait_next(self, last_seq: int, timeout: float = 0.5) -> dict[str, Any]:
        with self._cond:
            if self.sample_seq == last_seq:
                self._cond.wait(timeout=timeout)
            return self._snapshot_locked()

    def _snapshot_locked(self) -> dict[str, Any]:
        rel_quat = _quat_norm(_quat_mul(_quat_conj(self.origin_quat), self.quat))
        return {
            "available": self.available,
            "connected": self.connected,
            "chip": f"MPU6050(0x{self.who_am_i:02x})" if self.who_am_i is not None else "NONE",
            "bus": self.bus_num,
            "addr": f"0x{self.addr:02x}" if self.addr is not None else None,
            "hz": self.hz,
            "sample_seq": self.sample_seq,
            "epoch": self.epoch,
            "ts": round(self.last_sample_ts, 4),
            "quat": [round(v, 6) for v in rel_quat],
            "raw_quat": [round(v, 6) for v in self.quat],
            "euler_deg": _quat_to_euler_deg(rel_quat),
            "accel_g": [round(v, 4) for v in self.accel_g],
            "gyro_dps": [round(v, 3) for v in self.gyro_dps],
            "bias_dps": [round(v, 3) for v in self.gyro_bias_imu],
            "temp_c": round(self.temp_c, 1),
            "stationary": self.stationary,
            "mount_preset": self.mount_preset,
            "cal_state": self.cal_state,
            "error": self.last_error or None,
        }

    def get_state(self) -> dict[str, Any]:
        with self._lock:
            return self._snapshot_locked()

    def calibrate(self, action: str, **kwargs: Any) -> dict[str, Any]:
        """Run interactive gyro bias, horizon level, upward-nod axis capture, or yaw trim."""
        with self._lock:
            if not self.connected:
                return {"status": "error", "message": "Chưa kết nối MPU-6050 trên I2C.", "state": self._snapshot_locked()}

            if action == "reset_origin":
                self.origin_quat = list(self.quat)
                self.epoch += 1
                self.cal_state = "origin_reset"
                return {"status": "success", "message": "Đã đặt lại gốc MPU (0°, 0°, 0°) tại vị trí hiện tại.", "state": self._snapshot_locked()}

            if action == "bias":
                # Instant bias capture from current reading; fast follow-up ZUPT refines further
                self.gyro_bias_imu = list(self.raw_gyro_dps)
                self.integral_fb = [0.0, 0.0, 0.0]
                self.cal_state = "bias_ok"
                self._save_mount_config()
                return {"status": "success", "message": "Đã đặt lại điểm 0 gyro (bias).", "state": self._snapshot_locked()}

            if action == "level":
                # Keep current forward projection of mount_matrix while aligning +Y_head cleanly to measured gravity.
                cur_fwd = [-self.mount_matrix[2][0], -self.mount_matrix[2][1], -self.mount_matrix[2][2]]
                self.mount_matrix = _orthonormalize_y_up(self.raw_accel_g, cur_fwd)
                self.mount_preset = "leveled"
                a_head = _mat_mul_vec(self.mount_matrix, self.raw_accel_g)
                self.quat = _quat_from_gravity_y(a_head)
                self.origin_quat = list(self.quat)
                self.epoch += 1
                self.integral_fb = [0.0, 0.0, 0.0]
                self.cal_state = "leveled"
                self._save_mount_config()
                return {"status": "success", "message": "Đã cân bằng phương thẳng đứng theo trọng lực.", "state": self._snapshot_locked()}

            if action == "nod_start":
                self._nod_gravity = _v_norm(self.raw_accel_g)
                self._nod_gyro_sum = [0.0, 0.0, 0.0]
                self._nod_samples = 0
                self._nod_active = True
                self.cal_state = "nod_listening"
                return {"status": "success", "message": "Hãy ngước nhẹ đầu LÊN nhìn trần (~15°-25°)...", "state": self._snapshot_locked()}

            if action == "nod_commit":
                self._nod_active = False
                g_sum = list(self._nod_gyro_sum)
                samples = self._nod_samples
                mag = math.sqrt(_v_dot(g_sum, g_sum))
                if samples < 10 or mag < 15.0:
                    self.cal_state = "nod_too_small"
                    return {
                        "status": "error",
                        "message": "Chuyển động ngước đầu quá nhỏ. Bấm lại và ngước đầu LÊN rõ ràng trong 1.5 giây.",
                        "state": self._snapshot_locked(),
                    }
                # Looking UP = positive rotation around +X_head (Right-ear axis)
                self.mount_matrix = _orthonormalize_y_up(self._nod_gravity, [0.0, 0.0, -1.0], right_hint=g_sum)
                self.mount_preset = "calibrated_3d"
                a_head = _mat_mul_vec(self.mount_matrix, self.raw_accel_g)
                self.quat = _quat_from_gravity_y(a_head)
                self.origin_quat = list(self.quat)
                self.epoch += 1
                self.integral_fb = [0.0, 0.0, 0.0]
                self.cal_state = "calibrated_3d"
                self._save_mount_config()
                return {"status": "success", "message": "Đã cân chỉnh chính xác 3 trục MPU theo kính AR!", "state": self._snapshot_locked()}

            if action == "yaw_step":
                deg = float(kwargs.get("deg", 90.0)) * DEG2RAD
                c, s = math.cos(deg), math.sin(deg)
                # Rotate head frame around its own +Y axis
                rot_y = [[c, 0.0, s], [0.0, 1.0, 0.0], [-s, 0.0, c]]
                self.mount_matrix = _mat_mul(rot_y, self.mount_matrix)
                self.mount_preset = "yaw_trimmed"
                a_head = _mat_mul_vec(self.mount_matrix, self.raw_accel_g)
                self.quat = _quat_from_gravity_y(a_head)
                self.origin_quat = list(self.quat)
                self.epoch += 1
                self.integral_fb = [0.0, 0.0, 0.0]
                self.cal_state = "yaw_trimmed"
                self._save_mount_config()
                return {"status": "success", "message": f"Đã xoay trục đầu {int(kwargs.get('deg', 90))}°.", "state": self._snapshot_locked()}

            if action == "preset":
                name = str(kwargs.get("preset", "flat_z_up"))
                mat = PRESET_MATRICES.get(name)
                if not mat:
                    return {"status": "error", "message": f"Preset không hợp lệ: {name}", "state": self._snapshot_locked()}
                self.mount_matrix = [r[:] for r in mat]
                self.mount_preset = name
                a_head = _mat_mul_vec(self.mount_matrix, self.raw_accel_g)
                self.quat = _quat_from_gravity_y(a_head)
                self.origin_quat = list(self.quat)
                self.epoch += 1
                self.integral_fb = [0.0, 0.0, 0.0]
                self.cal_state = f"preset:{name}"
                self._save_mount_config()
                return {"status": "success", "message": f"Đã chọn cấu hình trục: {name}", "state": self._snapshot_locked()}

            return {"status": "error", "message": f"Lệnh calibrate không hỗ trợ: {action}", "state": self._snapshot_locked()}
