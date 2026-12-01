# settlements API (BE-3 · Phase 5 · FR-PAY-02)

Base path `/api/v1`. Envelope `{ "success": true, "data": … }`. Integer VND.

## POST `/bookings/:id/confirm-completion` — role PATIENT (booking owner)

The customer confirms the shift is done: the escrow is paid out now instead of at check-out + `SETTLEMENT_COOLING_HOURS`.
No body. Idempotent (a settled booking answers the same).

```json
{ "bookingId": "…", "bookingCode": "HC-261121-ABC123", "settled": true, "settledAt": "2026-11-23T14:05:00.000Z" }
```

| HTTP | code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | id not a UUID |
| 400 | `NOT_TRANSFER_BOOKING` | cash booking (paid on site) |
| 403 | `FORBIDDEN` | not your booking (existence not revealed) |
| 409 | `SHIFT_NOT_FINISHED` | the nurse has not checked out yet |
| 409 | `DISPUTE_OPEN` | a dispute is open / under review — settlement frozen |
| 409 | `NOT_SETTLEABLE` | anything else (`details.reason`, e.g. `NOT_HELD`) |

## Background job `settlements.sweep` (every 5 minutes)

1. Bank-transfer shifts `COMPLETED`, `ESCROW_HELD`, dispute `NONE`, checked out ≥ `SETTLEMENT_COOLING_HOURS` ago.
2. `cancellation_outcomes` with `settlement_status = PENDING` (rows 2–3 at once; row 4 after the cooling window).

For each, in one transaction under the booking lock:

| | |
|---|---|
| customer escrow | `ESCROW_RELEASE` − gross |
| nurse `available_balance` | `ESCROW_RELEASE` + payout |
| nurse `deposit_balance` | `DEPOSIT_WITHHOLD` + withheld (ADR-0004 D2: while short, ≤ 30% of net and ≤ shortfall) |
| `wallets.deposit_grace_shifts_used` | + 1 when the shift was worked with a short deposit |
| `settlements` row | gross = commission + net; net = withheld + payout |
| booking | `payment_status = SETTLED`, `settled_at` (cancellation share: `settlement_status = DONE`) |
| replacement nurse `available_balance` | `URGENT_BONUS` + bonus — only for a WORKED shift another nurse gave back late (see below) |

Worked example (ADR-0004): 500,000 shift, empty deposit → commission 75,000, net 425,000 → withheld 127,500,
payout 297,500. The nurse sees them in `GET /wallets/me/transactions` (`SETTLE` chip) and `/wallets/me/earnings`.

## Urgent bonus (SRS §5.2 row 7 · BR-18 §2.1)

A nurse who gives back an accepted shift ≤ `NURSE_CANCEL_FREE_HOURS` before its start is fined
`NURSE_LATE_CANCEL_FINE_RATE` × total from her deposit (`PENALTY_DEDUCT`, reason `NURSE_LATE_CANCEL` —
`POST /bookings/:id/nurse-cancel`, BE-1) and the same amount is added to `bookings.urgent_bonus_amount`.
The nurse who then works the shift receives it **out of the fines collected only**:

```
bonus = min(urgent_bonus_amount, Σ NURSE_LATE_CANCEL fines on the booking from OTHER nurses, not reversed)
```

- Paid in the settlement transaction of the worked shift (bank transfer), or in the commission-payment
  transaction of a cash shift (`HH…` webhook). One `URGENT_BONUS` row, key `settle:<bookingId>:urgent-bonus`.
- Not paid with a cancellation share (rows 2–3: the shift was not worked) nor when a dispute is upheld for the customer.
- A fine reversed by an upheld appeal **before** the payout lowers the bonus (to 0 if all reversed). One reversed
  **after** the payout is not clawed back from the replacement: the platform bears it.
- Notice `URGENT_BONUS_PAID` with the transfer settlement. Admin sees the total as `urgent_bonuses_paid`
  in `GET /admin/finance/reconciliation`.

## For disputes (Phase 6)

`releaseAfterDispute(bookingId)` when a dispute ends `RESOLVED_NURSE`. Opening a dispute must lock the booking row
(`SELECT … FOR UPDATE`) and set `dispute_status = OPEN` — that alone freezes the settlement.
