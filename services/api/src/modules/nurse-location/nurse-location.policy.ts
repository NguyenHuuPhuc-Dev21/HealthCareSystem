/** nurse-location policy — who may see a nurse's position, and when. PURE. */
import { ExecutionStatus, UserRole } from '@healthcare-system/shared';

/**
 * When the family / Admin may see where the nurse is:
 *  - IN_PROGRESS: she is at work (checked in);
 *  - CONFIRMED: only after she pressed "Bắt đầu di chuyển" — before that she may be at home or on another job.
 */
export function sharesPosition(status: string, travelStartedAt: Date | string | null): boolean {
  if (status === ExecutionStatus.IN_PROGRESS) return true;
  return status === ExecutionStatus.CONFIRMED && travelStartedAt !== null;
}

/** The nurse may start travelling only for a booking she holds that is CONFIRMED (not yet checked in). */
export function canStartTravel(b: { nurse_id: string | null; execution_status: string }, nurseId: string): 'OK' | 'NOT_YOURS' | 'NOT_CONFIRMED' {
  if (b.nurse_id !== nurseId) return 'NOT_YOURS';
  return b.execution_status === ExecutionStatus.CONFIRMED ? 'OK' : 'NOT_CONFIRMED';
}

/** The customer of the booking, its nurse, or an Admin. Anyone else → treated as not found (no existence leak). */
export function canView(b: { customer_id: string; nurse_id: string | null }, viewer: { id: string; role: UserRole }): boolean {
  if (viewer.role === UserRole.ADMIN) return true;
  if (viewer.role === UserRole.PATIENT) return b.customer_id === viewer.id;
  if (viewer.role === UserRole.NURSE) return b.nurse_id === viewer.id;
  return false;
}

/** A reported position older than staleMinutes is shown, but marked as not live. */
export function isStale(updatedAtMs: number, nowMs: number, staleMinutes: number): boolean {
  return nowMs - updatedAtMs > staleMinutes * 60_000;
}

export function toLatLng(lat: string | number | null, lng: string | number | null): { lat: number; lng: number } | null {
  if (lat === null || lng === null) return null;
  const a = Number(lat);
  const b = Number(lng);
  return Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : null;
}
