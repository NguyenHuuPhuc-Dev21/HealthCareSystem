# notifications API (BE-3 · Phase 6 · FR-NOTIF-01, TC-NFR-01)

In-app notification centre for every signed-in user (nurse, customer, admin), a WebSocket for new
notifications, and the 60-second SMS fallback for urgent alerts. Base path `/api/v1`, Bearer token.

## 1. Endpoints

| Method | Path | Body / query | Response `data` |
|---|---|---|---|
| GET | `/notifications` | `cursor?`, `limit?` (1–50, default 20), `unreadOnly?=true` | `{ items: NotificationDto[], nextCursor: string \| null, totalUnread: number }` |
| GET | `/notifications/unread-count` | — | `{ totalUnread }` |
| POST | `/notifications/:id/read` | — | `{ success: true }` · 404 `NOTIFICATION_NOT_FOUND` (also for someone else's) |
| POST | `/notifications/:id/ack` | — | same as `read` (mobile app acknowledging a push) |
| POST | `/notifications/read-all` | — | `{ success: true, updated }` |

`NotificationDto` (`packages/shared/src/contracts/notification.contracts.ts`):

```json
{ "id": "uuid", "type": "DISPUTE_OPENED", "priority": "HIGH", "title": "…", "body": "…",
  "data": { "disputeId": "…", "bookingId": "…", "bookingCode": "HC-…" },
  "readAt": null, "createdAt": "2026-11-24T08:00:00.000Z" }
```

- Newest first; `nextCursor` is opaque — pass it back as `cursor`. `400 INVALID_CURSOR` for a bad one.
- `data` holds routing ids only, never clinical detail.
- **Read = acknowledged.** Reading the in-app row also acknowledges the push row of the same event, so the
  SMS fallback is not sent. `read-all` does the same for everything.

## 2. WebSocket

```
ws(s)://<host>/ws/notifications?access_token=<JWT>      (also /api/v1/ws/notifications)
or  new WebSocket(url, ['bearer', jwt])
```

Server → client only: `{ "type": "NEW_NOTIFICATION", "notification": NotificationDto }`.
Missing / invalid token → HTTP 401 before the upgrade. The server pings every 30 s.

**FE-2 (nurse-web) — two small changes to go live:**
1. `subscribeNotifications`: append `?access_token=${localStorage.getItem('access_token')}` to `wsUrl`
   (browsers cannot send an Authorization header on a WebSocket).
2. `vite.config.ts` dev proxy: `'/ws': { target: 'ws://localhost:3000', ws: true }`.

## 3. Types sent by BE-3

| Type | To | Priority | When |
|---|---|---|---|
| `DISPUTE_OPENED` | the other side | HIGH | a dispute is opened (nurse also gets it when the customer rebuts) |
| `DISPUTE_UPDATED` | customer who opened | NORMAL | the nurse submitted a rebuttal |
| `DISPUTE_RESOLVED` | both sides | NORMAL | Admin decision (also a rejected penalty appeal) |
| `DEPOSIT_PENALTY` | nurse | NORMAL | deposit damages from a dispute |
| `PENALTY_REVERSED` | nurse | NORMAL | penalty appeal upheld |
| `SETTLEMENT_DONE` | nurse | NORMAL | shift / cancellation share paid out |
| `URGENT_BONUS_PAID` | nurse | NORMAL | urgent bonus for a shift taken over from a late cancellation (SRS §5.2 row 7), with its settlement |
| `DEPOSIT_WITHHELD` | nurse | NORMAL | part of a payout kept to fill the deposit (ADR-0004) |
| `WITHDRAWAL_UPDATE` | nurse | NORMAL | withdrawal paid or rejected |
| `DEPOSIT_REFUND_STATUS` | nurse | NORMAL | closure refund WAITING_HOLD / READY / REFUNDED / REJECTED |
| `COMMISSION_OVERDUE` | nurse | HIGH | suspended for an overdue cash commission |
| `BOOKING_EXPIRED` | customer | NORMAL | booking expired (booking-expiry) |

### Sent by BE-1 modules (wired through `bookingNotify`, type chosen by the recipient's role)

| Type | To | Priority | When |
|---|---|---|---|
| `EXTENSION_REQUEST` | nurse | NORMAL | the family asks to extend the shift (shift-extend) |
| `EXTENSION_UPDATE` | customer | NORMAL | the nurse answered / the extension took effect (shift-extend) |
| `BOOKING_CANCELLED` | nurse | NORMAL | the family cancelled her shift (cancellation-policy) |
| `BOOKING_CANCELLED` | customer | NORMAL | shift cancelled on site for an invalid medical order, refunded (prescription-rejection) |
| `BOOKING_NURSE_CANCELLED` | customer | NORMAL | the nurse gave the shift back; re-matching (cancellation-policy nurse cancel) |
| `DEPOSIT_PENALTY` / `BOOKING_CANCELLED` | nurse | NORMAL | her own cancellation: fine from the deposit (≤ 12 h) or TrustScore only |

### Sent by BE-2 modules (same adapter)

| Type | To | Priority | When |
|---|---|---|---|
| `RADAR_URGENT` | nurse | HIGH | an urgent booking is offered to her (matching-radar wave) — SMS after 60 s if unread |
| `BOOKING_MATCHED` | customer | NORMAL | a nurse took the booking (radar claim) |
| `GPHN_EXPIRING` | nurse | NORMAL | her GPHN expired: demoted to Tier 1, upload a new one (tier-lifecycle) |
| `BOOKING_NURSE_CANCELLED` | customer | NORMAL | the nurse lost Tier 2: the booking goes back to matching (tier-lifecycle) |

`data.bookingId` is always set so the apps open the booking. Other modules send through the same notifier
(see `services/api/src/modules/notifications/README.md`).

## 4. SMS fallback (TC-NFR-01)

Every HIGH notice schedules `notifications.urgent-sms-fallback` on the shared queue at +60 s. If the event
is still unacknowledged then, exactly one `SMS_FALLBACK` row is written and sent (safe under retries and
concurrent workers). FCM and the SMS/ZNS gateway are simulated in the MVP (logged, phone masked); the rows
are the same as with the real adapters.
