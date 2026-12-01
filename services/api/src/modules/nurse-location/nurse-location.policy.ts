/** nurse-location policy — who may see a nurse's position, and when. PURE. */
import { ExecutionStatus, UserRole } from '@healthcare-system/shared';

/** The nurse is on her way or at work: the only time the family / Admin may see where she is. */
export const LIVE_STATUSES: ReadonlySet<string> = new Set([ExecutionStatus.CONFIRMED, ExecutionStatus.IN_PROGRESS]);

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
