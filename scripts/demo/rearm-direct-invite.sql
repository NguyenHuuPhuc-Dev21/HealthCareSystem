-- Làm mới lời mời trực tiếp demo (seed 004, ca BK-…-D01) cho BS. Nguyễn Văn An — CHỈ dùng ở môi trường dev.
-- Lời mời thật chỉ có DIRECT_REQUEST_WINDOW_MINUTES (mặc định 15) phút để phản hồi; sau đó hết hạn đúng nghiệp vụ.
--
--   docker exec -i healthcare_postgres psql -U postgres -d healthcare_dev < scripts/demo/rearm-direct-invite.sql
UPDATE booking_offers o
   SET status = 'SENT', sent_at = now(), responded_at = NULL,
       expires_at = now() + make_interval(mins => COALESCE(
         (SELECT config_value::int FROM system_configs WHERE config_key = 'DIRECT_REQUEST_WINDOW_MINUTES'), 15))
  FROM bookings b
 WHERE b.id = o.booking_id
   AND o.booking_id = '64000000-0000-0000-0003-000000000004'
   AND o.offer_type = 'DIRECT_REQUEST'
   AND b.execution_status = 'MATCHING' AND b.nurse_id IS NULL;   -- không đụng vào ca đã được nhận
UPDATE notifications SET created_at = now(), is_read = FALSE, read_at = NULL,
       body = 'Gia đình Trần Thị Mai mời bạn thay băng vết thương — phản hồi trong 15 phút.'
 WHERE booking_id = '64000000-0000-0000-0003-000000000004' AND type = 'DIRECT_INVITE';
SELECT booking_id, status, expires_at FROM booking_offers WHERE booking_id = '64000000-0000-0000-0003-000000000004';
