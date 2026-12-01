-- =====================================================================
-- 004 — Ngày làm việc demo cho điều dưỡng BS. Nguyễn Văn An (0902000002)
--       Đồng bộ dữ liệu DB với các màn nurse-web / nurse-app khi chạy API thật
--       (USE_MOCK_*=false): trang chủ, ca của tôi, bảng việc, lời mời trực tiếp,
--       lịch rảnh, ví & lịch sử giao dịch, hoa hồng tiền mặt, đánh giá, điểm uy tín,
--       thông báo, chat trong ca.
--
-- Mọi người trong file này là nhân vật giả lập. Không có ai là người thật.
--
-- Thời gian tính TƯƠNG ĐỐI theo lúc seed được chạy (seed chỉ chạy 1 lần):
--   * ca B1 đang thực hiện: bắt đầu 1 giờ trước, kết thúc sau 3 giờ;
--   * ca sắp tới, việc trên bảng việc, lời mời trực tiếp: ở tương lai
--     (worker booking-expiry chỉ hủy booking MATCHING đã tới giờ bắt đầu);
--   * hạn nộp hoa hồng tiền mặt còn ~20 giờ — KHÔNG để quá hạn, vì quá hạn sẽ
--     tạm khóa nhận ca của tài khoản demo.
-- Muốn làm mới các mốc giờ: tạo lại database (npm run docker:down -- -v …).
--
--   Mã         Trạng thái     Thanh toán              Màn hiển thị
--   B1 (A01)   IN_PROGRESS    chuyển khoản, tạm giữ   Trang chủ, Ca của tôi, Bảng điều hành ca, Chat
--   B2 (A02)   CONFIRMED      chuyển khoản, tạm giữ   Ca sắp tới — truyền dịch có y lệnh (Cấp 2)
--   B3 (A03)   CONFIRMED      tiền mặt                Ca sắp tới — ca 8 giờ
--   B4 (A04)   COMPLETED      đã quyết toán           Lịch sử ca, đánh giá 2 chiều đã công khai
--   B5 (A05)   COMPLETED      tiền mặt                Hoa hồng tiền mặt cần nộp (còn hạn)
--   B6 (A06)   COMPLETED      đã quyết toán           Đánh giá đang chờ điều dưỡng gửi
--   B7 (A07)   COMPLETED      đã quyết toán           Đánh giá nhận được có tag
--   J1–J3      MATCHING       bảng việc               Việc làm
--   D1         MATCHING       lời mời trực tiếp       Lời mời trực tiếp (15 phút — DIRECT_REQUEST_WINDOW_MINUTES)
-- =====================================================================

DO $$
DECLARE
  n_an      CONSTANT uuid := '60000000-0000-0000-0000-000000000002'; -- điều dưỡng (seed 001)
  c_mai     CONSTANT uuid := '60000000-0000-0000-0000-000000000003'; -- người nhà (seed 001)
  c_hung    CONSTANT uuid := '64000000-0000-0000-0000-000000000001'; -- người nhà thứ 2 (mới)

  p_nam     CONSTANT uuid := '64000000-0000-0000-0001-000000000001';
  p_lan     CONSTANT uuid := '64000000-0000-0000-0001-000000000002';
  p_thanh   CONSTANT uuid := '64000000-0000-0000-0001-000000000003';
  p_cuc     CONSTANT uuid := '64000000-0000-0000-0001-000000000004';

  s_wound   CONSTANT uuid := '50000000-0000-0000-0000-000000000001';
  s_bath    CONSTANT uuid := '50000000-0000-0000-0000-000000000002';
  s_shift4  CONSTANT uuid := '50000000-0000-0000-0000-000000000003';
  s_shift8  CONSTANT uuid := '50000000-0000-0000-0000-000000000004';
  s_iv      CONSTANT uuid := '50000000-0000-0000-0000-000000000010';
  s_cath    CONSTANT uuid := '50000000-0000-0000-0000-000000000011';
  s_inj     CONSTANT uuid := '50000000-0000-0000-0000-000000000012';

  b1 CONSTANT uuid := '64000000-0000-0000-0002-000000000001';
  b2 CONSTANT uuid := '64000000-0000-0000-0002-000000000002';
  b3 CONSTANT uuid := '64000000-0000-0000-0002-000000000003';
  b4 CONSTANT uuid := '64000000-0000-0000-0002-000000000004';
  b5 CONSTANT uuid := '64000000-0000-0000-0002-000000000005';
  b6 CONSTANT uuid := '64000000-0000-0000-0002-000000000006';
  b7 CONSTANT uuid := '64000000-0000-0000-0002-000000000007';
  j1 CONSTANT uuid := '64000000-0000-0000-0003-000000000001';
  j2 CONSTANT uuid := '64000000-0000-0000-0003-000000000002';
  j3 CONSTANT uuid := '64000000-0000-0000-0003-000000000003';
  d1 CONSTANT uuid := '64000000-0000-0000-0003-000000000004';

  t0  timestamptz := date_trunc('minute', now());
  d0  date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;     -- "hôm nay" theo giờ Việt Nam
  w_an uuid;
  code_prefix text;
BEGIN
  IF EXISTS (SELECT 1 FROM bookings WHERE id = b1) THEN
    RAISE NOTICE 'seed 004: dữ liệu demo đã có, bỏ qua';
    RETURN;
  END IF;
  code_prefix := 'BK-' || to_char(d0, 'YYYYMMDD') || '-';

  -- Giờ địa phương VN của ngày d0 + n → timestamptz
  -- (dùng biểu thức inline: ((d0 + n) + time 'HH:MM') AT TIME ZONE 'Asia/Ho_Chi_Minh')

  -- 1. Điều dưỡng: vị trí hiện tại (Quận 3) để bảng việc tính được khoảng cách ----------
  UPDATE nurse_profiles
     SET current_lat = 10.7797000, current_lng = 106.6866000, is_online = TRUE
   WHERE user_id = n_an;

  -- 2. Người nhà thứ 2 + hồ sơ người bệnh (đã đồng ý chia sẻ dữ liệu → điều dưỡng xem được hồ sơ)
  INSERT INTO users (id, phone, full_name, gender, role, kyc_status, status)
  VALUES (c_hung, '0903000004', 'Phạm Quốc Hưng', 'MALE', 'PATIENT', 'VERIFIED', 'ACTIVE')
  ON CONFLICT DO NOTHING;
  INSERT INTO wallets (user_id, available_balance, escrow_locked_balance, deposit_balance, wallet_status)
  VALUES (c_hung, 3000000, 0, 0, 'ACTIVE') ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO patient_profiles (id, customer_id, full_name, dob, gender, weight_kg, mobility_status, medical_history,
                                address_text, location_type, lat, lng, data_consent_accepted, consent_timestamp)
  VALUES
    (p_nam,   c_mai,  'Trần Văn Nam',     DATE '1944-03-12', 'MALE',   58, 'PARTIAL',
     'Nhồi máu não cũ (2025), yếu nửa người phải. Tăng huyết áp. Dị ứng Penicillin.',
     '112 Nguyễn Thị Minh Khai, Phường Võ Thị Sáu, Quận 3, TP.HCM', 'HOME', 10.7781000, 106.6919000, TRUE, t0 - interval '40 days'),
    (p_lan,   c_mai,  'Nguyễn Thị Lan',   DATE '1950-08-02', 'FEMALE', 52, 'NORMAL',
     'Đái tháo đường type 2, mất nước nhẹ sau viêm dạ dày ruột — truyền dịch theo y lệnh.',
     '25 Sư Vạn Hạnh, Phường 12, Quận 10, TP.HCM', 'HOME', 10.7716000, 106.6688000, TRUE, t0 - interval '40 days'),
    (p_thanh, c_hung, 'Phạm Văn Thành',   DATE '1958-11-20', 'MALE',   70, 'BEDRIDDEN',
     'Sau phẫu thuật thay khớp háng trái, nằm lâu. Có ống thông tiểu lưu.',
     '48 Lê Văn Sỹ, Phường 13, Quận Phú Nhuận, TP.HCM', 'HOME', 10.7942000, 106.6741000, TRUE, t0 - interval '20 days'),
    (p_cuc,   c_hung, 'Võ Thị Cúc',       DATE '1947-01-30', 'FEMALE', 49, 'PARTIAL',
     'Loét cùng cụt độ 2. Suy tim độ II.',
     '9 Trần Quang Khải, Phường Tân Định, Quận 1, TP.HCM', 'HOME', 10.7924000, 106.6912000, TRUE, t0 - interval '20 days')
  ON CONFLICT DO NOTHING;

  -- 3. Ca của điều dưỡng ------------------------------------------------------------
  -- platform_fee = 15% hoa hồng (BR — giá việc hiển thị kèm số thực nhận sau 15%)
  INSERT INTO bookings (id, booking_code, customer_id, patient_profile_id, nurse_id, service_id, matching_mode,
                        payment_method, start_time, end_time, base_amount, platform_fee, total_amount,
                        execution_status, payment_status, prescription_image_url, prescription_issued_date,
                        prescription_verified_by_nurse, commission_due_at, settled_at, created_at)
  VALUES
    -- B1: đang thực hiện
    (b1, code_prefix || 'A01', c_mai, p_nam, n_an, s_shift4, 'JOB_BOARD', 'BANK_TRANSFER',
     t0 - interval '1 hour', t0 + interval '3 hours', 400000, 60000, 400000,
     'IN_PROGRESS', 'ESCROW_HELD', NULL, NULL, FALSE, NULL, NULL, t0 - interval '2 days'),
    -- B2: ngày mai 08:00–09:00, truyền dịch có y lệnh (Cấp 2)
    (b2, code_prefix || 'A02', c_mai, p_lan, n_an, s_iv, 'JOB_BOARD', 'BANK_TRANSFER',
     ((d0 + 1) + time '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 + 1) + time '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     350000, 52500, 350000, 'CONFIRMED', 'ESCROW_HELD',
     'prescriptions/' || c_mai || '/' || b2 || '.jpg', d0 - 1, FALSE, NULL, NULL, t0 - interval '1 day'),
    -- B3: ngày kia 07:00–15:00, ca 8 giờ, tiền mặt
    (b3, code_prefix || 'A03', c_hung, p_thanh, n_an, s_shift8, 'JOB_BOARD', 'CASH',
     ((d0 + 2) + time '07:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 + 2) + time '15:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     750000, 112500, 750000, 'CONFIRMED', 'UNPAID', NULL, NULL, FALSE, NULL, NULL, t0 - interval '1 day'),
    -- B4: hôm qua, đã quyết toán
    (b4, code_prefix || 'A04', c_mai, p_nam, n_an, s_shift4, 'JOB_BOARD', 'BANK_TRANSFER',
     ((d0 - 1) + time '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 - 1) + time '12:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     400000, 60000, 400000, 'COMPLETED', 'SETTLED', NULL, NULL, FALSE, NULL,
     ((d0 - 1) + time '13:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', t0 - interval '4 days'),
    -- B5: sáng nay, tiền mặt → hoa hồng 15% cần nộp trong 24 giờ sau ca (còn ~20 giờ)
    (b5, code_prefix || 'A05', c_hung, p_cuc, n_an, s_wound, 'JOB_BOARD', 'CASH',
     t0 - interval '5 hours', t0 - interval '4 hours', 200000, 30000, 200000, 'COMPLETED', 'SETTLED',
     NULL, NULL, FALSE, t0 + interval '20 hours', t0 - interval '4 hours', t0 - interval '3 days'),
    -- B6: 5 ngày trước — điều dưỡng chưa đánh giá khách
    (b6, code_prefix || 'A06', c_hung, p_cuc, n_an, s_bath, 'JOB_BOARD', 'BANK_TRANSFER',
     ((d0 - 5) + time '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 - 5) + time '10:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     250000, 37500, 250000, 'COMPLETED', 'SETTLED', NULL, NULL, FALSE, NULL,
     ((d0 - 5) + time '11:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', t0 - interval '7 days'),
    -- B7: 10 ngày trước — tiêm insulin theo đơn
    (b7, code_prefix || 'A07', c_mai, p_lan, n_an, s_inj, 'JOB_BOARD', 'BANK_TRANSFER',
     ((d0 - 10) + time '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 - 10) + time '18:45') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     180000, 27000, 180000, 'COMPLETED', 'SETTLED', 'prescriptions/' || c_mai || '/' || b7 || '.jpg', d0 - 11, TRUE, NULL,
     ((d0 - 10) + time '19:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', t0 - interval '12 days');

  -- 4. Nhật ký ca (shift_logs) -----------------------------------------------------
  -- B1 đang làm: đã điểm danh 35 m, đã đánh giá 30 phút đầu, có 1 lần đo sinh tồn ban đầu
  INSERT INTO shift_logs (booking_id, checkin_time, checkin_lat, checkin_lng, checkin_distance_m, checkin_selfie_url,
                          initial_assessment, assessed_at, vital_signs_log, care_activities_log, progress_notes, updated_at)
  VALUES (
    b1, t0 - interval '58 minutes', 10.7783000, 106.6921000, 35, 'checkin-selfies/' || n_an || '/' || b1 || '.jpg',
    jsonb_build_object('actualMobility', 'PARTIAL', 'mentalStatus', 'Tỉnh, tiếp xúc tốt, nói chậm',
                       'isConditionMatched', true, 'mismatchReason', null, 'requestedAction', null),
    t0 - interval '40 minutes',
    jsonb_build_array(jsonb_build_object(
      'id', '64000000-0000-0000-0004-000000000001', 'kind', 'INITIAL',
      'recordedAt', to_char((t0 - interval '45 minutes') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'measuredAt', to_char((t0 - interval '45 minutes') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'heartRate', 78, 'bloodPressureSystolic', 138, 'bloodPressureDiastolic', 84,
      'temperature', 36.8, 'spo2', 97, 'respiratoryRate', 18, 'bloodGlucose', null, 'notes', null)),
    jsonb_build_array(
      jsonb_build_object('id', 'INITIAL_VITALS', 'title', 'Đo sinh hiệu ban đầu (mạch, huyết áp, nhiệt độ, SpO2)',
                         'category', 'VITALS', 'mandatory', true, 'completed', true,
                         'completedAt', to_char((t0 - interval '45 minutes') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
      jsonb_build_object('id', 'CARE_PROCEDURE', 'title', 'Thực hiện quy trình chăm sóc theo dịch vụ đã đặt',
                         'category', 'CARE', 'mandatory', true, 'completed', false, 'completedAt', null),
      jsonb_build_object('id', 'FINAL_VITALS_HANDOVER', 'title', 'Đo sinh hiệu cuối ca và hướng dẫn người nhà theo dõi',
                         'category', 'HANDOVER', 'mandatory', true, 'completed', false, 'completedAt', null)),
    jsonb_build_array(jsonb_build_object(
      'id', '64000000-0000-0000-0005-000000000001',
      'at', to_char((t0 - interval '30 minutes') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'text', 'Hướng dẫn tập vận động tay phải 15 phút, bệnh nhân hợp tác tốt.')),
    t0 - interval '30 minutes'
  );

  -- Các ca đã xong: điểm danh + ra về + bàn giao
  INSERT INTO shift_logs (booking_id, checkin_time, checkin_lat, checkin_lng, checkin_distance_m, checkin_selfie_url,
                          checkout_time, vital_signs_log, care_activities_log, handover_note, updated_at)
  SELECT b.id, b.start_time + interval '3 minutes', p.lat, p.lng, 20, 'checkin-selfies/' || b.nurse_id || '/' || b.id || '.jpg',
         b.end_time - interval '2 minutes', '[]'::jsonb, '[]'::jsonb, h.note, b.end_time
    FROM bookings b
    JOIN patient_profiles p ON p.id = b.patient_profile_id
    JOIN (VALUES
      (b4, 'Sinh hiệu ổn định. Đã tập vận động thụ động, nhắc người nhà cho uống đủ 1,5 lít nước/ngày.'),
      (b5, 'Đã thay băng vết loét cùng cụt, vết loét khô, không chảy dịch. Hẹn thay băng sau 2 ngày.'),
      (b6, 'Đã tắm gội, vệ sinh răng miệng, thay ga giường. Da vùng cùng cụt hồng, không đỏ.'),
      (b7, 'Tiêm insulin 10 UI dưới da bụng đúng y lệnh. Đường huyết trước tiêm 168 mg/dL.')
    ) AS h(id, note) ON h.id = b.id;

  -- 5. Bảng việc (J1–J3) + lời mời trực tiếp (D1) ------------------------------------
  INSERT INTO bookings (id, booking_code, customer_id, patient_profile_id, nurse_id, service_id, matching_mode,
                        payment_method, start_time, end_time, base_amount, platform_fee, total_amount,
                        execution_status, payment_status, prescription_image_url, prescription_issued_date,
                        matching_started_at, created_at)
  VALUES
    (j1, code_prefix || 'J01', c_hung, p_thanh, NULL, s_shift4, 'JOB_BOARD', 'CASH',
     ((d0 + 1) + time '14:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 + 1) + time '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     400000, 60000, 400000, 'MATCHING', 'UNPAID', NULL, NULL, t0 - interval '2 hours', t0 - interval '2 hours'),
    (j2, code_prefix || 'J02', c_hung, p_thanh, NULL, s_cath, 'JOB_BOARD', 'BANK_TRANSFER',
     ((d0 + 3) + time '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 + 3) + time '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     300000, 45000, 300000, 'MATCHING', 'ESCROW_HELD', 'prescriptions/demo/' || j2 || '.jpg', d0 - 2,
     t0 - interval '5 hours', t0 - interval '5 hours'),
    (j3, code_prefix || 'J03', c_mai, p_nam, NULL, s_shift8, 'JOB_BOARD', 'BANK_TRANSFER',
     ((d0 + 5) + time '07:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 + 5) + time '15:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     750000, 112500, 750000, 'MATCHING', 'ESCROW_HELD', NULL, NULL, t0 - interval '1 hour', t0 - interval '1 hour'),
    (d1, code_prefix || 'D01', c_mai, p_lan, NULL, s_wound, 'JOB_BOARD', 'BANK_TRANSFER',
     ((d0 + 4) + time '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d0 + 4) + time '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
     200000, 30000, 200000, 'MATCHING', 'ESCROW_HELD', NULL, NULL, t0 - interval '20 minutes', t0 - interval '20 minutes');

  -- Cửa sổ phản hồi theo cấu hình hệ thống (mặc định 15 phút, BR-08 §2.2). Lời mời hết hạn sau đó đúng
  -- nghiệp vụ; để demo lại chạy scripts/demo/rearm-direct-invite.sql.
  INSERT INTO booking_offers (booking_id, nurse_id, offer_type, status, sent_at, expires_at)
  VALUES (d1, n_an, 'DIRECT_REQUEST', 'SENT', t0, t0 + make_interval(mins => COALESCE(
    (SELECT config_value::int FROM system_configs WHERE config_key = 'DIRECT_REQUEST_WINDOW_MINUTES'), 15)));

  -- 6. Lịch rảnh: T2–CN 07:00–21:00, 1 ngày nghỉ, 1 ngày mở riêng buổi tối ----------
  INSERT INTO nurse_availabilities (nurse_id, day_of_week, specific_date, start_time, end_time, availability_type)
  SELECT n_an, dow, NULL, time '07:00', time '21:00', 'RECURRING_AVAILABLE' FROM generate_series(0, 6) AS dow;
  INSERT INTO nurse_availabilities (nurse_id, day_of_week, specific_date, start_time, end_time, availability_type)
  VALUES (n_an, NULL, d0 + 8, time '00:00', time '23:59', 'TIME_OFF_EXCEPTION'),
         (n_an, NULL, d0 + 6, time '19:00', time '22:00', 'DATE_AVAILABLE');

  -- 7. Đánh giá -------------------------------------------------------------------
  INSERT INTO reviews (booking_id, reviewer_id, reviewee_id, reviewer_role, rating, comment, tags, is_visible, created_at)
  VALUES
    (b4, c_mai, n_an, 'PATIENT', 5, 'Bác sĩ An rất tận tâm, hướng dẫn gia đình kỹ cách tập cho ông.',
     ARRAY['Đúng giờ', 'Chuyên môn tốt', 'Tận tâm'], TRUE, ((d0 - 1) + time '15:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    (b4, n_an, c_mai, 'NURSE', 5, 'Gia đình chuẩn bị đầy đủ, hợp tác tốt.',
     ARRAY['Hợp tác'], TRUE, ((d0 - 1) + time '13:30') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    (b7, c_mai, n_an, 'PATIENT', 4, 'Tiêm nhẹ tay, giải thích rõ. Đến trễ 10 phút do kẹt xe.',
     ARRAY['Chuyên môn tốt', 'Giải thích rõ ràng'], TRUE, ((d0 - 10) + time '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    (b7, n_an, c_mai, 'NURSE', 5, NULL, ARRAY['Hợp tác'], TRUE, ((d0 - 10) + time '20:00') AT TIME ZONE 'Asia/Ho_Chi_Minh');

  -- 8. Điểm uy tín: lịch sử biến động (100 → 95 → 98) --------------------------------
  INSERT INTO trust_score_events (nurse_id, reason, requested_delta, applied_delta, score_before, score_after, note, created_at)
  VALUES
    (n_an, 'CANCEL_OVER_12H', -5, -5, 100, 95, 'Hủy ca trước giờ hẹn hơn 12 giờ (lý do sức khỏe).', t0 - interval '20 days'),
    (n_an, 'GOOD_RATING_RECOVERY', 3, 3, 95, 98, 'Phục hồi điểm nhờ chuỗi đánh giá tốt.', t0 - interval '6 days');
  UPDATE nurse_profiles SET trust_score = 98, rating_avg = 4.5 WHERE user_id = n_an;

  -- 9. Ví: lịch sử giao dịch khớp số dư cuối ---------------------------------------
  --   Khả dụng: 1.500.000 (seed 001) +153.000 (B7) −1.000.000 (rút) +212.500 (B6) +340.000 (B4) = 1.205.500
  --   Ký quỹ:   0 → 300.000 (nạp ký quỹ 30 ngày trước)
  SELECT id INTO w_an FROM wallets WHERE user_id = n_an;
  INSERT INTO wallet_transactions (wallet_id, booking_id, idempotency_key, tx_type, balance_type, amount,
                                   balance_before, balance_after, status, created_at, external_ref)
  VALUES
    (w_an, NULL, 'seed004:deposit-topup',  'TOPUP',          'DEPOSIT',   300000,       0,  300000, 'COMPLETED', t0 - interval '30 days', 'VIETQR-DEMO-0001'),
    (w_an, b7,   'seed004:release-b7',     'ESCROW_RELEASE', 'AVAILABLE', 153000, 1500000, 1653000, 'COMPLETED', ((d0 - 10) + time '19:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL),
    (w_an, NULL, 'seed004:withdraw-1',     'WITHDRAW',       'AVAILABLE', 1000000, 1653000, 653000, 'COMPLETED', t0 - interval '8 days', 'VCB-DEMO-****6789'),
    (w_an, b6,   'seed004:release-b6',     'ESCROW_RELEASE', 'AVAILABLE', 212500,  653000,  865500, 'COMPLETED', ((d0 - 5) + time '11:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL),
    (w_an, b4,   'seed004:release-b4',     'ESCROW_RELEASE', 'AVAILABLE', 340000,  865500, 1205500, 'COMPLETED', ((d0 - 1) + time '13:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL);
  UPDATE wallets SET available_balance = 1205500, deposit_balance = 300000 WHERE id = w_an;

  -- 10. Chat trong ca B1 ------------------------------------------------------------
  INSERT INTO conversations_messages (booking_id, sender_id, receiver_id, message_type, content, is_read, created_at, read_at)
  VALUES
    (b1, c_mai, n_an, 'TEXT', 'Chào bác sĩ, ông nhà tôi sáng nay ăn được nửa chén cháo.', TRUE,  t0 - interval '70 minutes', t0 - interval '65 minutes'),
    (b1, n_an, c_mai, 'TEXT', 'Dạ em ghi nhận, em sẽ theo dõi thêm và đo đường huyết cho ông.', TRUE, t0 - interval '64 minutes', t0 - interval '60 minutes'),
    (b1, c_mai, n_an, 'TEXT', 'Cảm ơn bác sĩ. Thuốc huyết áp tôi để trên bàn đầu giường nhé.', FALSE, t0 - interval '10 minutes', NULL);

  -- 11. Thông báo -----------------------------------------------------------------
  INSERT INTO notifications (user_id, booking_id, title, body, channel, priority, delivery_status, is_read, read_at, type, data, created_at)
  VALUES
    (n_an, d1, 'Lời mời nhận ca trực tiếp', 'Gia đình Trần Thị Mai mời bạn thay băng vết thương — phản hồi trong 15 phút.',
     'IN_APP', 'HIGH', 'SENT', FALSE, NULL, 'DIRECT_INVITE', jsonb_build_object('bookingId', d1), t0),
    (n_an, b1, 'Tin nhắn mới từ người nhà', 'Cảm ơn bác sĩ. Thuốc huyết áp tôi để trên bàn đầu giường nhé.',
     'IN_APP', 'NORMAL', 'SENT', FALSE, NULL, 'NEW_MESSAGE', jsonb_build_object('bookingId', b1), t0 - interval '10 minutes'),
    (n_an, b5, 'Hoa hồng tiền mặt cần nộp', 'Ca ' || code_prefix || 'A05: nộp 30.000đ hoa hồng trước hạn để không bị tạm khóa nhận ca.',
     'IN_APP', 'HIGH', 'SENT', FALSE, NULL, 'COMMISSION_DUE', jsonb_build_object('bookingId', b5), t0 - interval '4 hours'),
    (n_an, j3, 'Việc mới phù hợp chuyên môn', 'Ca chăm sóc toàn diện 8 giờ tại Quận 3 — 750.000đ.',
     'IN_APP', 'NORMAL', 'SENT', FALSE, NULL, 'NEW_JOB', jsonb_build_object('bookingId', j3), t0 - interval '1 hour'),
    (n_an, b2, 'Nhắc lịch ca ngày mai', 'Truyền dịch tại nhà lúc 08:00 — nhớ mang theo bộ dây truyền và đối chiếu y lệnh.',
     'IN_APP', 'NORMAL', 'SENT', TRUE, t0 - interval '3 hours', 'SHIFT_REMINDER', jsonb_build_object('bookingId', b2), t0 - interval '5 hours'),
    (n_an, b4, 'Bạn nhận được đánh giá 5★', 'Gia đình Trần Thị Mai đã đánh giá ca ' || code_prefix || 'A04.',
     'IN_APP', 'NORMAL', 'SENT', TRUE, t0 - interval '20 hours', 'REVIEW_RECEIVED', jsonb_build_object('bookingId', b4), ((d0 - 1) + time '15:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    (n_an, b4, 'Đã quyết toán 340.000đ', 'Tiền ca ' || code_prefix || 'A04 đã vào số dư khả dụng.',
     'IN_APP', 'NORMAL', 'SENT', TRUE, t0 - interval '20 hours', 'SETTLEMENT_DONE', jsonb_build_object('bookingId', b4), ((d0 - 1) + time '13:00') AT TIME ZONE 'Asia/Ho_Chi_Minh');
END
$$;
