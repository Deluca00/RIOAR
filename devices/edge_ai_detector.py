"""
Edge AI Anomaly Detector for 4-DOF Robotic Arm Digital Twin
Đồ án Tốt nghiệp: Hệ thống Digital Twin tích hợp Trí tuệ Nhân tạo cho kiểm tra thiết bị công nghiệp
Sinh viên: Huỳnh Ngọc Khanh (22IT138)
"""

import numpy as np
from sklearn.ensemble import IsolationForest
import time
import sys

# Ensure UTF-8 output on Windows
if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass


class RobotAnomalyDetector:
    def __init__(self):
        # Baseline nominal limits
        self.temp_nominal = (25.0, 65.0)       # Normal Celsius
        self.vib_nominal = (0.0, 4.5)          # Normal RMS m/s^2
        self.current_nominal = (0.2, 3.5)      # Normal Amperes
        
        # Train baseline Isolation Forest on synthetic normal working baseline
        np.random.seed(42)
        n_samples = 1500
        normal_temps = np.random.normal(loc=42.0, scale=6.0, size=n_samples)
        normal_vibs = np.random.normal(loc=1.8, scale=0.6, size=n_samples)
        normal_currents = np.random.normal(loc=1.2, scale=0.4, size=n_samples)
        
        X_train = np.column_stack([normal_temps, normal_vibs, normal_currents])
        
        self.model = IsolationForest(contamination=0.03, random_state=42)
        self.model.fit(X_train)
        print("[AI ENGINE] Edge IsolationForest model initialized and calibrated on nominal operational baseline.")

    def evaluate(self, joint_id, temp, vib_rms, current):
        """
        Evaluate joint telemetry and return diagnostic report.
        """
        features = np.array([[temp, vib_rms, current]])
        raw_pred = self.model.predict(features)[0] # 1: Normal, -1: Anomaly
        score = -float(self.model.score_samples(features)[0]) # Higher means more anomalous
        
        is_anomaly = bool((raw_pred == -1) or (temp > 75.0) or (vib_rms > 5.5) or (current > 4.2))
        
        fault_type = "NOMINAL"
        severity = "NORMAL"
        msg = "Tất cả thông số cơ điện hoạt động ổn định trong ngưỡng an toàn."
        
        if is_anomaly:
            reasons = []
            if temp > 75.0:
                reasons.append(f"Quá nhiệt động cơ ({temp:.1f}°C > 75°C)")
            if vib_rms > 5.5:
                reasons.append(f"Rung động cơ khí vượt ngưỡng ({vib_rms:.2f} m/s² > 5.5 m/s²)")
            if current > 4.2:
                reasons.append(f"Dòng điện tải tăng vọt ({current:.2f}A > 4.2A - Nguy cơ kẹt khớp)")
                
            fault_type = ", ".join(reasons) if reasons else "Bất thường đa biến (Isolation Forest)"
            severity = "CRITICAL" if (temp > 85.0 or vib_rms > 7.0 or current > 5.0) else "WARNING"
            msg = f"CẢNH BÁO [Khớp {joint_id}]: {fault_type}!"
            
        return {
            "is_anomaly": is_anomaly,
            "severity": severity,
            "anomaly_score": round(score, 3),
            "fault_type": fault_type,
            "message": msg,
            "timestamp": time.time()
        }

if __name__ == "__main__":
    detector = RobotAnomalyDetector()
    print("Normal test:", detector.evaluate("J1", 45.0, 1.9, 1.3))
    print("Anomaly test:", detector.evaluate("J2", 82.0, 7.8, 4.6))
