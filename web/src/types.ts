export type CafeStatus = 'Xanh' | 'Vàng' | 'Đỏ';
export type PowerOutlets = 'Nhiều - mọi bàn' | 'Trung bình' | 'Ít';
export type BookingStatus = 'Chờ xác nhận' | 'Đã giữ bàn' | 'Hoàn thành' | 'Đã hủy';
export type UserRole = 'Student' | 'Staff';

export interface Cafe {
  cafe_id: string;
  name: string;
  address: string;
  lat_lng: string;
  image_url: string;
  status: CafeStatus;
  last_updated: string;
  noise_level: string;
  power_outlets: PowerOutlets;
  group_table: boolean;
  wifi_speed: string;
  price_range: string;
  open_247: boolean;
  max_capacity: number;
  vietqr_url: string;
  staff_pin?: string;
}

export interface Booking {
  booking_id: string;
  cafe_id: string;
  user_name: string;
  user_phone: string;
  guests_count: number;
  arrival_time: string;
  drink_order: string;
  payment_proof: string;
  booking_status: BookingStatus;
}

export interface CheckIn {
  checkin_id: string;
  cafe_id: string;
  user_email: string;
  reported_status: CafeStatus;
  timestamp: string;
  points_earned: number;
}

export interface User {
  user_email: string;
  full_name: string;
  role: UserRole;
  total_points: number;
}

export interface DatabaseState {
  cafes: Cafe[];
  bookings: Booking[];
  checkIns: CheckIn[];
  users: User[];
}

export interface CafeFilters {
  query: string;
  onlyGreen: boolean;
  quiet: boolean;
  groupTable: boolean;
  manyOutlets: boolean;
  open247: boolean;
}
