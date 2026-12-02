import assert from 'node:assert/strict';
import {
  computeUserPoints,
  filterCafes,
  isWithinCheckInCooldown,
  maskPhone,
  nextSequentialId,
  parseLatLng,
} from './logic.ts';
import type { Cafe, CheckIn } from './types.ts';

const sampleCafes: Cafe[] = [
  {
    cafe_id: 'CF01',
    name: 'The Study Hub',
    address: '45 Trần Đại Nghĩa',
    lat_lng: '21.0038, 105.8445',
    image_url: '',
    status: 'Xanh',
    last_updated: '2026-12-02 09:00:00',
    noise_level: 'Rất yên tĩnh (<50dB)',
    power_outlets: 'Nhiều - mọi bàn',
    group_table: true,
    wifi_speed: '100 Mbps',
    price_range: '35.000đ - 55.000đ',
    open_247: true,
    max_capacity: 50,
    vietqr_url: '',
    staff_pin: '1001',
  },
  {
    cafe_id: 'CF03',
    name: 'Lặng Coffee',
    address: '112 Lê Thanh Nghị',
    lat_lng: '21.0012, 105.8461',
    image_url: '',
    status: 'Đỏ',
    last_updated: '2026-12-02 14:15:00',
    noise_level: 'Rất yên tĩnh (<50dB)',
    power_outlets: 'Trung bình',
    group_table: false,
    wifi_speed: '65 Mbps',
    price_range: '28.000đ - 45.000đ',
    open_247: false,
    max_capacity: 30,
    vietqr_url: '',
    staff_pin: '1003',
  },
];

assert.deepEqual(parseLatLng('21.0038, 105.8445'), [21.0038, 105.8445]);
assert.equal(parseLatLng('invalid'), null);

const filtered = filterCafes(sampleCafes, {
  query: '',
  onlyGreen: true,
  quiet: true,
  groupTable: true,
  manyOutlets: true,
  open247: true,
});
assert.equal(filtered.length, 1);
assert.equal(filtered[0].cafe_id, 'CF01');

const checkIns: CheckIn[] = [
  { checkin_id: 'CI-001', cafe_id: 'CF01', user_email: 'a@hust.edu.vn', reported_status: 'Xanh', timestamp: '', points_earned: 10 },
  { checkin_id: 'CI-002', cafe_id: 'CF03', user_email: 'A@hust.edu.vn', reported_status: 'Đỏ', timestamp: '', points_earned: 10 },
];
assert.equal(computeUserPoints(checkIns, 'a@hust.edu.vn'), 20);
assert.equal(nextSequentialId('BK', ['BK-001', 'BK-009']), 'BK-010');
assert.equal(maskPhone('0912345678'), '091****678');
assert.equal(maskPhone('123'), '***');

const recentCheckIns: CheckIn[] = [
  { checkin_id: 'CI-009', cafe_id: 'CF01', user_email: 'sv@hust.edu.vn', reported_status: 'Xanh', timestamp: '2026-12-02 10:00:00', points_earned: 10 },
];
const within1h = new Date('2026-12-02T11:00:00').getTime();
const after3h = new Date('2026-12-02T13:00:00').getTime();
assert.equal(isWithinCheckInCooldown(recentCheckIns, 'sv@hust.edu.vn', 'CF01', within1h), true);
assert.equal(isWithinCheckInCooldown(recentCheckIns, 'sv@hust.edu.vn', 'CF01', after3h), false);

console.log('All CafeSlot logic assertions passed.');
