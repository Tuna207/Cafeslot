#!/usr/bin/env node
/**
 * CafeSlot — Wi-Fi Occupancy PoC (Node.js runner, tương đương wifi_occupancy.py)
 * Dùng được ngay khi máy chưa cài Python. Không lưu hay gửi địa chỉ MAC khách ra ngoài.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(BASE_DIR, 'config', 'cafe_profiles.json');
const LOGS_DIR = path.join(BASE_DIR, 'sample_logs');
const OUTPUT_CSV = path.join(BASE_DIR, 'outputs', 'accuracy_benchmark.csv');

const MAC_REGEX = /(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}/g;

const normalizeMac = (mac) => mac.trim().toUpperCase().replaceAll('-', ':');

function scanArpTable() {
  const raw = execFileSync('arp', ['-a'], { encoding: 'utf8' });
  const matches = raw.match(MAC_REGEX) ?? [];
  const filtered = matches
    .map(normalizeMac)
    .filter((m) => m !== 'FF:FF:FF:FF:FF:FF' && !m.startsWith('01:00:5E:') && !m.startsWith('33:33:'));
  return [...new Set(filtered)].sort();
}

function median(nums) {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function estimateOccupancy(burstSamples, excludedMacs, maxCapacity, devicePerGuest, thresholds) {
  const excluded = new Set(excludedMacs.map(normalizeMac));
  const counts = burstSamples.map((sample) => {
    const guests = new Set(sample.map(normalizeMac).filter((m) => !excluded.has(m)));
    return guests.size;
  });

  const medDevices = median(counts);
  const estGuests = devicePerGuest > 0 ? Math.round((medDevices / devicePerGuest) * 10) / 10 : 0;
  const ratio = maxCapacity > 0 ? Math.min(estGuests / maxCapacity, 1) : 0;

  let status = 'Đỏ';
  if (ratio < thresholds.green_max) status = 'Xanh';
  else if (ratio <= thresholds.yellow_max) status = 'Vàng';

  return {
    guest_devices_median: Math.round(medDevices),
    estimated_guests: estGuests,
    occupancy_pct: Math.round(ratio * 1000) / 10,
    predicted_status: status,
  };
}

async function pushToAppsScript(apiUrl, cafeId, status, staffPin) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const last_updated = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'updateCafeStatus', cafe_id: cafeId, status, last_updated, staff_pin: staffPin }),
  });
  return res.json();
}

function runBenchmark(config) {
  const files = fs.readdirSync(LOGS_DIR).filter((f) => f.endsWith('.json')).sort();
  const rows = [];
  let correct = 0;

  for (const file of files) {
    const sample = JSON.parse(fs.readFileSync(path.join(LOGS_DIR, file), 'utf8'));
    const profile = config.cafes[sample.cafe_id];
    const res = estimateOccupancy(
      sample.burst_samples,
      profile.excluded_macs ?? [],
      profile.max_capacity,
      profile.device_per_guest ?? config.default_device_per_guest,
      config.thresholds,
    );
    const matched = res.predicted_status === sample.ground_truth_status;
    if (matched) correct += 1;
    rows.push({
      log_file: file,
      cafe_id: sample.cafe_id,
      captured_at: sample.captured_at,
      ...res,
      ground_truth_guests: sample.ground_truth_guests,
      ground_truth_status: sample.ground_truth_status,
      is_correct: matched,
    });
  }

  fs.mkdirSync(path.dirname(OUTPUT_CSV), { recursive: true });
  const headers = Object.keys(rows[0]);
  const csvLines = [headers.join(','), ...rows.map((r) => headers.map((h) => r[h]).join(','))];
  fs.writeFileSync(OUTPUT_CSV, csvLines.join('\n') + '\n', 'utf8');

  const acc = rows.length ? ((correct / rows.length) * 100).toFixed(1) : '0.0';
  console.log(`Benchmark hoàn tất: ${correct}/${rows.length} đúng (${acc}%) -> ${OUTPUT_CSV}`);
  console.table(rows.map(({ log_file, cafe_id, guest_devices_median, estimated_guests, ground_truth_guests, occupancy_pct, predicted_status, ground_truth_status, is_correct }) => ({
    log_file, cafe_id, devices: guest_devices_median, est: estimated_guests, actual: ground_truth_guests, pct: `${occupancy_pct}%`, pred: predicted_status, truth: ground_truth_status, ok: is_correct,
  })));
}

const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const args = process.argv.slice(2);
const cafeIdx = args.indexOf('--cafe-id');
const pushIdx = args.indexOf('--push-url');

if (cafeIdx === -1) {
  runBenchmark(config);
} else {
  const cafeId = args[cafeIdx + 1];
  const profile = config.cafes[cafeId];
  const macs = scanArpTable();
  const res = estimateOccupancy([macs], profile.excluded_macs ?? [], profile.max_capacity, profile.device_per_guest ?? config.default_device_per_guest, config.thresholds);
  console.log(JSON.stringify({ cafe_id: cafeId, ...res }, null, 2));
  if (pushIdx !== -1 && args[pushIdx + 1]) {
    const resp = await pushToAppsScript(args[pushIdx + 1], cafeId, res.predicted_status, profile.staff_pin);
    console.log('Apps Script response:', resp);
  }
}
