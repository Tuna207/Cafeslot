import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  Coffee,
  Compass,
  KeyRound,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  Plug,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Volume2,
  Wifi,
} from 'lucide-react';
import {
  IS_LIVE_SHEETS,
  createBooking,
  createCheckIn,
  fetchDatabase,
  fetchStaffBookings,
  fetchStudentPoints,
  loadCachedDatabase,
  updateBookingStatus,
  updateCafeStatus,
} from './api.ts';
import { CafeDetailModal } from './components/CafeDetailModal.tsx';
import { CafeMap } from './components/CafeMap.tsx';
import { filterCafes, formatNowTimestamp } from './logic.ts';
import type { Booking, Cafe, CafeFilters, CafeStatus, DatabaseState } from './types.ts';

type TabKey = 'explore' | 'history' | 'staff';

const STATUS_STYLE: Record<CafeStatus, string> = {
  Xanh: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Vàng: 'bg-amber-100 text-amber-800 border-amber-200',
  Đỏ: 'bg-red-100 text-red-800 border-red-200',
};

const VOUCHERS = [
  { id: 'V1', title: 'Giảm 15% đồ uống khung giờ thấp điểm (9h–11h)', points: 100 },
  { id: 'V2', title: 'Miễn phí nâng size ly + ưu tiên bàn ổ cắm', points: 200 },
  { id: 'V3', title: 'Tặng 1 ly nước bất kỳ tại quán đối tác Bách – Kinh – Xây', points: 500 },
];

export default function App() {
  const [tab, setTab] = useState<TabKey>('explore');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [db, setDb] = useState<DatabaseState | null>(() => loadCachedDatabase());
  const [loading, setLoading] = useState(true);
  const statusSeqRef = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [selectedCafeId, setSelectedCafeId] = useState<string | null>(null);

  // Active student identity saved in browser localStorage (no public user email list exposed)
  const [studentEmail, setStudentEmail] = useState(() => {
    try {
      return localStorage.getItem('cafeslot_student_email') || '';
    } catch {
      return '';
    }
  });
  const [emailDraft, setEmailDraft] = useState(studentEmail);
  const [totalPoints, setTotalPoints] = useState(0);

  // Explore filters
  const [filters, setFilters] = useState<CafeFilters>({
    query: '',
    onlyGreen: false,
    quiet: false,
    groupTable: false,
    manyOutlets: false,
    open247: false,
  });

  // Staff portal state
  const [staffCafeId, setStaffCafeId] = useState('CF01');
  const [staffPinInput, setStaffPinInput] = useState('');
  const [unlockedCafeId, setUnlockedCafeId] = useState<string | null>(null);
  const [staffBookings, setStaffBookings] = useState<Booking[]>([]);
  const [staffMessage, setStaffMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [staffUnlocking, setStaffUnlocking] = useState(false);
  const [staffRefreshing, setStaffRefreshing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<CafeStatus | null>(null);
  const [updatingBookingIds, setUpdatingBookingIds] = useState<Record<string, boolean>>({});

  function saveStudentEmail(email: string) {
    const clean = email.trim().toLowerCase();
    setStudentEmail(clean);
    setEmailDraft(clean);
    try {
      localStorage.setItem('cafeslot_student_email', clean);
    } catch {
      // Ignore storage errors in private browsing.
    }
  }

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDatabase();
      setDb(data);
      if (unlockedCafeId && staffPinInput.trim()) {
        try {
          const list = await fetchStaffBookings(data, unlockedCafeId, staffPinInput.trim());
          setStaffBookings(list);
        } catch {
          // Keep existing staff bookings if background refresh fails.
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const checkIns = db?.checkIns;
  useEffect(() => {
    if (!checkIns || !studentEmail) {
      setTotalPoints(0);
      return;
    }
    let cancelled = false;
    void fetchStudentPoints(checkIns, studentEmail)
      .then((pts) => {
        if (!cancelled) setTotalPoints(pts);
      })
      .catch(() => {
        if (!cancelled) setTotalPoints(0);
      });
    return () => {
      cancelled = true;
    };
  }, [checkIns, studentEmail]);

  const filteredCafes = useMemo(
    () => (db ? filterCafes(db.cafes, filters) : []),
    [db, filters],
  );

  const selectedCafe: Cafe | null = useMemo(
    () => (db && selectedCafeId ? db.cafes.find((c) => c.cafe_id === selectedCafeId) ?? null : null),
    [db, selectedCafeId],
  );

  const unlockedCafe = useMemo(
    () => (db && unlockedCafeId ? db.cafes.find((c) => c.cafe_id === unlockedCafeId) ?? null : null),
    [db, unlockedCafeId],
  );

  async function handleUnlockStaff(e?: FormEvent) {
    e?.preventDefault();
    if (!db || staffUnlocking) return;
    const pin = staffPinInput.trim();
    if (!pin) {
      setStaffMessage({ type: 'err', text: 'Vui lòng nhập mã PIN 4 số của quán.' });
      return;
    }
    setStaffUnlocking(true);
    setStaffMessage(null);
    try {
      // Single round-trip: getStaffBookings validates staff_pin and returns bookings together.
      const list = await fetchStaffBookings(db, staffCafeId, pin);
      setStaffBookings(list);
      setUnlockedCafeId(staffCafeId);
    } catch (err) {
      setStaffMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Sai mã PIN 4 số của quán.',
      });
    } finally {
      setStaffUnlocking(false);
    }
  }

  async function handleRefreshStaffBookings() {
    if (!db || !unlockedCafeId || staffRefreshing) return;
    setStaffRefreshing(true);
    setStaffMessage(null);
    try {
      const list = await fetchStaffBookings(db, unlockedCafeId, staffPinInput.trim());
      setStaffBookings(list);
    } catch (err) {
      setStaffMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể làm mới danh sách đơn.',
      });
    } finally {
      setStaffRefreshing(false);
    }
  }

  async function handleOneTapStatus(status: CafeStatus) {
    if (!db || !unlockedCafe) return;
    if (unlockedCafe.status === status) return;

    const seq = ++statusSeqRef.current;
    const prevStatus = unlockedCafe.status;
    const prevUpdated = unlockedCafe.last_updated;
    const cafeId = unlockedCafe.cafe_id;
    const cafeName = unlockedCafe.name;
    const nextUpdated = formatNowTimestamp();

    // Non-blocking Optimistic UI (latest-wins): buttons stay immediately clickable.
    setUpdatingStatus(status);
    setStaffMessage(null);
    setDb((prev) =>
      prev
        ? {
            ...prev,
            cafes: prev.cafes.map((c) =>
              c.cafe_id === cafeId ? { ...c, status, last_updated: nextUpdated } : c,
            ),
          }
        : prev,
    );

    try {
      await updateCafeStatus(db, cafeId, status, staffPinInput.trim(), nextUpdated);
      if (statusSeqRef.current === seq) {
        setStaffMessage({ type: 'ok', text: `Đã cập nhật ${cafeName} sang trạng thái "${status}".` });
      }
    } catch (err) {
      // Only rollback if no newer click superseded this request.
      if (statusSeqRef.current === seq) {
        setDb((prev) =>
          prev
            ? {
                ...prev,
                cafes: prev.cafes.map((c) =>
                  c.cafe_id === cafeId ? { ...c, status: prevStatus, last_updated: prevUpdated } : c,
                ),
              }
            : prev,
        );
        setStaffMessage({
          type: 'err',
          text: err instanceof Error ? err.message : 'Cập nhật trạng thái thất bại.',
        });
      }
    } finally {
      if (statusSeqRef.current === seq) {
        setUpdatingStatus(null);
      }
    }
  }

  async function handleConfirmBooking(bookingId: string, nextStatus: 'Đã giữ bàn' | 'Hoàn thành') {
    if (!db || !unlockedCafeId || updatingBookingIds[bookingId]) return;
    const prevBooking = staffBookings.find((b) => b.booking_id === bookingId);
    if (!prevBooking) return;
    const prevStatus = prevBooking.booking_status;

    // Optimistic UI update scoped to this booking only (other buttons stay interactive).
    setUpdatingBookingIds((prev) => ({ ...prev, [bookingId]: true }));
    setStaffMessage(null);
    setStaffBookings((prev) =>
      prev.map((b) => (b.booking_id === bookingId ? { ...b, booking_status: nextStatus } : b)),
    );
    setDb((prev) =>
      prev
        ? {
            ...prev,
            bookings: prev.bookings.map((b) =>
              b.booking_id === bookingId ? { ...b, booking_status: nextStatus } : b,
            ),
          }
        : prev,
    );

    try {
      await updateBookingStatus(db, bookingId, nextStatus, staffPinInput.trim());
      setStaffMessage({ type: 'ok', text: `Đơn ${bookingId} đã chuyển sang "${nextStatus}".` });
    } catch (err) {
      // Rollback this booking on failure.
      setStaffBookings((prev) =>
        prev.map((b) => (b.booking_id === bookingId ? { ...b, booking_status: prevStatus } : b)),
      );
      setDb((prev) =>
        prev
          ? {
              ...prev,
              bookings: prev.bookings.map((b) =>
                b.booking_id === bookingId ? { ...b, booking_status: prevStatus } : b,
              ),
            }
          : prev,
      );
      setStaffMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể cập nhật đơn.',
      });
    } finally {
      setUpdatingBookingIds((prev) => {
        const copy = { ...prev };
        delete copy[bookingId];
        return copy;
      });
    }
  }

  function toggleFilter(key: keyof Omit<CafeFilters, 'query'>) {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="min-h-screen pb-20 md:pb-10">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E8DFD5] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3E2723] text-white shadow-xs">
              <Coffee className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#1F1A17]">CafeSlot</h1>
              <p className="text-[11px] text-[#7D6B60]">Cà phê học bài Bách – Kinh – Xây</p>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng chính">
            {[
              { id: 'explore' as TabKey, label: 'Khám phá', icon: Compass },
              { id: 'history' as TabKey, label: 'Lịch sử & Điểm thưởng', icon: Award },
              { id: 'staff' as TabKey, label: 'Cổng Nhân Viên', icon: ShieldCheck },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#3E2723] text-white'
                      : 'text-[#5D4037] hover:bg-[#FAF7F2]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className={`hidden rounded-full border px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
                IS_LIVE_SHEETS
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {IS_LIVE_SHEETS ? 'Google Sheets Live' : 'Chế độ Demo cục bộ'}
            </span>
            <button
              type="button"
              onClick={() => void loadData()}
              aria-label="Làm mới dữ liệu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8DFD5] bg-white text-[#5D4037] transition hover:bg-[#FAF7F2] cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6">
        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* TAB 1: KHÁM PHÁ */}
        {tab === 'explore' && (
          <section className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8D7B70]" />
                <input
                  type="search"
                  placeholder="Tìm tên quán, đường Trần Đại Nghĩa, Tạ Quang Bửu..."
                  value={filters.query}
                  onChange={(e) => setFilters((p) => ({ ...p, query: e.target.value }))}
                  className="w-full min-h-11 rounded-xl border border-[#E0D5C8] bg-white pr-4 pl-10 text-sm text-[#1F1A17] placeholder:text-[#9A8A80] focus:border-[#3E2723] focus:outline-none"
                />
              </div>

              <div className="inline-flex rounded-xl border border-[#E0D5C8] bg-white p-1 self-start">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition cursor-pointer ${
                    viewMode === 'list' ? 'bg-[#3E2723] text-white' : 'text-[#5D4037] hover:bg-[#FAF7F2]'
                  }`}
                >
                  <List className="h-4 w-4" />
                  Danh sách
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition cursor-pointer ${
                    viewMode === 'map' ? 'bg-[#3E2723] text-white' : 'text-[#5D4037] hover:bg-[#FAF7F2]'
                  }`}
                >
                  <MapIcon className="h-4 w-4" />
                  Bản đồ
                </button>
              </div>
            </div>

            {/* Quick Filters */}
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'onlyGreen' as const, label: 'Chỉ quán Xanh' },
                { key: 'quiet' as const, label: 'Rất yên tĩnh' },
                { key: 'groupTable' as const, label: 'Có bàn nhóm' },
                { key: 'manyOutlets' as const, label: 'Nhiều ổ cắm' },
                { key: 'open247' as const, label: 'Mở 24/7' },
              ].map((chip) => {
                const active = filters[chip.key];
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => toggleFilter(chip.key)}
                    className={`min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-[#3E2723] bg-[#3E2723] text-white'
                        : 'border-[#E0D5C8] bg-white text-[#5D4037] hover:bg-[#FAF7F2]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {viewMode === 'map' ? (
              <CafeMap cafes={filteredCafes} onSelectCafe={(c) => setSelectedCafeId(c.cafe_id)} />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredCafes.map((cafe) => (
                  <article
                    key={cafe.cafe_id}
                    onClick={() => setSelectedCafeId(cafe.cafe_id)}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8DFD5] bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                  >
                    <div className="relative h-44 w-full bg-[#EFE7DE]">
                      <img
                        src={cafe.image_url}
                        alt={cafe.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                      <span
                        className={`absolute top-3 left-3 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-xs ${STATUS_STYLE[cafe.status]}`}
                      >
                        {cafe.status}
                      </span>
                      {cafe.open_247 && (
                        <span className="absolute top-3 right-3 rounded-full bg-[#1F1A17]/80 px-2.5 py-1 text-[11px] font-semibold text-white">
                          24/7
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                      <div>
                        <h2 className="line-clamp-1 text-base font-bold text-[#1F1A17]">{cafe.name}</h2>
                        <p className="mt-1 line-clamp-2 flex items-start gap-1 text-xs text-[#6B5B51]">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8D6E63]" />
                          <span>{cafe.address}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px] text-[#5D4037]">
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FAF7F2] px-2 py-1">
                          <Volume2 className="h-3 w-3" /> {cafe.noise_level}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FAF7F2] px-2 py-1">
                          <Plug className="h-3 w-3" /> {cafe.power_outlets}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FAF7F2] px-2 py-1">
                          <Wifi className="h-3 w-3" /> {cafe.wifi_speed}
                        </span>
                        {cafe.group_table && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#FAF7F2] px-2 py-1">
                            <Users className="h-3 w-3" /> Bàn nhóm
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between border-t border-[#F3ECE4] pt-2.5 text-xs">
                        <span className="font-semibold text-[#3E2723]">{cafe.price_range}</span>
                        <span className="flex items-center gap-1 text-[#8D7B70]">
                          <Clock className="h-3 w-3" /> {cafe.last_updated.slice(11, 16) || cafe.last_updated}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
                {!loading && filteredCafes.length === 0 && (
                  <p className="col-span-full rounded-2xl border border-dashed border-[#D7CCC8] bg-white p-8 text-center text-sm text-[#6B5B51]">
                    Không tìm thấy quán nào khớp bộ lọc hiện tại.
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: LỊCH SỬ & ĐIỂM THƯỞNG */}
        {tab === 'history' && db && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-2xl bg-gradient-to-br from-[#3E2723] to-[#5D4037] p-5 text-white shadow-sm md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-amber-200">Điểm thưởng tích lũy</p>
                    <p className="mt-1 text-4xl font-bold">{totalPoints} điểm</p>
                    <p className="mt-1 text-xs text-white/80">Mỗi lượt Check-in xác nhận chỗ trống cộng +10 điểm</p>
                  </div>
                  <Award className="h-12 w-12 text-amber-300" />
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveStudentEmail(emailDraft);
                  }}
                  className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
                >
                  <label className="block flex-1 max-w-xs text-xs text-white/85">
                    Email sinh viên của bạn để tra cứu &amp; tích điểm:
                    <input
                      type="email"
                      required
                      placeholder="VD: tenban@hust.edu.vn"
                      value={emailDraft}
                      onChange={(e) => setEmailDraft(e.target.value)}
                      className="mt-1 block w-full min-h-10 rounded-lg bg-white/15 px-3 py-2 text-sm text-white placeholder:text-white/60 focus:bg-white/20 focus:outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    className="min-h-10 rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-[#1F1A17] transition hover:bg-amber-300 cursor-pointer"
                  >
                    Tra cứu điểm
                  </button>
                </form>
              </div>

              <div className="rounded-2xl border border-[#E8DFD5] bg-white p-5">
                <h2 className="text-sm font-bold text-[#1F1A17]">Đổi Voucher giờ thấp điểm</h2>
                <ul className="mt-3 space-y-2.5">
                  {VOUCHERS.map((v) => {
                    const canRedeem = totalPoints >= v.points;
                    return (
                      <li
                        key={v.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#EFE7DE] bg-[#FAF7F2] p-2.5 text-xs"
                      >
                        <span className="text-[#4E342E]">{v.title}</span>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 font-semibold ${
                            canRedeem ? 'bg-emerald-600 text-white' : 'bg-[#E8DFD5] text-[#6B5B51]'
                          }`}
                        >
                          {v.points}đ
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E8DFD5] bg-white p-5">
              <h2 className="text-base font-bold text-[#1F1A17]">Đơn đặt giữ bàn gần đây</h2>
              <div className="mt-3 divide-y divide-[#F3ECE4]">
                {db.bookings.map((b) => {
                  const cafe = db.cafes.find((c) => c.cafe_id === b.cafe_id);
                  return (
                    <div key={b.booking_id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#3E2723]">{b.booking_id}</span>
                          <span className="text-sm font-semibold text-[#1F1A17]">{cafe?.name ?? b.cafe_id}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#6B5B51]">
                          {b.user_name} • {b.guests_count} người • Đến lúc {b.arrival_time} • {b.drink_order}
                        </p>
                      </div>
                      <span className="self-start rounded-full border border-[#E0D5C8] bg-[#FAF7F2] px-3 py-1 text-xs font-semibold text-[#3E2723] sm:self-center">
                        {b.booking_status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: CỔNG NHÂN VIÊN */}
        {tab === 'staff' && db && (
          <section className="mx-auto max-w-2xl space-y-5">
            {!unlockedCafe ? (
              <div className="rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="h-5 w-5 text-[#3E2723]" />
                  <h2 className="text-lg font-bold text-[#1F1A17]">Cổng Nhân Viên — Đăng nhập quán</h2>
                </div>
                <p className="mt-1 text-sm text-[#6B5B51]">
                  Chọn quán đối tác và nhập mã PIN 4 số để mở Bảng điều khiển 1 chạm.
                </p>

                <form onSubmit={(e) => void handleUnlockStaff(e)} className="mt-4 space-y-3.5">
                  <label className="block text-xs font-semibold text-[#4E342E]">
                    Chọn quán
                    <select
                      value={staffCafeId}
                      onChange={(e) => setStaffCafeId(e.target.value)}
                      disabled={staffUnlocking}
                      className="mt-1 w-full min-h-11 rounded-xl border border-[#D7CCC8] bg-white px-3 text-sm text-[#1F1A17] disabled:opacity-60"
                    >
                      {db.cafes.map((c) => (
                        <option key={c.cafe_id} value={c.cafe_id}>
                          {c.cafe_id} — {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs font-semibold text-[#4E342E]">
                    Mã PIN 4 số của quán
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Nhập mã PIN..."
                      value={staffPinInput}
                      onChange={(e) => setStaffPinInput(e.target.value)}
                      disabled={staffUnlocking}
                      className="mt-1 w-full min-h-11 rounded-xl border border-[#D7CCC8] px-3 text-sm text-[#1F1A17] disabled:opacity-60"
                    />
                  </label>

                  {staffMessage && (
                    <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{staffMessage.text}</p>
                  )}

                  <button
                    type="submit"
                    disabled={staffUnlocking}
                    className="flex w-full min-h-11 items-center justify-center gap-2 rounded-xl bg-[#3E2723] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5D4037] disabled:opacity-70 cursor-pointer"
                  >
                    {staffUnlocking && <Loader2 className="h-4 w-4 animate-spin" />}
                    {staffUnlocking ? 'Đang xác thực...' : 'Vào bảng điều khiển 1 chạm'}
                  </button>
                </form>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#8D6E63]">
                        1-Tap Dashboard • {unlockedCafe.cafe_id}
                      </span>
                      <h2 className="mt-0.5 text-xl font-bold text-[#1F1A17]">{unlockedCafe.name}</h2>
                      <p className="mt-1 text-xs text-[#6B5B51]">
                        Trạng thái hiện tại: <strong>{unlockedCafe.status}</strong> (cập nhật: {unlockedCafe.last_updated})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUnlockedCafeId(null);
                        setStaffPinInput('');
                        setStaffMessage(null);
                      }}
                      className="rounded-lg border border-[#D7CCC8] px-3 py-1.5 text-xs font-semibold text-[#5D4037] hover:bg-[#FAF7F2] cursor-pointer"
                    >
                      Đổi quán
                    </button>
                  </div>

                  {staffMessage && (
                    <div
                      className={`mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                        staffMessage.type === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {staffMessage.type === 'ok' ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                      )}
                      <span>{staffMessage.text}</span>
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => void handleOneTapStatus('Xanh')}
                      className={`min-h-24 rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                        unlockedCafe.status === 'Xanh'
                          ? 'border-emerald-700 bg-emerald-600 text-white shadow-md'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-base font-bold">
                        <span>RỘNG RÃI</span>
                        {updatingStatus === 'Xanh' && <Loader2 className="h-4 w-4 animate-spin" />}
                      </div>
                      <div className="mt-1 text-xs opacity-90">
                        {updatingStatus === 'Xanh' ? 'Đang đồng bộ...' : '< 40% chỗ ngồi'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleOneTapStatus('Vàng')}
                      className={`min-h-24 rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                        unlockedCafe.status === 'Vàng'
                          ? 'border-amber-700 bg-amber-500 text-white shadow-md'
                          : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-base font-bold">
                        <span>SẮP ĐẦY</span>
                        {updatingStatus === 'Vàng' && <Loader2 className="h-4 w-4 animate-spin" />}
                      </div>
                      <div className="mt-1 text-xs opacity-90">
                        {updatingStatus === 'Vàng' ? 'Đang đồng bộ...' : '40% – 75% chỗ ngồi'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleOneTapStatus('Đỏ')}
                      className={`min-h-24 rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                        unlockedCafe.status === 'Đỏ'
                          ? 'border-red-700 bg-red-600 text-white shadow-md'
                          : 'border-red-200 bg-red-50 text-red-900 hover:bg-red-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-base font-bold">
                        <span>HẾT CHỖ</span>
                        {updatingStatus === 'Đỏ' && <Loader2 className="h-4 w-4 animate-spin" />}
                      </div>
                      <div className="mt-1 text-xs opacity-90">
                        {updatingStatus === 'Đỏ' ? 'Đang đồng bộ...' : '> 75% chỗ ngồi'}
                      </div>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#1F1A17]">Đơn đặt giữ bàn tại quán</h3>
                    <button
                      type="button"
                      disabled={staffRefreshing}
                      onClick={() => void handleRefreshStaffBookings()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCC8] px-3 py-1.5 text-xs font-semibold text-[#5D4037] transition hover:bg-[#FAF7F2] disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${staffRefreshing ? 'animate-spin' : ''}`} />
                      {staffRefreshing ? 'Đang tải...' : 'Làm mới đơn'}
                    </button>
                  </div>
                  <div className="mt-3 divide-y divide-[#F3ECE4]">
                    {staffBookings.length === 0 ? (
                      <p className="py-4 text-sm text-[#6B5B51]">Chưa có đơn đặt giữ bàn nào cho quán này.</p>
                    ) : (
                      staffBookings.map((b) => {
                        const isBookingBusy = Boolean(updatingBookingIds[b.booking_id]);
                        return (
                          <div key={b.booking_id} className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-[#3E2723]">{b.booking_id}</span>
                                <span className="text-sm font-semibold">{b.user_name}</span>
                                <span className="text-xs text-[#6B5B51]">({b.user_phone})</span>
                              </div>
                              <p className="mt-0.5 text-xs text-[#6B5B51]">
                                {b.guests_count} người • {b.arrival_time} • {b.drink_order}
                              </p>
                              {b.payment_proof && (
                                <p className="mt-0.5 text-[11px] text-[#8D6E63]">
                                  Mã GD / CK: {b.payment_proof}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {b.booking_status === 'Chờ xác nhận' ? (
                                <button
                                  type="button"
                                  disabled={isBookingBusy}
                                  onClick={() => void handleConfirmBooking(b.booking_id, 'Đã giữ bàn')}
                                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-70 cursor-pointer"
                                >
                                  {isBookingBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                  {isBookingBusy ? 'Đang lưu...' : 'Xác nhận giữ bàn'}
                                </button>
                              ) : b.booking_status === 'Đã giữ bàn' ? (
                                <button
                                  type="button"
                                  disabled={isBookingBusy}
                                  onClick={() => void handleConfirmBooking(b.booking_id, 'Hoàn thành')}
                                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D7CCC8] bg-white px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF7F2] disabled:opacity-70 cursor-pointer"
                                >
                                  {isBookingBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                  {isBookingBusy ? 'Đang lưu...' : 'Đánh dấu hoàn thành'}
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] px-3 py-1 text-xs font-semibold text-[#6B5B51]">
                                  {isBookingBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                                  {b.booking_status}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-3 border-t border-[#E8DFD5] bg-white md:hidden"
        aria-label="Điều hướng di động"
      >
        {[
          { id: 'explore' as TabKey, label: 'Khám phá', icon: Compass },
          { id: 'history' as TabKey, label: 'Điểm & Đơn', icon: Award },
          { id: 'staff' as TabKey, label: 'Nhân viên', icon: ShieldCheck },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
                active ? 'text-[#3E2723]' : 'text-[#8D7B70]'
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Cafe Detail Modal */}
      {selectedCafe && db && (
        <CafeDetailModal
          cafe={selectedCafe}
          userEmail={studentEmail}
          onUpdateEmail={saveStudentEmail}
          onClose={() => setSelectedCafeId(null)}
          onBook={async (input) => {
            const next = await createBooking(db, input);
            setDb(next);
          }}
          onCheckIn={async (status, email) => {
            const next = await createCheckIn(db, {
              cafe_id: selectedCafe.cafe_id,
              user_email: email,
              reported_status: status,
            });
            setDb(next);
          }}
        />
      )}
    </div>
  );
}
