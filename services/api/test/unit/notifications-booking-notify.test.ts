import { describe, expect, it } from 'vitest';
import { NotificationPriority } from '@healthcare-system/shared';
import { bookingNotify, type RecipientRole } from '../../src/modules/notifications/notifications.service';
import type { Notice } from '../../src/modules/notifications/notifications.types';

/**
 * bookingNotify (BE-3): nối thông báo của các module BE-1 (shift-extend, prescription-rejection, cancellation-policy)
 * vốn gửi notice KHÔNG có type → type theo vai trò người nhận, kèm data.bookingId để app mở đúng ca.
 */
describe('notifications — bookingNotify (BE-1 modules)', () => {
  const NURSE = '22222222-2222-4222-8222-222222222222';
  const FAMILY = '33333333-3333-4333-8333-333333333333';
  const ADMIN = '44444444-4444-4444-8444-444444444444';
  const roles: Record<string, RecipientRole> = { [NURSE]: 'NURSE', [FAMILY]: 'PATIENT', [ADMIN]: 'ADMIN' };
  const roleOf = async (id: string) => roles[id] ?? null;

  it('shift-extend: the nurse gets EXTENSION_REQUEST, the family EXTENSION_UPDATE — both open the booking', async () => {
    const got: Notice[] = [];
    const notify = bookingNotify({ NURSE: 'EXTENSION_REQUEST', PATIENT: 'EXTENSION_UPDATE' }, { notify: async (n) => void got.push(n), roleOf });
    await notify({ userId: NURSE, bookingId: 'b1', title: 'Yêu cầu gia hạn ca', body: 'Gia đình xin gia hạn thêm 1 giờ.' });
    await notify({ userId: FAMILY, bookingId: 'b1', title: 'Gia hạn ca HC-1', body: 'Điều dưỡng đã đồng ý.' });
    expect(got.map((n) => [n.userId, n.type, n.data])).toEqual([
      [NURSE, 'EXTENSION_REQUEST', { bookingId: 'b1' }],
      [FAMILY, 'EXTENSION_UPDATE', { bookingId: 'b1' }],
    ]);
    expect(got[0]).toMatchObject({ bookingId: 'b1', title: 'Yêu cầu gia hạn ca', body: 'Gia đình xin gia hạn thêm 1 giờ.' });
  });

  it('a role without a type (or an unknown user) falls back to SYSTEM; priority passes through; no booking → no data', async () => {
    const got: Notice[] = [];
    const notify = bookingNotify({ PATIENT: 'BOOKING_CANCELLED' }, { notify: async (n) => void got.push(n), roleOf, priority: NotificationPriority.HIGH });
    await notify({ userId: ADMIN, bookingId: 'b2', title: 'T', body: null });
    await notify({ userId: '55555555-5555-4555-8555-555555555555', title: 'T' });
    expect(got.map((n) => [n.type, n.priority, n.body, n.data])).toEqual([
      ['SYSTEM', NotificationPriority.HIGH, '', { bookingId: 'b2' }],
      ['SYSTEM', NotificationPriority.HIGH, '', undefined],
    ]);
  });

  it('priority per role: HIGH for the nurse offered an urgent shift, NORMAL for the family', async () => {
    const got: Notice[] = [];
    const notify = bookingNotify(
      { NURSE: 'RADAR_URGENT', PATIENT: 'BOOKING_MATCHED' },
      { notify: async (n) => void got.push(n), roleOf, priority: { NURSE: NotificationPriority.HIGH, PATIENT: NotificationPriority.NORMAL } },
    );
    await notify({ userId: NURSE, bookingId: 'b4', title: 'Có ca khẩn cấp gần bạn', body: '…' });
    await notify({ userId: FAMILY, bookingId: 'b4', title: 'Đã có điều dưỡng nhận đơn', body: '…' });
    await notify({ userId: ADMIN, bookingId: 'b4', title: 'T', body: 'B' });
    expect(got.map((n) => [n.type, n.priority])).toEqual([
      ['RADAR_URGENT', NotificationPriority.HIGH],
      ['BOOKING_MATCHED', NotificationPriority.NORMAL],
      ['SYSTEM', undefined],
    ]);
  });

  it('a failing notifier rejects — the BE-1 modules catch it, so the business change is never undone', async () => {
    const notify = bookingNotify({ NURSE: 'BOOKING_CANCELLED' }, { notify: async () => { throw new Error('down'); }, roleOf });
    await expect(notify({ userId: NURSE, bookingId: 'b3', title: 'T', body: 'B' })).rejects.toThrow('down');
  });
});
