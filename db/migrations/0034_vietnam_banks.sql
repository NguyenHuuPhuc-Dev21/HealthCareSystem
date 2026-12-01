-- 0034_vietnam_banks.sql
-- Danh mục ngân hàng Việt Nam chuẩn Napas / VietQR dùng cho tài khoản nhận tiền của điều dưỡng.

CREATE TABLE IF NOT EXISTS banks (
  code VARCHAR(20) PRIMARY KEY,
  bin VARCHAR(10) NOT NULL,
  short_name VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_banks_active_order
  ON banks (is_active, sort_order, short_name);

INSERT INTO banks (code, bin, short_name, name, sort_order) VALUES
  ('VCB', '970436', 'Vietcombank', 'Ngân hàng TMCP Ngoại thương Việt Nam', 1),
  ('ICB', '970415', 'VietinBank', 'Ngân hàng TMCP Công thương Việt Nam', 2),
  ('BIDV', '970418', 'BIDV', 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam', 3),
  ('VBA', '970405', 'Agribank', 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam', 4),
  ('TCB', '970407', 'Techcombank', 'Ngân hàng TMCP Kỹ thương Việt Nam', 5),
  ('MB', '970422', 'MBBank', 'Ngân hàng TMCP Quân đội', 6),
  ('ACB', '970416', 'ACB', 'Ngân hàng TMCP Á Châu', 7),
  ('VPB', '970432', 'VPBank', 'Ngân hàng TMCP Việt Nam Thịnh Vượng', 8),
  ('TPB', '970423', 'TPBank', 'Ngân hàng TMCP Tiên Phong', 9),
  ('STB', '970403', 'Sacombank', 'Ngân hàng TMCP Sài Gòn Thương Tín', 10),
  ('HDB', '970437', 'HDBank', 'Ngân hàng TMCP Phát triển Thành phố Hồ Chí Minh', 11),
  ('VIB', '970441', 'VIB', 'Ngân hàng TMCP Quốc tế Việt Nam', 12),
  ('SHB', '970443', 'SHB', 'Ngân hàng TMCP Sài Gòn - Hà Nội', 13),
  ('MSB', '970426', 'MSB', 'Ngân hàng TMCP Hàng Hải Việt Nam', 14),
  ('OCB', '970448', 'OCB', 'Ngân hàng TMCP Phương Đông', 15),
  ('SEAB', '970440', 'SeABank', 'Ngân hàng TMCP Đông Nam Á', 16),
  ('EIB', '970431', 'Eximbank', 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam', 17),
  ('LPB', '970449', 'LPBank', 'Ngân hàng TMCP Lộc Phát Việt Nam', 18),
  ('NAB', '970428', 'NamABank', 'Ngân hàng TMCP Nam Á', 19),
  ('BAB', '970409', 'BacABank', 'Ngân hàng TMCP Bắc Á', 20),
  ('ABB', '970425', 'ABBank', 'Ngân hàng TMCP An Bình', 21),
  ('VAB', '970427', 'VietABank', 'Ngân hàng TMCP Việt Á', 22),
  ('BVB', '970438', 'BaoVietBank', 'Ngân hàng TMCP Bảo Việt', 23),
  ('KLB', '970452', 'KienLongBank', 'Ngân hàng TMCP Kiên Long', 24),
  ('PGB', '970430', 'PGBank', 'Ngân hàng TMCP Thịnh vượng và Phát triển', 25),
  ('SGB', '970400', 'Saigonbank', 'Ngân hàng TMCP Sài Gòn Công Thương', 26),
  ('VIETBANK', '970433', 'VietBank', 'Ngân hàng TMCP Việt Nam Thương Tín', 27),
  ('PVCB', '970412', 'PVcomBank', 'Ngân hàng TMCP Đại Chúng Việt Nam', 28),
  ('NCB', '970419', 'NCB', 'Ngân hàng TMCP Quốc Dân', 29),
  ('VCCB', '970454', 'BVBank', 'Ngân hàng TMCP Bản Việt', 30),
  ('COOPBANK', '970446', 'Co-opBank', 'Ngân hàng Hợp tác xã Việt Nam', 31),
  ('CAKE', '546034', 'CAKE', 'Ngân hàng số CAKE by VPBank', 32),
  ('UBANK', '546035', 'Ubank', 'Ngân hàng số Ubank by VPBank', 33),
  ('TIMO', '963388', 'Timo', 'Ngân hàng số Timo by Ban Viet Bank', 34),
  ('SHBVN', '970424', 'ShinhanBank', 'Ngân hàng TNHH MTV Shinhan Việt Nam', 35),
  ('HSBC', '458761', 'HSBC', 'Ngân hàng TNHH MTV HSBC Việt Nam', 36),
  ('SCVN', '970410', 'StandardChartered', 'Ngân hàng TNHH MTV Standard Chartered Việt Nam', 37),
  ('WVN', '970457', 'WooriBank', 'Ngân hàng TNHH MTV Woori Việt Nam', 38),
  ('PBVN', '970439', 'PublicBank', 'Ngân hàng TNHH MTV Public Việt Nam', 39),
  ('UOB', '970458', 'UOB', 'Ngân hàng TNHH MTV United Overseas Bank Việt Nam', 40),
  ('CIMB', '422589', 'CIMB', 'Ngân hàng TNHH MTV CIMB Việt Nam', 41),
  ('IVB', '970434', 'IndovinaBank', 'Ngân hàng TNHH Indovina', 42),
  ('VRB', '970421', 'VRB', 'Ngân hàng Liên doanh Việt - Nga', 43),
  ('MBV', '970414', 'MBV', 'Ngân hàng TNHH MTV Việt Nam Hiện Đại', 44),
  ('GPB', '970408', 'GPBank', 'Ngân hàng TMCP Dầu Khí Toàn Cầu', 45),
  ('VIKKI', '970406', 'Vikki', 'Ngân hàng Số Vikki', 46)
ON CONFLICT (code) DO UPDATE
  SET bin = EXCLUDED.bin,
      short_name = EXCLUDED.short_name,
      name = EXCLUDED.name,
      sort_order = EXCLUDED.sort_order;
