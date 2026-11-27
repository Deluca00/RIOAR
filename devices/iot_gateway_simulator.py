"""
IoT Gateway & Sensor Simulator for 4-DOF Robotic Arm Digital Twin
Đồ án Tốt nghiệp: Hệ thống Digital Twin tích hợp Trí tuệ Nhân tạo cho kiểm tra thiết bị công nghiệp
Sinh viên: Huỳnh Ngọc Khanh (22IT138)
"""

import asyncio
import websockets
import json
import math
import time
import sys
import argparse
from edge_ai_detector import RobotAnomalyDetector

# Ensure UTF-8 output on Windows
if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

class IoTGatewaySimulator:
    def __init__(self, ws_uri="ws://localhost:8001", mode="normal", fault_joint="J2"):
        self.ws_uri = ws_uri
        self.mode = mode
        self.fault_joint = fault_joint
        self.detector = RobotAnomalyDetector()
        self.running = True
        self.t = 0.0

    def get_telemetry_frame(self):
        self.t += 0.05
        
        # 1. Kinematic joint trajectories (in degrees)
        j0 = math.sin(self.t * 0.8) * 45.0
        j1 = math.cos(self.t * 0.6) * 35.0
        j2 = math.sin(self.t * 1.0 + 0.5) * 40.0
        j3 = math.cos(self.t * 1.2) * 60.0
        
        # 2. Base sensor readings (Nominal)
        joint_temps = [
            40.0 + math.sin(self.t * 0.1) * 3.0,
            42.0 + math.cos(self.t * 0.1) * 4.0,
            43.0 + math.sin(self.t * 0.08) * 3.5,
            38.0 + math.cos(self.t * 0.12) * 2.5
        ]
        
        joint_vibs = [
            1.5 + abs(math.sin(self.t * 2.0)) * 0.8,
            1.8 + abs(math.cos(self.t * 2.2)) * 0.9,
            1.6 + abs(math.sin(self.t * 1.8)) * 0.7,
            1.2 + abs(math.cos(self.t * 2.5)) * 0.6
        ]
        
        current = 1.2 + abs(math.sin(self.t * 0.8)) * 0.6
        torque = 15.0 + abs(math.sin(self.t * 0.8)) * 12.0
        
        # 3. Inject fault if configured
        target_idx = 1 if self.fault_joint == "J1" else (2 if self.fault_joint == "J2" else 0)
        
        if self.mode == "overheat":
            # Joint motor temperature surges past critical threshold
            joint_temps[target_idx] = 86.5 + math.sin(self.t * 2.0) * 3.0
            current += 1.8
        elif self.mode == "vibration":
            # Mechanical eccentricity / bearing fatigue
            joint_vibs[target_idx] = 7.4 + abs(math.sin(self.t * 8.0)) * 2.5
            torque += 18.0
        elif self.mode == "jam":
            # Motor stalling / mechanical jam
            current = 5.2 + math.sin(self.t) * 0.4
            joint_temps[target_idx] = 78.0
            joint_vibs[target_idx] = 5.8
            # Freeze target joint motion
            if target_idx == 1: j1 = 30.0
            elif target_idx == 2: j2 = -20.0
            
        # 4. Run Edge AI Inference on the critical joint
        active_temp = joint_temps[target_idx]
        active_vib = joint_vibs[target_idx]
        diag = self.detector.evaluate(self.fault_joint, active_temp, active_vib, current)
        
        payload = {
            "source": "IOT_GATEWAY_NODE",
            "timestamp": round(time.time(), 3),
            "mode": self.mode,
            "joints": [round(j0, 2), round(j1, 2), round(j2, 2), round(j3, 2)],
            "sensors": {
                "temp": round(active_temp, 1),
                "vibration_rms": round(active_vib, 2),
                "current": round(current, 2),
                "torque": round(torque, 1),
                "joint_temps": [round(x, 1) for x in joint_temps],
                "joint_vibs": [round(x, 2) for x in joint_vibs]
            },
            "ai_diagnostic": {
                "is_anomaly": diag["is_anomaly"],
                "severity": diag["severity"],
                "anomaly_score": diag["anomaly_score"],
                "fault_type": diag["fault_type"],
                "fault_joint": self.fault_joint if diag["is_anomaly"] else None,
                "message": diag["message"]
            }
        }
        return payload

    async def run(self):
        print(f"\n========================================================")
        print(f"[*] IoT Edge Gateway Simulator Starting...")
        print(f"[*] Connecting to Digital Twin WebSocket: {self.ws_uri}")
        print(f"[*] Operational Mode: {self.mode.upper()} | Target: {self.fault_joint}")
        print(f"========================================================\n")
        
        while self.running:
            try:
                async with websockets.connect(self.ws_uri) as ws:
                    print(f"[+] Connected to Digital Twin Stream Server ({self.ws_uri})!")
                    
                    # Background task to listen for commands from Web UI
                    async def listener():
                        try:
                            async for msg in ws:
                                data = json.loads(msg)
                                if "cmd" in data:
                                    print(f"[RECV CMD] UI Command: {data}")
                                    if data["cmd"] == "set_mode":
                                        self.mode = data.get("mode", "normal")
                                        self.fault_joint = data.get("joint", "J2")
                                        print(f"[*] Mode switched to: {self.mode.upper()} ({self.fault_joint})")
                        except Exception:
                            pass
                            
                    listener_task = asyncio.create_task(listener())
                    
                    while self.running:
                        payload = self.get_telemetry_frame()
                        msg_str = json.dumps(payload)
                        await ws.send(msg_str)
                        
                        diag = payload["ai_diagnostic"]
                        status_str = f"[{diag['severity']}] Score={diag['anomaly_score']} | T={payload['sensors']['temp']}°C | Vib={payload['sensors']['vibration_rms']}m/s²"
                        if diag["is_anomaly"]:
                            print(f"\033[91m[AI ALERT] {status_str} -> {diag['fault_type']}\033[0m", end="\r")
                        else:
                            print(f"\033[92m[IOT OK] {status_str}\033[0m", end="\r")
                            
                        await asyncio.sleep(0.1) # 10Hz stream
            except (ConnectionRefusedError, OSError) as e:
                print(f"[!] Cannot connect to {self.ws_uri}. Retrying in 2 seconds...")
                await asyncio.sleep(2)
            except Exception as e:
                print(f"[!] Connection error: {e}. Reconnecting in 2s...")
                await asyncio.sleep(2)

def main():
    parser = argparse.ArgumentParser(description="IoT Edge Gateway Telemetry Simulator for Digital Twin")
    parser.add_argument("--uri", type=str, default="ws://localhost:8001", help="WebSocket URI")
    parser.add_argument("--mode", type=str, default="normal", choices=["normal", "overheat", "vibration", "jam"], help="Operational mode")
    parser.add_argument("--joint", type=str, default="J2", choices=["J0", "J1", "J2", "J3"], help="Target joint for fault simulation")
    args = parser.parse_args()
    
    sim = IoTGatewaySimulator(ws_uri=args.uri, mode=args.mode, fault_joint=args.joint)
    try:
        asyncio.run(sim.run())
    except KeyboardInterrupt:
        print("\n[*] IoT Gateway stopped.")

if __name__ == "__main__":
    main()
