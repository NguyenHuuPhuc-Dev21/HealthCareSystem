-- =====================================================================
-- 007 — Chỉnh dữ liệu demo của seed 004 (ngày làm việc BS. Nguyễn Văn An)
--
-- Seed 004 đã chạy trên database của mọi người nên KHÔNG được sửa (migrator kiểm checksum,
-- sửa file đã chạy → "Already-applied files were edited"). Các chỉnh sửa sau đây trước đó được
-- viết thẳng vào 004 (commit 80c3c0d, 1b3be8c) — chuyển sang đây dưới dạng UPDATE:
--   * Khoá ảnh y lệnh / selfie check-in theo đúng quy ước storage: prescriptions/<customerId>/<bookingId>.jpg,
--     checkin-selfies/<nurseId>/<bookingId>.jpg (không còn thư mục demo/).
--   * B5 (ca tiền mặt sáng nay): chưa quyết toán — UNPAID, settled_at NULL → hiện ở "Hoa hồng tiền mặt cần nộp".
-- Chỉ đụng tới đúng các dòng demo còn giữ giá trị cũ → chạy lại / chạy trên database mới đều an toàn.
-- =====================================================================
DO $$
DECLARE
  n_an  CONSTANT uuid := '60000000-0000-0000-0000-000000000002';
  c_mai CONSTANT uuid := '60000000-0000-0000-0000-000000000003';
  b2    CONSTANT uuid := '64000000-0000-0000-0002-000000000002';
  b5    CONSTANT uuid := '64000000-0000-0000-0002-000000000005';
  b7    CONSTANT uuid := '64000000-0000-0000-0002-000000000007';
BEGIN
  UPDATE bookings
     SET prescription_image_url = 'prescriptions/' || c_mai || '/' || id || '.jpg'
   WHERE id IN (b2, b7)
     AND prescription_image_url = 'prescriptions/demo/' || id || '.jpg';

  UPDATE bookings
     SET payment_status = 'UNPAID', settled_at = NULL
   WHERE id = b5
     AND payment_method = 'CASH'
     AND payment_status = 'SETTLED';

  UPDATE shift_logs s
     SET checkin_selfie_url = 'checkin-selfies/' || b.nurse_id || '/' || b.id || '.jpg'
    FROM bookings b
   WHERE b.id = s.booking_id
     AND b.nurse_id = n_an
     AND s.checkin_selfie_url = 'checkin-selfies/demo/' || b.id || '.jpg';
END $$;
