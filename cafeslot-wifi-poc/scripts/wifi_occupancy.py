#!/usr/bin/env python3
"""
CafeSlot — Wi-Fi Occupancy PoC (Giai đoạn 2)
Ước lượng mật độ chỗ trống (Xanh / Vàng / Đỏ) bằng số lượng thiết bị kết nối Wi-Fi.
Nguyên tắc bảo mật: chỉ đếm tổng số thiết bị hợp lệ trong RAM, tuyệt đối không lưu hay gửi địa chỉ MAC khách ra ngoài.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import statistics
import subprocess
import urllib.request
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG = BASE_DIR / "config" / "cafe_profiles.json"
DEFAULT_LOGS_DIR = BASE_DIR / "sample_logs"
DEFAULT_OUTPUT_CSV = BASE_DIR / "outputs" / "accuracy_benchmark.csv"

MAC_REGEX = re.compile(r"(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}")


def normalize_mac(mac: str) -> str:
    return mac.strip().upper().replace("-", ":")


def scan_arp_table() -> list[str]:
    """Read active LAN MAC addresses via OS `arp -a` (zero external dependencies)."""
    output = subprocess.check_output(["arp", "-a"], text=True, stderr=subprocess.DEVNULL)
    # Ignore broadcast/multicast addresses (ff:ff:ff:ff:ff:ff, 01:00:5e:...)
    macs = []
    for raw in MAC_REGEX.findall(output):
        norm = normalize_mac(raw)
        if norm == "FF:FF:FF:FF:FF:FF" or norm.startswith(("01:00:5E:", "33:33:")):
            continue
        macs.append(norm)
    return sorted(set(macs))


def estimate_occupancy(
    burst_samples: list[list[str]],
    excluded_macs: list[str],
    max_capacity: int,
    device_per_guest: float,
    green_max: float = 0.40,
    yellow_max: float = 0.75,
) -> dict:
    excluded = {normalize_mac(m) for m in excluded_macs}
    guest_device_counts = []
    for sample in burst_samples:
        unique_guest_macs = {normalize_mac(m) for m in sample} - excluded
        guest_device_counts.append(len(unique_guest_macs))

    median_devices = statistics.median(guest_device_counts) if guest_device_counts else 0
    estimated_guests = round(median_devices / device_per_guest, 1) if device_per_guest > 0 else 0.0
    occupancy_ratio = min(estimated_guests / max_capacity, 1.0) if max_capacity > 0 else 0.0

    if occupancy_ratio < green_max:
        status = "Xanh"
    elif occupancy_ratio <= yellow_max:
        status = "Vàng"
    else:
        status = "Đỏ"

    return {
        "guest_devices_median": int(round(median_devices)),
        "estimated_guests": estimated_guests,
        "occupancy_pct": round(occupancy_ratio * 100, 1),
        "predicted_status": status,
    }


def push_to_apps_script(api_url: str, cafe_id: str, status: str, staff_pin: str) -> dict:
    payload = {
        "action": "updateCafeStatus",
        "cafe_id": cafe_id,
        "status": status,
        "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "staff_pin": staff_pin,
    }
    req = urllib.request.Request(
        api_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "text/plain;charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def run_benchmark(config: dict, logs_dir: Path, output_csv: Path) -> None:
    thresholds = config.get("thresholds", {"green_max": 0.40, "yellow_max": 0.75})
    rows = []
    correct = 0

    for log_path in sorted(logs_dir.glob("*.json")):
        sample_data = json.loads(log_path.read_text(encoding="utf-8"))
        cafe_id = sample_data["cafe_id"]
        profile = config["cafes"][cafe_id]
        result = estimate_occupancy(
            burst_samples=sample_data["burst_samples"],
            excluded_macs=profile.get("excluded_macs", []),
            max_capacity=profile["max_capacity"],
            device_per_guest=profile.get("device_per_guest", config.get("default_device_per_guest", 1.6)),
            green_max=thresholds["green_max"],
            yellow_max=thresholds["yellow_max"],
        )
        matched = result["predicted_status"] == sample_data["ground_truth_status"]
        if matched:
            correct += 1
        rows.append({
            "log_file": log_path.name,
            "cafe_id": cafe_id,
            "captured_at": sample_data["captured_at"],
            "guest_devices_median": result["guest_devices_median"],
            "estimated_guests": result["estimated_guests"],
            "ground_truth_guests": sample_data["ground_truth_guests"],
            "occupancy_pct": result["occupancy_pct"],
            "predicted_status": result["predicted_status"],
            "ground_truth_status": sample_data["ground_truth_status"],
            "is_correct": matched,
        })

    output_csv.parent.mkdir(parents=True, exist_ok=True)
    with output_csv.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    accuracy = (correct / len(rows) * 100) if rows else 0.0
    print(f"Benchmark hoàn tất: {correct}/{len(rows)} đúng ({accuracy:.1f}%) -> {output_csv}")


def main() -> None:
    parser = argparse.ArgumentParser(description="CafeSlot Wi-Fi Occupancy PoC")
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--benchmark", action="store_true", help="Chạy đối chiếu trên sample_logs/")
    parser.add_argument("--cafe-id", help="Mã quán khi chạy quét ARP thực tế (VD: CF01)")
    parser.add_argument("--push-url", help="URL Google Apps Script Web App để cập nhật CafeSlot_Database")
    args = parser.parse_args()

    config = json.loads(args.config.read_text(encoding="utf-8"))

    if args.benchmark or not args.cafe_id:
        run_benchmark(config, DEFAULT_LOGS_DIR, DEFAULT_OUTPUT_CSV)
        return

    profile = config["cafes"][args.cafe_id]
    thresholds = config.get("thresholds", {"green_max": 0.40, "yellow_max": 0.75})
    macs = scan_arp_table()
    result = estimate_occupancy(
        burst_samples=[macs],
        excluded_macs=profile.get("excluded_macs", []),
        max_capacity=profile["max_capacity"],
        device_per_guest=profile.get("device_per_guest", config.get("default_device_per_guest", 1.6)),
        green_max=thresholds["green_max"],
        yellow_max=thresholds["yellow_max"],
    )
    print(json.dumps({"cafe_id": args.cafe_id, **result}, ensure_ascii=False, indent=2))

    if args.push_url:
        resp = push_to_apps_script(args.push_url, args.cafe_id, result["predicted_status"], profile["staff_pin"])
        print("Apps Script response:", resp)


if __name__ == "__main__":
    main()
