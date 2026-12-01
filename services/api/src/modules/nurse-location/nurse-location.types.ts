import type { ExecutionStatus } from '@healthcare-system/shared';

export type NurseLocationRow = {
  booking_id: string;
  booking_code: string;
  customer_id: string;
  nurse_id: string | null;
  execution_status: ExecutionStatus;
  travel_started_at: Date | null;
  care_lat: string | null;
  care_lng: string | null;
  address_text: string | null;
  nurse_lat: string | null;
  nurse_lng: string | null;
  location_updated_at: Date | null;
};

export interface LatLng {
  lat: number;
  lng: number;
}

/** GET /bookings/:id/nurse-location */
export interface NurseLocationDto {
  bookingId: string;
  bookingCode: string;
  executionStatus: ExecutionStatus;
  /** true while the nurse's position is shared: IN_PROGRESS, or CONFIRMED after "Bắt đầu di chuyển". */
  live: boolean;
  /** When the nurse pressed "Bắt đầu di chuyển" (ISO), or null. */
  travelStartedAt: string | null;
  /** CONFIRMED and travelling — the apps draw the route to the care location. */
  onTheWay: boolean;
  /** The nurse's last reported position; null when not live, not reported yet, or no nurse assigned. */
  nurse: (LatLng & { updatedAt: string; stale: boolean }) | null;
  /** Where the care takes place (the patient profile's pinned location). */
  care: (LatLng & { addressText: string | null }) | null;
  /** NURSE_LOCATION_STALE_MINUTES, for the app's "updated x minutes ago" text. */
  staleAfterMinutes: number;
}
