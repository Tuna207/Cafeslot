# CafeSlot — Wi-Fi Occupancy PoC (Giai đoạn 2)

Bộ mã nguồn chứng minh công nghệ (Proof of Concept) ước lượng mật độ chỗ trống quán cà phê (`Xanh / Vàng / Đỏ`) thông qua số lượng thiết bị kết nối Wi-Fi, không dùng camera và không lưu/gửi địa chỉ MAC cá nhân của khách hàng.

## Cách chạy

### 1. Chạy Benchmark đối chiếu độ chính xác trên `sample_logs/`
```bash
python scripts/wifi_occupancy.py --benchmark
```
Kết quả đối chiếu được xuất ra `outputs/accuracy_benchmark.csv`.

### 2. Chạy quét mạng LAN thực tế tại quán & đẩy trạng thái lên `CafeSlot_Database`
```bash
python scripts/wifi_occupancy.py --cafe-id CF01 --push-url "https://script.google.com/macros/s/AKfycbx-9Tu5U4keFzyvnFXiLCTrXgbc6S6K5gaEfRgO-DR9zwtw1JQOAv-WQafU_mxakBGEqw/exec"
```

## Cơ chế hoạt động
1. Đọc danh sách thiết bị đang hoạt động trên mạng LAN (`arp -a` hoặc log mẫu 3 chu kỳ burst).
2. Loại trừ các địa chỉ MAC cố định của quán (`excluded_macs` trong `config/cafe_profiles.json` như máy POS, loa, điện thoại nhân viên).
3. Lấy trung vị (median) số thiết bị khách, chia cho hệ số `device_per_guest` (mặc định `1.55–1.65`), so với `max_capacity` để phân loại:
   * `< 40%`: `Xanh`
   * `40% – 75%`: `Vàng`
   * `> 75%`: `Đỏ`
4. Chỉ gửi dữ liệu tổng hợp (`cafe_id`, `status`, `last_updated`) lên Google Apps Script API.
