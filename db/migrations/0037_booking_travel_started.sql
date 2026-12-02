-- =====================================================================
-- 0037 — "Bắt đầu di chuyển": the nurse says she is leaving for the patient (BE-1 / Dev A)
-- FR-SHIFT-01 (đi tới nơi chăm sóc) · Nghị định 13 (chỉ lộ vị trí khi cần)
--
-- bookings.travel_started_at — set once by POST /bookings/:id/start-travel (assigned nurse, CONFIRMED only).
-- From then until check-in the family sees her position and the route on the map; before it, a CONFIRMED
-- booking no longer exposes where the nurse is (she may be at home or on another job).
--
-- Forward-only: never edit this file after it is merged; add 0038+.
-- =====================================================================

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS travel_started_at TIMESTAMPTZ;

COMMENT ON COLUMN bookings.travel_started_at IS
    'When the assigned nurse pressed "Bắt đầu di chuyển" (CONFIRMED). NULL = not on the way yet.';
