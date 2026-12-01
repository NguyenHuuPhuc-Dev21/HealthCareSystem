-- =====================================================================
-- 0036 — Live nurse location for the family / Admin map (BE-1 / Dev A)
-- FR-SHIFT-01 (đi tới nơi chăm sóc) · FR-SHIFT-05 (SOS) · Nghị định 13 (chỉ lộ vị trí khi cần)
--
-- nurse_profiles.current_lat/lng already exist (0001) and are written by matching-radar
-- PUT /nurse/location (BE-2). Nobody knew WHEN they were written, so a map could show an hours-old point
-- as if it were live. A trigger stamps location_updated_at whenever the coordinates change — no change to
-- BE-2's code. NURSE_LOCATION_STALE_MINUTES: after this long without an update the map says "chưa cập nhật".
--
-- Forward-only: never edit this file after it is merged; add 0037+.
-- =====================================================================

ALTER TABLE nurse_profiles
    ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION stamp_nurse_location_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    -- Fires only when an UPDATE names current_lat / current_lng (a report from the nurse's device),
    -- even with the same coordinates: a nurse standing still is still live.
    IF NEW.current_lat IS NOT NULL AND NEW.current_lng IS NOT NULL THEN
        NEW.location_updated_at := now();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_nurse_location_updated_at ON nurse_profiles;
CREATE TRIGGER trg_nurse_location_updated_at
    BEFORE UPDATE OF current_lat, current_lng ON nurse_profiles
    FOR EACH ROW EXECUTE FUNCTION stamp_nurse_location_updated_at();

COMMENT ON COLUMN nurse_profiles.location_updated_at IS
    'When current_lat/lng were last reported (trigger trg_nurse_location_updated_at). Shown to the family / Admin only while a booking is CONFIRMED or IN_PROGRESS.';

INSERT INTO system_configs (config_key, config_value, data_type, description)
VALUES
    ('NURSE_LOCATION_STALE_MINUTES', '5', 'NUMBER',
     'A nurse position older than this is shown as not live on the family / Admin map (proposed, pending PO)')
ON CONFLICT (config_key) DO NOTHING;
