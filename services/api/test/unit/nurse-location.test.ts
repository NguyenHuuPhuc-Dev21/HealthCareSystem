import { describe, expect, it } from 'vitest';
import { UserRole } from '@healthcare-system/shared';
import { canStartTravel, canView, isStale, sharesPosition, toLatLng } from '../../src/modules/nurse-location/nurse-location.policy';
import { NurseLocationService } from '../../src/modules/nurse-location/nurse-location.service';

/** nurse-location — who sees the nurse's position, and when (unit, fake DB). */
const B = '00000000-0000-4000-8000-0000000000b1';
const NOW = Date.UTC(2027, 0, 10, 3, 0, 0);

function service(row: Record<string, unknown> | null) {
  return new NurseLocationService({
    read: { query: async () => ({ rows: row ? [row] : [], rowCount: row ? 1 : 0 }) } as never,
    getNumber: async () => 5,
    now: () => NOW,
  });
}

const row = (over: Record<string, unknown> = {}) => ({
  booking_id: B,
  booking_code: 'HC-1',
  customer_id: 'c1',
  nurse_id: 'n1',
  execution_status: 'IN_PROGRESS',
  travel_started_at: null,
  care_lat: '10.7769000',
  care_lng: '106.7009000',
  address_text: '1 Lê Lợi',
  nurse_lat: '10.7800000',
  nurse_lng: '106.7000000',
  location_updated_at: new Date(NOW - 60_000),
  ...over,
});

describe('nurse-location (unit)', () => {
  it('only the customer, the nurse of the booking, or an Admin', () => {
    const b = { customer_id: 'c1', nurse_id: 'n1' };
    expect(canView(b, { id: 'c1', role: UserRole.PATIENT })).toBe(true);
    expect(canView(b, { id: 'n1', role: UserRole.NURSE })).toBe(true);
    expect(canView(b, { id: 'a1', role: UserRole.ADMIN })).toBe(true);
    expect(canView(b, { id: 'c2', role: UserRole.PATIENT })).toBe(false);
    expect(canView(b, { id: 'n2', role: UserRole.NURSE })).toBe(false);
  });

  it('stale after the configured minutes; coordinates parsed from NUMERIC strings', () => {
    expect(isStale(NOW - 5 * 60_000, NOW, 5)).toBe(false);
    expect(isStale(NOW - 5 * 60_000 - 1, NOW, 5)).toBe(true);
    expect(toLatLng('10.5', '106.1')).toEqual({ lat: 10.5, lng: 106.1 });
    expect(toLatLng(null, '1')).toBeNull();
  });

  it('live booking: nurse position + care pin', async () => {
    const r = await service(row()).forBooking({ id: 'c1', role: UserRole.PATIENT }, B);
    expect(r).toMatchObject({
      live: true,
      nurse: { lat: 10.78, lng: 106.7, stale: false },
      care: { lat: 10.7769, lng: 106.7009, addressText: '1 Lê Lợi' },
      staleAfterMinutes: 5,
    });
  });

  it('an old report is still shown, marked stale', async () => {
    const r = await service(row({ location_updated_at: new Date(NOW - 30 * 60_000) })).forBooking({ id: 'c1', role: UserRole.PATIENT }, B);
    expect(r.nurse?.stale).toBe(true);
  });

  it('not CONFIRMED / IN_PROGRESS → position hidden (privacy)', async () => {
    for (const s of ['COMPLETED', 'CANCELLED', 'MATCHING', 'DRAFT', 'EXPIRED']) {
      const r = await service(row({ execution_status: s })).forBooking({ id: 'c1', role: UserRole.PATIENT }, B);
      expect(r).toMatchObject({ live: false, nurse: null });
    }
  });

  it('no report yet → nurse null; no pin → care null', async () => {
    const r = await service(row({ nurse_lat: null, nurse_lng: null, location_updated_at: null, care_lat: null })).forBooking(
      { id: 'a1', role: UserRole.ADMIN },
      B,
    );
    expect(r).toMatchObject({ live: true, nurse: null, care: null });
  });

  it('CONFIRMED: position shared only after "Bắt đầu di chuyển"', async () => {
    const before = await service(row({ execution_status: 'CONFIRMED' })).forBooking({ id: 'c1', role: UserRole.PATIENT }, B);
    expect(before).toMatchObject({ live: false, onTheWay: false, travelStartedAt: null, nurse: null });

    const started = new Date(NOW - 5 * 60_000);
    const after = await service(row({ execution_status: 'CONFIRMED', travel_started_at: started })).forBooking({ id: 'c1', role: UserRole.PATIENT }, B);
    expect(after).toMatchObject({ live: true, onTheWay: true, travelStartedAt: started.toISOString(), nurse: { lat: 10.78 } });

    expect(sharesPosition('IN_PROGRESS', null)).toBe(true);
    expect(sharesPosition('CONFIRMED', null)).toBe(false);
    expect(sharesPosition('COMPLETED', started)).toBe(false);
  });

  it('start travel: only the assigned nurse, only CONFIRMED', () => {
    expect(canStartTravel({ nurse_id: 'n1', execution_status: 'CONFIRMED' }, 'n1')).toBe('OK');
    expect(canStartTravel({ nurse_id: 'n1', execution_status: 'CONFIRMED' }, 'n2')).toBe('NOT_YOURS');
    expect(canStartTravel({ nurse_id: 'n1', execution_status: 'IN_PROGRESS' }, 'n1')).toBe('NOT_CONFIRMED');
  });

  it('startTravel: stamps once, notifies the family once, idempotent', async () => {
    let state = row({ execution_status: 'CONFIRMED' }) as Record<string, unknown>;
    const sent: { userId: string; type: string }[] = [];
    const db = {
      query: async (sql: string) => {
        if (sql.trimStart().startsWith('UPDATE')) {
          if (state.travel_started_at) return { rows: [], rowCount: 0 };
          state = { ...state, travel_started_at: new Date(NOW) };
          return { rows: [], rowCount: 1 };
        }
        return { rows: [state], rowCount: 1 };
      },
    };
    const svc = new NurseLocationService({
      read: db as never,
      getNumber: async () => 5,
      now: () => NOW,
      notify: async (n) => {
        sent.push({ userId: n.userId, type: n.type });
      },
    });
    const first = await svc.startTravel('n1', B);
    const again = await svc.startTravel('n1', B);
    expect(first).toMatchObject({ onTheWay: true, live: true });
    expect(again.travelStartedAt).toBe(first.travelStartedAt);
    expect(sent).toEqual([{ userId: 'c1', type: 'NURSE_ON_THE_WAY' }]);

    await expect(svc.startTravel('n2', B)).rejects.toMatchObject({ status: 404 });
    await expect(service(row()).startTravel('n1', B)).rejects.toMatchObject({ status: 409, code: 'TRAVEL_NOT_ALLOWED' });
  });

  it('stranger, unknown or malformed id → 404', async () => {
    await expect(service(row()).forBooking({ id: 'c2', role: UserRole.PATIENT }, B)).rejects.toMatchObject({ status: 404 });
    await expect(service(null).forBooking({ id: 'c1', role: UserRole.PATIENT }, B)).rejects.toMatchObject({ status: 404 });
    await expect(service(row()).forBooking({ id: 'c1', role: UserRole.PATIENT }, 'x')).rejects.toMatchObject({ status: 404 });
  });
});
