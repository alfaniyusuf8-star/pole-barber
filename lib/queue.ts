// Konstanta & tipe antrian dipakai server + client (jangan taruh di file "use client").
import type { BookingSource, BookingStatus, HomeServiceStatus } from "@/lib/types";

export const QUEUE_SELECT =
  "id, booking_code, source, status, customer_name, customer_phone, customer_id, scheduled_at, ends_at, started_at, completed_at, checked_in_at, queue_number, capster_id, duration_min, price, discount, points_awarded, notes, service:services(name), capster:capsters(name)";

export const HOME_JOB_SELECT =
  "id, request_code, status, contact_name, contact_phone, address, address_note, scheduled_at, preferred_at, people_count, total_price, service:services(name)";

export interface QueueItem {
  id: string;
  booking_code: string;
  source: BookingSource;
  status: BookingStatus;
  customer_name: string;
  customer_phone: string | null;
  customer_id: string | null;
  scheduled_at: string;
  ends_at: string;
  started_at: string | null;
  completed_at: string | null;
  checked_in_at: string | null;
  queue_number: number | null;
  capster_id: string | null;
  duration_min: number;
  price: number;
  discount: number;
  points_awarded: number;
  notes: string | null;
  service: { name: string } | null;
  capster: { name: string } | null;
}

export interface HomeJob {
  id: string;
  request_code: string;
  status: HomeServiceStatus;
  contact_name: string;
  contact_phone: string;
  address: string;
  address_note: string | null;
  scheduled_at: string | null;
  preferred_at: string;
  people_count: number;
  total_price: number;
  service: { name: string } | null;
}
