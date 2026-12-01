-- =====================================================================
-- 005 — Giấy tờ đã duyệt cho BS. Nguyễn Văn An (0902000002, seed 001)
--
-- Seed 001 ghi GPHN thẳng vào nurse_profiles (gphn_number, gphn_expiry_date) nhưng
-- không tạo bản ghi nurse_credentials tương ứng. FE đọc GPHN qua
-- GET /nurse/onboarding → credentials[] (mapStatusToProfile), nên trang chủ, Giấy tờ
-- và tài khoản hiện "Chưa cập nhật" dù hồ sơ có GPHN. File này bổ sung các giấy tờ
-- APPROVED khớp đúng dữ liệu hồ sơ (cùng cách seed 003 làm cho 15 điều dưỡng demo).
-- Admin duyệt: 60000000-…-0001 (seed 001).
-- =====================================================================

INSERT INTO nurse_credentials (
  id, nurse_id, doc_type, file_url, document_number, issuing_authority, scope_of_practice,
  issued_date, expiry_date, verification_status, reviewed_by, reviewed_at
)
VALUES
  ('65000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002', 'GPHN',
   'nurse-gphn/60000000-0000-0000-0000-000000000002/65000000-0000-0000-0000-000000000001.pdf',
   '012345/BYT-CCHN', 'Bộ Y tế', 'Nội khoa & Điều dưỡng đa khoa',
   DATE '2023-12-31', DATE '2028-12-31', 'APPROVED', '60000000-0000-0000-0000-000000000001', now() - interval '60 days'),
  ('65000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000002', 'DEGREE',
   'nurse-degree/60000000-0000-0000-0000-000000000002/65000000-0000-0000-0000-000000000002.pdf',
   NULL, 'Đại học Y Dược TP.HCM', NULL,
   DATE '1994-07-15', NULL, 'APPROVED', '60000000-0000-0000-0000-000000000001', now() - interval '60 days'),
  ('65000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000002', 'RETIREMENT_DECISION',
   'nurse-retirement/60000000-0000-0000-0000-000000000002/65000000-0000-0000-0000-000000000003.pdf',
   'QĐ-1208/BVCR', 'Bệnh viện Chợ Rẫy', NULL,
   DATE '2022-06-30', NULL, 'APPROVED', '60000000-0000-0000-0000-000000000001', now() - interval '60 days')
ON CONFLICT DO NOTHING;

-- Hồ sơ nhân sự y tế nghỉ hưu (khớp giấy quyết định nghỉ hưu ở trên; seed 001 đã đặt TRUE)
UPDATE nurse_profiles SET is_retired_medical_staff = TRUE, years_of_exp = 30
 WHERE user_id = '60000000-0000-0000-0000-000000000002';
