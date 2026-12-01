-- 0035_service_shift_hours.sql
-- Ca trọn gói (PER_SHIFT) có độ dài cố định: "Ca 4 giờ" phải đúng 4 giờ, "Ca 8 giờ" đúng 8 giờ.
-- Giá PER_SHIFT là giá cố định cho cả ca, nên đặt ca 8 giờ bằng gói "Ca 4 giờ" sẽ tính sai tiền.
-- NULL = không ràng buộc (PER_TIME, PER_HOUR, hoặc dịch vụ ca cũ chưa khai báo): giữ quy tắc 4/8/12/24 giờ.

ALTER TABLE service_categories
  ADD COLUMN IF NOT EXISTS shift_hours SMALLINT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_service_shift_hours') THEN
    ALTER TABLE service_categories
      ADD CONSTRAINT chk_service_shift_hours CHECK (shift_hours IS NULL OR shift_hours IN (4, 8, 12, 24));
  END IF;
END $$;

UPDATE service_categories SET shift_hours = 4 WHERE code = 'SRV_SHIFT_4H' AND shift_hours IS NULL;
UPDATE service_categories SET shift_hours = 8 WHERE code = 'SRV_SHIFT_8H' AND shift_hours IS NULL;
