import {
  computeUserPoints,
  formatNowTimestamp,
  isWithinCheckInCooldown,
  nextSequentialId,
} from './logic.ts';
import type { Booking, BookingStatus, CafeStatus, CheckIn, DatabaseState } from './types.ts';

const APPS_SCRIPT_URL = (import.meta.env.VITE_APPS_SCRIPT_URL || '').trim();
const STORAGE_KEY = 'cafeslot_local_db_v1';
const LIVE_CACHE_KEY = 'cafeslot_live_cache_v1';

export const IS_LIVE_SHEETS = Boolean(APPS_SCRIPT_URL);

// Seed data mirrors CafeSlot_Database so local preview works immediately before Apps Script is linked.
const SEED_DATA: DatabaseState = {
  cafes: [
    {
      cafe_id: 'CF01',
      name: 'The Study Hub - Trần Đại Nghĩa',
      address: '45 Trần Đại Nghĩa, Hai Bà Trưng (cách cổng ĐH Bách Khoa 200m)',
      lat_lng: '21.0038, 105.8445',
      image_url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800',
      status: 'Xanh',
      last_updated: '2026-12-02 09:00:00',
      noise_level: 'Rất yên tĩnh (<50dB)',
      power_outlets: 'Nhiều - mọi bàn',
      group_table: true,
      wifi_speed: '100 Mbps',
      price_range: '35.000đ - 55.000đ',
      open_247: true,
      max_capacity: 50,
      vietqr_url: 'https://img.vietqr.io/image/VCB-0123456789-compact.png',
      staff_pin: '1001',
    },
    {
      cafe_id: 'CF02',
      name: 'Kafein Workspace - Tạ Quang Bửu',
      address: '18 Tạ Quang Bửu, Hai Bà Trưng (cách cổng Parabol 150m)',
      lat_lng: '21.0056, 105.8472',
      image_url: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800',
      status: 'Vàng',
      last_updated: '2026-12-02 14:00:00',
      noise_level: 'Vừa phải',
      power_outlets: 'Nhiều - mọi bàn',
      group_table: true,
      wifi_speed: '80 Mbps',
      price_range: '30.000đ - 50.000đ',
      open_247: false,
      max_capacity: 40,
      vietqr_url: 'https://img.vietqr.io/image/MB-0987654321-compact.png',
      staff_pin: '1002',
    },
    {
      cafe_id: 'CF03',
      name: 'Lặng Coffee - Lê Thanh Nghị',
      address: '112 Lê Thanh Nghị, Hai Bà Trưng (gần ĐH Xây Dựng)',
      lat_lng: '21.0012, 105.8461',
      image_url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800',
      status: 'Đỏ',
      last_updated: '2026-12-02 14:15:00',
      noise_level: 'Rất yên tĩnh (<50dB)',
      power_outlets: 'Trung bình',
      group_table: false,
      wifi_speed: '65 Mbps',
      price_range: '28.000đ - 45.000đ',
      open_247: false,
      max_capacity: 30,
      vietqr_url: 'https://img.vietqr.io/image/TCB-1903456789-compact.png',
      staff_pin: '1003',
    },
    {
      cafe_id: 'CF04',
      name: 'NEU Brew & Books - Giải Phóng',
      address: '207 Giải Phóng, Hai Bà Trưng (đối diện ĐH Kinh tế Quốc dân)',
      lat_lng: '21.0001, 105.8421',
      image_url: 'https://images.unsplash.com/photo-1521017432531-fbd92d768814?w=800',
      status: 'Xanh',
      last_updated: '2026-12-02 15:00:00',
      noise_level: 'Vừa phải',
      power_outlets: 'Nhiều - mọi bàn',
      group_table: true,
      wifi_speed: '90 Mbps',
      price_range: '35.000đ - 60.000đ',
      open_247: true,
      max_capacity: 60,
      vietqr_url: 'https://img.vietqr.io/image/BIDV-1234567890-compact.png',
      staff_pin: '1004',
    },
    {
      cafe_id: 'CF05',
      name: 'Góc Nhỏ 24H - Ngõ Tự Do',
      address: '22 Ngõ Tự Do, Hai Bà Trưng (khu sinh viên KTQD)',
      lat_lng: '20.9994, 105.8439',
      image_url: 'https://images.unsplash.com/photo-1445116572660-236099ec97a0?w=800',
      status: 'Vàng',
      last_updated: '2026-12-02 15:30:00',
      noise_level: 'Ồn',
      power_outlets: 'Ít',
      group_table: true,
      wifi_speed: '50 Mbps',
      price_range: '25.000đ - 40.000đ',
      open_247: true,
      max_capacity: 35,
      vietqr_url: 'https://img.vietqr.io/image/ACB-5566778899-compact.png',
      staff_pin: '1005',
    },
  ],
  bookings: [
    {
      booking_id: 'BK-001',
      cafe_id: 'CF01',
      user_name: 'Nguyễn Minh Anh',
      user_phone: '0912345678',
      guests_count: 2,
      arrival_time: '14:30',
      drink_order: '1 Bạc xỉu đá, 1 Trà đào cam sả',
      payment_proof: 'https://example.com/proofs/bk001.jpg',
      booking_status: 'Đã giữ bàn',
    },
    {
      booking_id: 'BK-002',
      cafe_id: 'CF02',
      user_name: 'Trần Quốc Bảo',
      user_phone: '0987654321',
      guests_count: 4,
      arrival_time: '19:00',
      drink_order: '2 Matcha Latte, 2 Cà phê sữa đá',
      payment_proof: 'https://example.com/proofs/bk002.jpg',
      booking_status: 'Chờ xác nhận',
    },
    {
      booking_id: 'BK-003',
      cafe_id: 'CF04',
      user_name: 'Lê Thu Hà',
      user_phone: '0934567890',
      guests_count: 1,
      arrival_time: '09:30',
      drink_order: '1 Americano đá',
      payment_proof: 'https://example.com/proofs/bk003.jpg',
      booking_status: 'Hoàn thành',
    },
  ],
  checkIns: [
    { checkin_id: 'CI-001', cafe_id: 'CF01', user_email: 'minhanh.hust@gmail.com', reported_status: 'Xanh', timestamp: '2026-12-02 09:15:00', points_earned: 10 },
    { checkin_id: 'CI-002', cafe_id: 'CF02', user_email: 'minhanh.hust@gmail.com', reported_status: 'Vàng', timestamp: '2026-12-02 14:10:00', points_earned: 10 },
    { checkin_id: 'CI-003', cafe_id: 'CF03', user_email: 'quocbao.neu@gmail.com', reported_status: 'Đỏ', timestamp: '2026-12-02 14:20:00', points_earned: 10 },
  ],
  users: [
    { user_email: 'minhanh.hust@gmail.com', full_name: 'Nguyễn Minh Anh', role: 'Student', total_points: 20 },
    { user_email: 'quocbao.neu@gmail.com', full_name: 'Trần Quốc Bảo', role: 'Student', total_points: 10 },
    { user_email: 'staff.cf01@cafeslot.vn', full_name: 'Nhân viên The Study Hub', role: 'Staff', total_points: 0 },
    { user_email: 'ngocanhnguyenkhoa7@gmail.com', full_name: 'Admin CafeSlot', role: 'Staff', total_points: 0 },
  ],
};

function loadLocal(): DatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DatabaseState;
  } catch {
    // Fallback to seed data if storage is unavailable or corrupted.
  }
  return structuredClone(SEED_DATA);
}

function saveLocal(state: DatabaseState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing.
  }
}

async function postAppsScript<T = Record<string, unknown>>(
  payload: Record<string, unknown>,
): Promise<T> {
  // text/plain avoids CORS preflight on Google Apps Script Web Apps.
  const res = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as T & { ok?: boolean; error?: string };
  if (body.ok === false) throw new Error(body.error || 'Lỗi ghi dữ liệu Google Sheets');
  return body;
}

export async function fetchStudentPoints(
  checkIns: CheckIn[],
  userEmail: string,
): Promise<number> {
  const email = userEmail.trim().toLowerCase();
  if (!email) return 0;
  if (IS_LIVE_SHEETS) {
    const res = await postAppsScript<{ total_points?: number }>({
      action: 'getStudentPoints',
      user_email: email,
    });
    return Number(res.total_points) || 0;
  }
  return computeUserPoints(checkIns, email);
}

export async function fetchStaffBookings(
  current: DatabaseState,
  cafe_id: string,
  staff_pin: string,
): Promise<Booking[]> {
  const pin = staff_pin.trim();
  if (IS_LIVE_SHEETS) {
    const res = await postAppsScript<{ bookings?: Booking[] }>({
      action: 'getStaffBookings',
      cafe_id,
      staff_pin: pin,
    });
    return res.bookings ?? [];
  }
  const cafe = current.cafes.find((c) => c.cafe_id === cafe_id);
  if (!cafe || String(cafe.staff_pin) !== pin) {
    throw new Error('Sai mã PIN 4 số của quán.');
  }
  return current.bookings.filter((b) => b.cafe_id === cafe_id);
}

export function loadCachedDatabase(): DatabaseState | null {
  if (!IS_LIVE_SHEETS) return loadLocal();
  try {
    const raw = localStorage.getItem(LIVE_CACHE_KEY);
    if (raw) return JSON.parse(raw) as DatabaseState;
  } catch {
    // Ignore corrupted cache.
  }
  return null;
}

export function saveCachedDatabase(state: DatabaseState): void {
  if (!IS_LIVE_SHEETS) {
    saveLocal(state);
    return;
  }
  try {
    localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing.
  }
}

export async function fetchDatabase(): Promise<DatabaseState> {
  if (!IS_LIVE_SHEETS) return loadLocal();
  const res = await fetch(APPS_SCRIPT_URL);
  if (!res.ok) throw new Error(`Không thể tải dữ liệu (HTTP ${res.status})`);
  const data = (await res.json()) as DatabaseState;
  saveCachedDatabase(data);
  return data;
}

export async function createBooking(
  current: DatabaseState,
  input: Omit<Booking, 'booking_id' | 'booking_status'>,
): Promise<DatabaseState> {
  const newBooking: Booking = {
    ...input,
    booking_id: nextSequentialId('BK', current.bookings.map((b) => b.booking_id)),
    booking_status: 'Chờ xác nhận',
  };
  if (IS_LIVE_SHEETS) {
    await postAppsScript({ action: 'addBooking', data: newBooking });
    return fetchDatabase();
  }
  const next = { ...current, bookings: [newBooking, ...current.bookings] };
  saveLocal(next);
  return next;
}

export async function createCheckIn(
  current: DatabaseState,
  input: { cafe_id: string; user_email: string; reported_status: CafeStatus },
): Promise<DatabaseState> {
  const email = input.user_email.trim().toLowerCase();
  if (!email) throw new Error('Vui lòng nhập email sinh viên trước khi Check-in.');
  if (!IS_LIVE_SHEETS && isWithinCheckInCooldown(current.checkIns, email, input.cafe_id)) {
    throw new Error('Bạn vừa Check-in quán này gần đây. Vui lòng thử lại sau 2 giờ.');
  }
  const newCheckIn: CheckIn = {
    checkin_id: nextSequentialId('CI', current.checkIns.map((c) => c.checkin_id)),
    cafe_id: input.cafe_id,
    user_email: email,
    reported_status: input.reported_status,
    timestamp: formatNowTimestamp(),
    points_earned: 10,
  };
  if (IS_LIVE_SHEETS) {
    await postAppsScript({ action: 'addCheckIn', data: newCheckIn });
    return fetchDatabase();
  }
  const next = { ...current, checkIns: [newCheckIn, ...current.checkIns] };
  saveLocal(next);
  return next;
}

export async function verifyStaffPin(
  current: DatabaseState,
  cafe_id: string,
  staff_pin: string,
): Promise<boolean> {
  if (IS_LIVE_SHEETS) {
    try {
      await postAppsScript({ action: 'verifyPin', cafe_id, staff_pin });
      return true;
    } catch {
      return false;
    }
  }
  const cafe = current.cafes.find((c) => c.cafe_id === cafe_id);
  return Boolean(cafe && String(cafe.staff_pin) === staff_pin.trim());
}

export async function updateCafeStatus(
  current: DatabaseState,
  cafe_id: string,
  status: CafeStatus,
  staff_pin: string,
  last_updated = formatNowTimestamp(),
): Promise<DatabaseState> {
  const next: DatabaseState = {
    ...current,
    cafes: current.cafes.map((c) => (c.cafe_id === cafe_id ? { ...c, status, last_updated } : c)),
  };
  if (IS_LIVE_SHEETS) {
    await postAppsScript({ action: 'updateCafeStatus', cafe_id, status, last_updated, staff_pin });
    saveCachedDatabase(next);
    return next;
  }
  saveLocal(next);
  return next;
}

export async function updateBookingStatus(
  current: DatabaseState,
  booking_id: string,
  booking_status: BookingStatus,
  staff_pin: string,
): Promise<DatabaseState> {
  const next: DatabaseState = {
    ...current,
    bookings: current.bookings.map((b) => (b.booking_id === booking_id ? { ...b, booking_status } : b)),
  };
  if (IS_LIVE_SHEETS) {
    await postAppsScript({ action: 'updateBookingStatus', booking_id, booking_status, staff_pin });
    saveCachedDatabase(next);
    return next;
  }
  saveLocal(next);
  return next;
}
