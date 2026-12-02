import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Coffee,
  MapPin,
  Plug,
  QrCode,
  Users,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import type { Booking, Cafe, CafeStatus } from '../types.ts';

interface CafeDetailModalProps {
  cafe: Cafe;
  userEmail: string;
  onUpdateEmail: (email: string) => void;
  onClose: () => void;
  onBook: (input: Omit<Booking, 'booking_id' | 'booking_status'>) => Promise<void>;
  onCheckIn: (status: CafeStatus, email: string) => Promise<void>;
}

const STATUS_BADGE: Record<CafeStatus, string> = {
  Xanh: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Vàng: 'bg-amber-100 text-amber-800 border-amber-200',
  Đỏ: 'bg-red-100 text-red-800 border-red-200',
};

const STATUS_LABEL: Record<CafeStatus, string> = {
  Xanh: 'Rộng rãi (<40%)',
  Vàng: 'Sắp đầy (40–75%)',
  Đỏ: 'Hết chỗ (>75%)',
};

export function CafeDetailModal({
  cafe,
  userEmail,
  onUpdateEmail,
  onClose,
  onBook,
  onCheckIn,
}: CafeDetailModalProps) {
  const [mode, setMode] = useState<'detail' | 'book' | 'checkin'>('detail');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Booking form state
  const [userName, setUserName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [guestsCount, setGuestsCount] = useState(1);
  const [arrivalTime, setArrivalTime] = useState('14:30');
  const [drinkOrder, setDrinkOrder] = useState('1 Bạc xỉu đá');
  const [paymentProof, setPaymentProof] = useState('');

  // Check-in state
  const [checkInEmail, setCheckInEmail] = useState(userEmail);
  const [reportedStatus, setReportedStatus] = useState<CafeStatus>(cafe.status);

  async function handleBookSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await onBook({
        cafe_id: cafe.cafe_id,
        user_name: userName.trim(),
        user_phone: userPhone.trim(),
        guests_count: guestsCount,
        arrival_time: arrivalTime,
        drink_order: drinkOrder.trim(),
        payment_proof: paymentProof.trim() || 'Đã chuyển khoản VietQR',
      });
      setFeedback({ type: 'ok', text: 'Đã gửi yêu cầu giữ bàn! Quán sẽ xác nhận trong ít phút.' });
      setMode('detail');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi đặt bàn.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckInSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = checkInEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setFeedback({ type: 'err', text: 'Vui lòng nhập email để nhận +10 điểm tích lũy.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      onUpdateEmail(cleanEmail);
      await onCheckIn(reportedStatus, cleanEmail);
      setFeedback({ type: 'ok', text: `Check-in thành công (+10 điểm cho ${cleanEmail})!` });
      setMode('detail');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Có lỗi xảy ra khi check-in.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết quán ${cafe.name}`}
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="relative h-48 w-full bg-[#EFE7DE]">
          <img
            src={cafe.image_url}
            alt={cafe.name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#1F1A17] shadow-md transition hover:bg-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <span
            className={`absolute bottom-3 left-3 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold shadow-xs ${STATUS_BADGE[cafe.status]}`}
          >
            {cafe.status} — {STATUS_LABEL[cafe.status]}
          </span>
        </div>

        <div className="space-y-5 p-5">
          <div>
            <h2 className="text-xl font-bold text-[#1F1A17]">{cafe.name}</h2>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-[#6B5B51]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8D6E63]" />
              <span>{cafe.address}</span>
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#8D7B70]">
              <Clock className="h-3.5 w-3.5" />
              Cập nhật lần cuối: {cafe.last_updated}
            </p>
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${feedback.type === 'ok' ? 'text-emerald-600' : 'text-red-600'}`}
              />
              <span>{feedback.text}</span>
            </div>
          )}

          {mode === 'detail' && (
            <>
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EFE7DE] bg-[#FAF7F2] p-3.5 text-sm">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-[#6D4C41]" />
                  <div>
                    <div className="text-xs text-[#8D7B70]">Độ ồn</div>
                    <div className="font-medium">{cafe.noise_level}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Plug className="h-4 w-4 text-[#6D4C41]" />
                  <div>
                    <div className="text-xs text-[#8D7B70]">Ổ cắm điện</div>
                    <div className="font-medium">{cafe.power_outlets}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Wifi className="h-4 w-4 text-[#6D4C41]" />
                  <div>
                    <div className="text-xs text-[#8D7B70]">Wi-Fi</div>
                    <div className="font-medium">{cafe.wifi_speed}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Coffee className="h-4 w-4 text-[#6D4C41]" />
                  <div>
                    <div className="text-xs text-[#8D7B70]">Giá đồ uống</div>
                    <div className="font-medium">{cafe.price_range}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#6D4C41]" />
                  <div>
                    <div className="text-xs text-[#8D7B70]">Sức chứa / Bàn nhóm</div>
                    <div className="font-medium">
                      ~{cafe.max_capacity} chỗ • {cafe.group_table ? 'Có bàn nhóm' : 'Không'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#6D4C41]" />
                  <div>
                    <div className="text-xs text-[#8D7B70]">Mở xuyên đêm</div>
                    <div className="font-medium">{cafe.open_247 ? 'Mở 24/7' : 'Giờ hành chính'}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setFeedback(null);
                    setMode('book');
                  }}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#3E2723] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5D4037] cursor-pointer"
                >
                  <QrCode className="h-4 w-4" />
                  Đặt giữ bàn (Kèm 1 nước)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedback(null);
                    setMode('checkin');
                  }}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#D7CCC8] bg-white px-4 py-2.5 text-sm font-semibold text-[#3E2723] transition hover:bg-[#FAF7F2] cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Check-in nhận +10 điểm
                </button>
              </div>
            </>
          )}

          {mode === 'book' && (
            <form onSubmit={handleBookSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-[#1F1A17]">Đặt giữ bàn kèm 1 đồ uống (giữ tối đa 30 phút)</h3>
                <button
                  type="button"
                  onClick={() => setMode('detail')}
                  className="text-xs font-medium text-[#6D4C41] underline cursor-pointer"
                >
                  Quay lại
                </button>
              </div>

              {cafe.vietqr_url && (
                <div className="flex items-center gap-3 rounded-xl border border-[#EFE7DE] bg-[#FAF7F2] p-3">
                  <img
                    src={cafe.vietqr_url}
                    alt={`Mã VietQR ${cafe.name}`}
                    className="h-24 w-24 rounded-lg border border-white bg-white object-contain"
                  />
                  <div className="text-xs text-[#6B5B51]">
                    <p className="font-semibold text-[#1F1A17]">Quét mã VietQR của quán</p>
                    <p className="mt-1">Chuyển khoản trước 1 ly nước theo thực đơn quán, sau đó nhập link/mã giao dịch bên dưới để quán xác nhận giữ bàn.</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-[#4E342E]">
                  Họ tên sinh viên
                  <input
                    required
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm text-[#1F1A17] focus:border-[#3E2723] focus:outline-none"
                  />
                </label>
                <label className="block text-xs font-medium text-[#4E342E]">
                  Số điện thoại / Zalo
                  <input
                    required
                    placeholder="VD: 0912345678"
                    value={userPhone}
                    onChange={(e) => setUserPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm text-[#1F1A17] focus:border-[#3E2723] focus:outline-none"
                  />
                </label>
                <label className="block text-xs font-medium text-[#4E342E]">
                  Số lượng người
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={guestsCount}
                    onChange={(e) => setGuestsCount(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm text-[#1F1A17] focus:border-[#3E2723] focus:outline-none"
                  />
                </label>
                <label className="block text-xs font-medium text-[#4E342E]">
                  Giờ dự kiến có mặt
                  <input
                    type="time"
                    required
                    value={arrivalTime}
                    onChange={(e) => setArrivalTime(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm text-[#1F1A17] focus:border-[#3E2723] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-[#4E342E]">
                Đồ uống đặt trước
                <input
                  required
                  value={drinkOrder}
                  onChange={(e) => setDrinkOrder(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm text-[#1F1A17] focus:border-[#3E2723] focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-[#4E342E]">
                Mã giao dịch VietQR / 4 số cuối tài khoản chuyển khoản
                <input
                  required
                  placeholder="VD: FT24336... hoặc 4 số cuối STK 8899"
                  value={paymentProof}
                  onChange={(e) => setPaymentProof(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm text-[#1F1A17] focus:border-[#3E2723] focus:outline-none"
                />
                <span className="mt-1 block text-[11px] font-normal text-[#8D7B70]">
                  Giúp nhân viên quán đối chiếu nhanh giao dịch ngay trên điện thoại mà không cần tải ảnh lên.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-11 rounded-xl bg-[#3E2723] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5D4037] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Đang gửi đơn...' : 'Xác nhận gửi đơn giữ bàn'}
              </button>
            </form>
          )}

          {mode === 'checkin' && (
            <form onSubmit={handleCheckInSubmit} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-[#1F1A17]">Xác nhận mật độ thực tế tại quán (+10 điểm)</h3>
                <button
                  type="button"
                  onClick={() => setMode('detail')}
                  className="text-xs font-medium text-[#6D4C41] underline cursor-pointer"
                >
                  Quay lại
                </button>
              </div>

              <label className="block text-xs font-medium text-[#4E342E]">
                Email sinh viên tích điểm
                <input
                  type="email"
                  required
                  placeholder="VD: tenban@hust.edu.vn"
                  value={checkInEmail}
                  onChange={(e) => setCheckInEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D7CCC8] px-3 py-2 text-sm text-[#1F1A17] focus:border-[#3E2723] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-3 gap-2.5">
                {(['Xanh', 'Vàng', 'Đỏ'] as CafeStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setReportedStatus(st)}
                    className={`min-h-12 rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                      reportedStatus === st
                        ? 'border-[#3E2723] bg-[#FAF7F2] text-[#1F1A17]'
                        : 'border-[#EFE7DE] bg-white text-[#6B5B51] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <div>{st}</div>
                    <div className="text-[11px] font-normal">
                      {st === 'Xanh' ? '<40%' : st === 'Vàng' ? '40–75%' : '>75%'}
                    </div>
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-11 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Đang ghi nhận...' : 'Gửi Check-in & nhận +10 điểm'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
