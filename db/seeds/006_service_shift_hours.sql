-- 006_service_shift_hours.sql
-- Shift packages have a fixed length (column service_categories.shift_hours, migration 0035).
-- Seeds run after migrations, so on a fresh database 0035's UPDATEs find no rows yet: set them here.
-- Seeds are checksummed like migrations — never edit an applied seed, add a new numbered file.

UPDATE service_categories SET shift_hours = 4 WHERE code = 'SRV_SHIFT_4H' AND shift_hours IS NULL;
UPDATE service_categories SET shift_hours = 8 WHERE code = 'SRV_SHIFT_8H' AND shift_hours IS NULL;
