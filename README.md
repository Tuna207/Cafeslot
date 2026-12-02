# ☕ CafeSlot — Nền tảng Tìm & Đặt Chỗ Ngồi Quán Cà Phê Học Bài (MVP)

**CafeSlot** là ứng dụng Web App giúp sinh viên và người đi làm xem trước mật độ chỗ trống tại các quán cà phê học bài theo thời gian thực (không cần trực tiếp đến quán), lọc đúng tiện ích học tập (độ yên tĩnh, ổ cắm điện, bàn học nhóm) và đặt giữ chỗ kèm 1 đồ uống.

> **Phạm vi MVP (4 tuần):** Triển khai thí điểm tại cụm trường đại học **Bách – Kinh – Xây (Hà Nội)** với 15 quán cà phê học bài, tối ưu chi phí vận hành bằng kiến trúc No-code ở Giai đoạn 1 và kiểm chứng giải pháp tự động hóa bằng **đếm thiết bị kết nối Wi-Fi (Wi-Fi Occupancy PoC)** cho Giai đoạn 2.

---

## 1. Kiến trúc hệ thống (System Architecture)

Hệ thống được thiết kế theo lộ trình 2 giai đoạn nhằm giải quyết bài toán chi phí và tốc độ ra mắt (Time-to-Market):

### Giai đoạn 1: MVP Vận hành thực tế (No-code — Chi phí 0đ)
```text
[Sinh viên (B2C)] ──┐
                    ├──► [Glide Web App (Frontend)] ◄──► [Google Sheets (Database)]
[Nhân viên (B2B)] ──┘              │
                                   ▼
                        [VietQR / Zalo Notification]
                        (Xác nhận đặt giữ bàn kèm nước)
```

* **Frontend:** [Glide Apps](https://www.glideapps.com/) (xuất bản dạng PWA/Web App chạy trực tiếp trên trình duyệt điện thoại, không cần tải từ App Store/CH Play).
* **Database:** Google Sheets (đồng bộ dữ liệu 2 chiều gần như thời gian thực).
* **Thanh toán & Thông báo:** Mã VietQR tĩnh/động kết hợp Google Form / Zalo để xác nhận đơn giữ bàn trong 20–30 phút.

### Giai đoạn 2: Tự động hóa cập nhật chỗ trống (Đếm thiết bị kết nối Wi-Fi — PoC)
```text
[Router Wi-Fi tại quán] ──(Truy vấn mỗi 5 phút)──► [Script / Agent cục bộ]
                                                          │
                                         (Lọc thiết bị quán & quy đổi % lấp đầy)
                                                          │
                                               (Xuất trạng thái: Xanh/Vàng/Đỏ)
                                                          ▼
                                               [API cập nhật Database]
```

* **Cơ chế ước lượng mật độ:** Định kỳ mỗi 5 phút, script chạy cục bộ (trên máy tính thu ngân hoặc thiết bị nhỏ nối mạng LAN) đọc số lượng thiết bị đang hoạt động (`active clients`) từ Router qua SNMP / Router API / bảng ARP, loại trừ các thiết bị cố định của quán (máy POS, loa, điện thoại nhân viên), sau đó chia cho hệ số thiết bị trung bình mỗi khách (mặc định `1.5–1.8` thiết bị/sinh viên gồm điện thoại + laptop) và đối chiếu với sức chứa quán để phân loại `Xanh / Vàng / Đỏ`.
* **Nguyên tắc bảo mật & quyền riêng tư:** Không sử dụng camera, không đọc nội dung lưu lượng mạng (traffic), tuyệt đối không lưu trữ hay gửi địa chỉ MAC cá nhân của khách ra ngoài. Chỉ tính toán cục bộ và gửi duy nhất dữ liệu tổng hợp (`cafe_id`, `estimated_occupancy`, `status`) lên hệ thống.

---

## 2. Cấu trúc Cơ sở dữ liệu (Google Sheets Schema)

Tạo 01 file Google Sheets duy nhất mang tên `CafeSlot_Database` gồm **4 trang tính (Sheets)** sau:

### Sheet 1: `Cafes` (Danh sách & Trạng thái quán)
Lưu trữ toàn bộ thông tin tĩnh (tiện ích học bài) và thông tin động (mật độ chỗ ngồi).

| Tên cột (Column) | Kiểu dữ liệu | Mô tả / Giá trị mẫu |
| :--- | :--- | :--- |
| `cafe_id` | String (PK) | Mã định danh duy nhất (VD: `CF01`, `CF02`) |
| `name` | String | Tên quán cà phê |
| `address` | String | Địa chỉ cụ thể (kèm khoảng cách tới cổng trường) |
| `lat_lng` | Coordinates | Tọa độ GPS để hiển thị ghim trên bản đồ Glide |
| `image_url` | URL | Ảnh chụp thực tế không gian ngồi học |
| `status` | Enum | `Xanh` (Rộng rãi <40%) / `Vàng` (Sắp đầy 40-75%) / `Đỏ` (Hết chỗ >75%) |
| `last_updated` | Timestamp | Thời điểm gần nhất quán hoặc sinh viên cập nhật trạng thái |
| `noise_level` | String | Độ ồn đo thực tế (VD: `Rất yên tĩnh (<50dB)`, `Vừa phải`, `Ồn`) |
| `power_outlets` | Enum | Mật độ ổ cắm (`Nhiều - mọi bàn`, `Trung bình`, `Ít`) |
| `group_table` | Boolean | Có bàn dài cho nhóm 4–6 người hay không (`TRUE`/`FALSE`) |
| `wifi_speed` | String | Tốc độ Wi-Fi đo thực tế (VD: `80 Mbps`) |
| `price_range` | String | Khoảng giá đồ uống (VD: `30.000đ - 55.000đ`) |
| `open_247` | Boolean | Có mở xuyên đêm mùa thi không (`TRUE`/`FALSE`) |
| `max_capacity` | Number | Sức chứa tối đa ước tính (số chỗ ngồi, dùng để tính % lấp đầy ở Giai đoạn 2) |
| `vietqr_url` | URL | Ảnh mã VietQR của quán để khách đặt trước 1 ly nước |
| `staff_pin` | String | Mã PIN 4 số dành riêng cho nhân viên quán đăng nhập cập nhật |

### Sheet 2: `Bookings` (Đơn đặt giữ bàn kèm đồ uống)
| Tên cột (Column) | Kiểu dữ liệu | Mô tả |
| :--- | :--- | :--- |
| `booking_id` | String (PK) | Mã đơn tự sinh (VD: `BK-001`) |
| `cafe_id` | String (FK) | Liên kết tới `Cafes.cafe_id` |
| `user_name` | String | Tên sinh viên đặt bàn |
| `user_phone` | String | Số điện thoại / Zalo nhận xác nhận |
| `guests_count` | Number | Số lượng người (1, 2, nhóm 4...) |
| `arrival_time` | Time | Giờ dự kiến có mặt (giữ bàn tối đa 30 phút) |
| `drink_order` | String | Đồ uống đặt trước (VD: `1 Bạc xỉu đá`) |
| `payment_proof` | Image URL | Ảnh chụp màn hình chuyển khoản VietQR |
| `booking_status` | Enum | `Chờ xác nhận` / `Đã giữ bàn` / `Hoàn thành` / `Đã hủy` |

### Sheet 3: `CheckIns` (Cộng đồng xác nhận trạng thái — Crowdsourcing)
| Tên cột (Column) | Kiểu dữ liệu | Mô tả |
| :--- | :--- | :--- |
| `checkin_id` | String (PK) | Mã lượt check-in |
| `cafe_id` | String (FK) | Quán được xác nhận |
| `user_email` | String | Email sinh viên thực hiện check-in |
| `reported_status`| Enum | Trạng thái thực tế sinh viên thấy (`Xanh` / `Vàng` / `Đỏ`) |
| `timestamp` | Timestamp | Thời gian gửi báo cáo |
| `points_earned` | Number | Điểm thưởng cộng cho sinh viên (mặc định `+10 điểm`) |

### Sheet 4: `Users` (Thông tin người dùng & Tích điểm)
| Tên cột (Column) | Kiểu dữ liệu | Mô tả |
| :--- | :--- | :--- |
| `user_email` | String (PK) | Email đăng nhập Glide |
| `full_name` | String | Họ và tên |
| `role` | Enum | `Student` (Sinh viên) hoặc `Staff` (Nhân viên quán) |
| `total_points` | Number | Tổng điểm tích lũy đổi voucher (tính tự động bằng công thức `SUMIF`) |

---

## 3. Cấu trúc Giao diện & Luồng Người Dùng (UI/UX & User Flows)

Ứng dụng Glide chia thành **3 Tab chính** ở thanh điều hướng dưới cùng (Bottom Navigation):

### Tab 1: Khám phá (Dành cho Sinh viên — B2C)
* **Chế độ xem:** Chuyển đổi linh hoạt giữa **Danh sách (List)** và **Bản đồ (Map)** hiển thị ghim màu tương ứng với trạng thái `Xanh / Vàng / Đỏ`.
* **Thanh bộ lọc nhanh (Quick Filters):**
  * Trạng thái: Chỉ hiện quán `Xanh` (Còn nhiều chỗ).
  * Tiện ích: `Rất yên tĩnh`, `Có bàn nhóm`, `Nhiều ổ cắm`, `Mở 24/7`.
* **Trang Chi tiết quán (Cafe Detail):**
  * Hiển thị trạng thái hiện tại + dòng chữ *"Cập nhật cách đây X phút"*.
  * Bảng thông số không gian (độ ồn, ổ cắm, Wi-Fi, giá nước).
  * **Nút CTA 1 — "Đặt giữ bàn (Kèm 1 nước)":** Mở form điền số người, chọn món, hiển thị mã VietQR và tải ảnh chuyển khoản.
  * **Nút CTA 2 — "Check-in nhận +10 điểm":** Cho phép sinh viên đang ngồi tại quán bấm xác nhận lại trạng thái thực tế.

### Tab 2: Lịch sử & Điểm thưởng (Dành cho Sinh viên — B2C)
* Hiển thị danh sách đơn đặt giữ bàn đang hoạt động (kèm mã xác nhận đưa cho thu ngân).
* Hiển thị số điểm tích lũy và danh sách Voucher giờ thấp điểm có thể đổi.

### Tab 3: Cổng Nhân Viên (Dành cho Quán đối tác — B2B)
* *Ẩn với sinh viên thường (chỉ hiển thị khi `Users.role == "Staff"`).*
* **Giao diện 1 chạm (1-Tap Dashboard):** Chỉ gồm đúng **3 nút lớn** đặt ngay màn hình chính:
  * 🟢 **RỘNG RÃI (<40%)**
  * 🟡 **SẮP ĐẦY (40–75%)**
  * 🔴 **HẾT CHỖ (>75%)**
* Khi nhân viên bấm 1 nút, hệ thống lập tức ghi đè cột `status` và cập nhật `last_updated` trên Google Sheets.
* Danh sách đơn đặt giữ bàn mới để nhân viên bấm nút **Xác nhận giữ bàn**.

---

## 4. Cấu trúc thư mục mã nguồn PoC Đếm thiết bị Wi-Fi (Giai đoạn 2)

Đối với hợp phần chứng minh công nghệ (Proof of Concept) đo mật độ chỗ ngồi thông qua số lượng thiết bị kết nối Wi-Fi, cấu trúc thư mục dự án được tổ chức như sau:

```text
cafeslot-wifi-poc/
├── README.md                    # Tài liệu cấu trúc dự án (file này)
├── scripts/
│   └── wifi_occupancy.py        # Script truy vấn active clients (SNMP/ARP/Router API) & tính % lấp đầy
├── config/
│   └── cafe_profiles.json       # Cấu hình sức chứa, hệ số thiết bị/khách & danh sách MAC thiết bị của quán
├── sample_logs/
│   ├── wifi_empty.json          # Dữ liệu kết nối Wi-Fi lúc quán vắng (<40%)
│   ├── wifi_medium.json         # Dữ liệu kết nối Wi-Fi lúc quán vừa (40-75%)
│   └── wifi_full.json           # Dữ liệu kết nối Wi-Fi lúc quán đông (>75%)
└── outputs/
    └── accuracy_benchmark.csv   # Bảng đối chiếu ước lượng từ Wi-Fi với số khách đếm thực tế
```

---

## 5. Hướng dẫn triển khai nhanh (Setup Guide)

1. **Bước 1 (Dữ liệu):** Tạo file Google Sheets `CafeSlot_Database` với đúng 4 sheet và tên cột như Mục 2. Nhập sẵn dữ liệu khảo sát thực địa của 15 quán quanh khu Bách – Kinh – Xây.
2. **Bước 2 (Kết nối Glide):** Đăng nhập [Glide](https://www.glideapps.com/) → Chọn **New Project** → **Glide App** → Chọn nguồn dữ liệu **Google Sheets** và trỏ tới file `CafeSlot_Database`.
3. **Bước 3 (Cấu hình Action):**
   * Tại Tab Nhân viên, gán Action `Set Column Values` cho 3 nút Xanh/Vàng/Đỏ để cập nhật đồng thời `status` và `last_updated = Current Date/Time`.
   * Tại trang Chi tiết quán, cấu hình nút Check-in dùng Action `Add Row` vào sheet `CheckIns`.
4. **Bước 4 (Xuất bản):** Nhấn **Publish** để lấy đường link Web App (dạng `cafeslot.glide.page`), tạo mã QR in lên standee đặt tại 5 quán thí điểm.

---

## 6. Chỉ số đo lường MVP (KPIs sau 1 tuần chạy thử)

* **Dữ liệu quán:** 15 quán đầy đủ thông số tiện ích; tối thiểu 5 quán cập nhật trạng thái 3 khung giờ vàng/ngày (9h, 14h, 19h).
* **Người dùng:** 50–100 sinh viên truy cập tìm quán; 15–20 lượt check-in xác nhận chỗ trống; 5–10 đơn đặt giữ bàn thành công.
* **Tự động hóa Wi-Fi (PoC):** Độ chính xác phân loại 3 mức trạng thái (Xanh/Vàng/Đỏ) đạt **$\ge$ 85%** khi đối chiếu số thiết bị kết nối Wi-Fi với số khách thực tế tại 2–3 quán thí điểm qua nhiều khung giờ.