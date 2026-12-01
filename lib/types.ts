// Tipe baris tabel (ditulis manual, mengikuti supabase/migrations).

export type UserRole = "customer" | "capster" | "admin";
export type CapsterStatus = "available" | "busy" | "break" | "off";
export type BookingStatus =
  "pending" | "confirmed" | "checked_in" | "in_progress" | "completed" | "cancelled" | "no_show";
export type BookingSource = "online" | "walk_in";
export type HomeServiceStatus = "requested" | "confirmed" | "assigned" | "on_the_way" | "completed" | "cancelled";
export type MembershipStatus = "pending" | "active" | "rejected" | "cancelled";

export interface Branch {
  id: string;
  slug: string;
  name: string;
  address: string;
  city: string;
  phone: string | null;
  maps_url: string | null;
  timezone: string;
  open_time: string; // "HH:MM:SS"
  close_time: string;
  slot_minutes: number;
  home_service_enabled: boolean;
  home_service_fee: number;
  is_active: boolean;
  sort_order: number;
}

export interface CatalogItem {
  branch_id: string;
  service_id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  duration_min: number;
  base_price: number;
  price: number;
  home_service_available: boolean;
  home_service_price: number;
  is_exclusive: boolean;
  sort_order: number;
}

export interface Service {
  id: string;
  branch_id: string | null;
  slug: string;
  name: string;
  description: string;
  category: string;
  duration_min: number;
  base_price: number;
  home_service_available: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface BranchServicePrice {
  branch_id: string;
  service_id: string;
  price: number;
  home_service_price: number | null;
  is_available: boolean;
}

export interface Capster {
  id: string;
  branch_id: string;
  profile_id: string | null;
  slug: string;
  name: string;
  bio: string;
  specialties: string[];
  photo_url: string | null;
  instagram: string | null;
  years_experience: number;
  status: CapsterStatus;
  status_updated_at: string;
  accepts_home_service: boolean;
  is_active: boolean;
  sort_order: number;
}

export type TenantStatus = "trial" | "active" | "suspended";

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  tagline: string;
  payment_instructions: string[];
  status: TenantStatus;
  trial_ends_at: string | null;
  paid_until: string | null;
  plan: string;
  custom_domain: string | null;
  settings: Record<string, unknown>;
  loyalty_stamps_enabled: boolean;
  loyalty_points_enabled: boolean;
  stamp_goal: number;
  stamp_reward_label: string;
  stamp_reward_percent: number;
  stamp_reward_max: number | null;
  stamp_expiry_days: number | null;
}

export interface StampVoucher {
  id: string;
  label: string;
  percent: number;
  max_amount: number | null;
  expires_at: string | null;
}

export interface MyStamps {
  enabled: boolean;
  goal: number;
  reward_label: string;
  count: number;
  vouchers: StampVoucher[];
}

/**
 * User yang sedang login DI TOKO INI: data pribadi (profiles) + keanggotaan
 * toko (tenant_members). role/branch_id/poin/referral selalu per toko.
 * is_member=false -> sudah login tapi belum pernah bertransaksi di toko ini.
 */
export interface Profile {
  id: string;
  email: string | null;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  is_platform_admin: boolean;
  created_at: string;
  tenant_id: string;
  is_member: boolean;
  role: UserRole;
  branch_id: string | null;
  referral_code: string | null;
  referred_by: string | null;
  points_balance: number;
  lifetime_points: number;
}

export interface Booking {
  id: string;
  branch_id: string;
  capster_id: string | null;
  service_id: string;
  customer_id: string | null;
  source: BookingSource;
  status: BookingStatus;
  booking_code: string;
  qr_token: string;
  customer_name: string;
  customer_phone: string | null;
  scheduled_at: string;
  ends_at: string;
  duration_min: number;
  price: number;
  discount: number;
  notes: string | null;
  queue_number: number | null;
  checked_in_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  points_awarded: number;
  created_at: string;
}

export interface MembershipTier {
  id: string;
  branch_id: string | null;
  code: string;
  name: string;
  min_points: number;
  price: number;
  duration_days: number;
  discount_percent: number;
  point_multiplier: number;
  perks: string[];
  accent: string;
  sort_order: number;
  is_active: boolean;
}

export interface Membership {
  id: string;
  branch_id: string;
  profile_id: string;
  tier_id: string;
  status: MembershipStatus;
  amount: number;
  payment_method: "transfer" | "qris" | "cash";
  payment_reference: string | null;
  starts_at: string | null;
  ends_at: string | null;
  confirmed_at: string | null;
  admin_note: string | null;
  created_at: string;
}

export interface HomeServiceRequest {
  id: string;
  branch_id: string;
  customer_id: string;
  service_id: string;
  assigned_capster_id: string | null;
  request_code: string;
  status: HomeServiceStatus;
  contact_name: string;
  contact_phone: string;
  address: string;
  address_note: string | null;
  preferred_at: string;
  scheduled_at: string | null;
  people_count: number;
  unit_price: number;
  travel_fee: number;
  total_price: number;
  customer_note: string | null;
  admin_note: string | null;
  points_awarded: number;
  created_at: string;
}

export interface LookbookItem {
  id: string;
  branch_id: string;
  capster_id: string | null;
  title: string;
  category: string;
  image_url: string | null;
  description: string;
  is_featured: boolean;
  is_published: boolean;
  sort_order: number;
  created_at: string;
}

export interface QueueCount {
  branch_id: string;
  waiting: number;
  in_service: number;
  upcoming: number;
  total?: number;
}

export interface DayBooking {
  capster_id: string;
  starts_at: string;
  ends_at: string;
}

export interface Loyalty {
  points_balance: number;
  lifetime_points: number;
  referral_code: string;
  referral_count: number;
  tier: {
    tier_id: string;
    tier_code: string;
    tier_name: string;
    discount_percent: number;
    point_multiplier: number;
    via: "points" | "membership";
    membership_ends_at: string | null;
  } | null;
  next_tier: { code: string; name: string; min_points: number } | null;
}
