/**
 * CafeSlot — Google Apps Script API Bridge (Chi phí 0đ — Production Hardened)
 * Hướng dẫn cập nhật sau khi sửa:
 * 1. Mở Apps Script project -> dán đè toàn bộ code này vào Mã.gs (Code.gs) và Lưu.
 * 2. Triển khai (Deploy) -> Quản lý các tùy chọn triển khai -> Chỉnh sửa -> Phiên bản mới -> Triển khai.
 */

const SPREADSHEET_ID = '1vlFw67aCYgKmRYqyImSQA2e-o5RMbsA2PP40pbwDrD4';
const CHECKIN_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 giờ / quán / sinh viên

function getSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function maskPhone(phone) {
  const s = String(phone || '').trim();
  if (s.length < 6) return '***';
  return s.slice(0, 3) + '****' + s.slice(-3);
}

function sheetToObjects(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1)
    .filter((row) => row[0] !== '' && row[0] !== null)
    .map((row) => {
      const item = {};
      headers.forEach((h, i) => {
        item[h] = row[i];
      });
      return item;
    });
}

function verifyCafePin(ss, cafeId, staffPin) {
  const sheet = ss.getSheetByName('Cafes');
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(cafeId)) {
      return { found: true, rowIndex: i + 1, valid: String(data[i][15]) === String(staffPin) };
    }
  }
  return { found: false, rowIndex: -1, valid: false };
}

function doGet() {
  const ss = getSpreadsheet();
  // Strip staff_pin from public GET payload.
  const cafes = sheetToObjects(ss.getSheetByName('Cafes')).map((c) => {
    const copy = Object.assign({}, c);
    delete copy.staff_pin;
    return copy;
  });

  // Mask phone numbers and omit payment_proof in public GET payload.
  const bookings = sheetToObjects(ss.getSheetByName('Bookings')).map((b) => ({
    booking_id: b.booking_id,
    cafe_id: b.cafe_id,
    user_name: b.user_name,
    user_phone: maskPhone(b.user_phone),
    guests_count: b.guests_count,
    arrival_time: b.arrival_time,
    drink_order: b.drink_order,
    payment_proof: '',
    booking_status: b.booking_status,
  }));

  // Omit student emails in public GET payload; points are queried per-student via getStudentPoints.
  const checkIns = sheetToObjects(ss.getSheetByName('CheckIns')).map((c) => ({
    checkin_id: c.checkin_id,
    cafe_id: c.cafe_id,
    user_email: '',
    reported_status: c.reported_status,
    timestamp: c.timestamp,
    points_earned: c.points_earned,
  }));

  return jsonResponse({
    cafes: cafes,
    bookings: bookings,
    checkIns: checkIns,
    users: [],
  });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const ss = getSpreadsheet();

    if (body.action === 'getStudentPoints') {
      const email = String(body.user_email || '').trim().toLowerCase();
      if (!email) return jsonResponse({ ok: true, total_points: 0 });
      const rows = sheetToObjects(ss.getSheetByName('CheckIns'));
      let total = 0;
      rows.forEach((r) => {
        if (String(r.user_email || '').trim().toLowerCase() === email) {
          total += Number(r.points_earned) || 0;
        }
      });
      return jsonResponse({ ok: true, total_points: total });
    }

    if (body.action === 'getStaffBookings') {
      const check = verifyCafePin(ss, body.cafe_id, body.staff_pin);
      if (!check.found) return jsonResponse({ ok: false, error: 'Không tìm thấy quán' });
      if (!check.valid) return jsonResponse({ ok: false, error: 'Sai mã PIN nhân viên' });
      const bookings = sheetToObjects(ss.getSheetByName('Bookings')).filter(
        (b) => String(b.cafe_id) === String(body.cafe_id)
      );
      return jsonResponse({ ok: true, bookings: bookings });
    }

    if (body.action === 'addBooking') {
      const b = body.data;
      if (!b.cafe_id || !b.user_name || !b.user_phone) {
        return jsonResponse({ ok: false, error: 'Thiếu thông tin bắt buộc khi đặt bàn' });
      }
      ss.getSheetByName('Bookings').appendRow([
        b.booking_id, b.cafe_id, b.user_name, b.user_phone,
        b.guests_count, b.arrival_time, b.drink_order,
        b.payment_proof, b.booking_status || 'Chờ xác nhận',
      ]);
      return jsonResponse({ ok: true });
    }

    if (body.action === 'addCheckIn') {
      const c = body.data;
      const email = String(c.user_email || '').trim().toLowerCase();
      if (!email || !c.cafe_id) {
        return jsonResponse({ ok: false, error: 'Vui lòng nhập email sinh viên trước khi Check-in' });
      }
      const existing = sheetToObjects(ss.getSheetByName('CheckIns'));
      const nowMs = Date.now();
      for (let i = existing.length - 1; i >= 0; i--) {
        const row = existing[i];
        if (
          String(row.user_email || '').trim().toLowerCase() === email &&
          String(row.cafe_id) === String(c.cafe_id)
        ) {
          const prevMs = new Date(row.timestamp).getTime();
          if (!isNaN(prevMs) && nowMs - prevMs < CHECKIN_COOLDOWN_MS) {
            return jsonResponse({
              ok: false,
              error: 'Bạn vừa Check-in quán này gần đây. Vui lòng thử lại sau 2 giờ.',
            });
          }
          break;
        }
      }
      ss.getSheetByName('CheckIns').appendRow([
        c.checkin_id, c.cafe_id, email,
        c.reported_status, c.timestamp, c.points_earned || 10,
      ]);
      return jsonResponse({ ok: true });
    }

    if (body.action === 'verifyPin') {
      const check = verifyCafePin(ss, body.cafe_id, body.staff_pin);
      if (!check.found) return jsonResponse({ ok: false, error: 'Không tìm thấy quán' });
      if (!check.valid) return jsonResponse({ ok: false, error: 'Sai mã PIN nhân viên' });
      return jsonResponse({ ok: true });
    }

    if (body.action === 'updateCafeStatus') {
      const check = verifyCafePin(ss, body.cafe_id, body.staff_pin);
      if (!check.found) return jsonResponse({ ok: false, error: 'Không tìm thấy quán' });
      if (!check.valid) return jsonResponse({ ok: false, error: 'Sai mã PIN nhân viên' });
      const sheet = ss.getSheetByName('Cafes');
      sheet.getRange(check.rowIndex, 6).setValue(body.status);       // Column F: status
      sheet.getRange(check.rowIndex, 7).setValue(body.last_updated); // Column G: last_updated
      return jsonResponse({ ok: true });
    }

    if (body.action === 'updateBookingStatus') {
      const sheet = ss.getSheetByName('Bookings');
      const data = sheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(body.booking_id)) {
          const cafeId = String(data[i][1]);
          const check = verifyCafePin(ss, cafeId, body.staff_pin);
          if (!check.valid) {
            return jsonResponse({ ok: false, error: 'Sai mã PIN nhân viên của quán' });
          }
          sheet.getRange(i + 1, 9).setValue(body.booking_status); // Column I: booking_status
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: 'Không tìm thấy đơn đặt bàn' });
    }

    return jsonResponse({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
