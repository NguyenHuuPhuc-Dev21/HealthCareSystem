-- 007_demo_da_nang_locations.sql
-- Chuyển toàn bộ dữ liệu demo về Đà Nẵng: vị trí điều dưỡng, địa chỉ + toạ độ người bệnh, toạ độ điểm danh,
-- nơi cấp GPHN. Điều dưỡng 05 (Hà Nội) giữ nguyên để vẫn có một người nằm ngoài bán kính tìm kiếm.
-- Seed đã áp dụng thì không được sửa (migrator kiểm checksum) → thay đổi đặt trong file mới này.
-- Địa chỉ theo đơn vị hành chính 2 cấp (phường – thành phố) áp dụng từ 01/07/2025.

-- 1. Hồ sơ người bệnh (seed 004) -----------------------------------------------------
UPDATE patient_profiles SET address_text = '112 Nguyễn Văn Linh, Phường Hải Châu, TP. Đà Nẵng',
       lat = 16.0598000, lng = 108.2140000
 WHERE id = '64000000-0000-0000-0001-000000000001';  -- Trần Văn Nam (ca A01 đang thực hiện)
UPDATE patient_profiles SET address_text = '25 Lê Duẩn, Phường Hải Châu, TP. Đà Nẵng',
       lat = 16.0716000, lng = 108.2187000
 WHERE id = '64000000-0000-0000-0001-000000000002';  -- Nguyễn Thị Lan
UPDATE patient_profiles SET address_text = '48 Hàm Nghi, Phường Thanh Khê, TP. Đà Nẵng',
       lat = 16.0632000, lng = 108.2078000
 WHERE id = '64000000-0000-0000-0001-000000000003';  -- Phạm Văn Thành
UPDATE patient_profiles SET address_text = '9 Võ Văn Kiệt, Phường An Hải, TP. Đà Nẵng',
       lat = 16.0641000, lng = 108.2361000
 WHERE id = '64000000-0000-0000-0001-000000000004';  -- Võ Thị Cúc

-- 2. Điều dưỡng demo BS. Nguyễn Văn An (seed 001/004): đang ở gần nhà bệnh nhân ca A01 --------
UPDATE nurse_profiles SET current_lat = 16.0603000, current_lng = 108.2146000
 WHERE user_id = '60000000-0000-0000-0000-000000000002';

-- Điểm danh ca A01 (cách nhà bệnh nhân ~35 m)
UPDATE shift_logs SET checkin_lat = 16.0601000, checkin_lng = 108.2143000
 WHERE booking_id = '64000000-0000-0000-0002-000000000001';

-- 3. 14 điều dưỡng demo (seed 003) — rải khắp các phường Đà Nẵng ------------------------
UPDATE nurse_profiles AS np SET current_lat = v.lat, current_lng = v.lng
  FROM (VALUES
    ('61000000-0000-0000-0000-000000000001'::uuid, 16.0678000, 108.2208000),  -- Hải Châu
    ('61000000-0000-0000-0000-000000000002'::uuid, 16.0472000, 108.2468000),  -- Ngũ Hành Sơn
    ('61000000-0000-0000-0000-000000000003'::uuid, 16.0748000, 108.1502000),  -- Hòa Khánh
    ('61000000-0000-0000-0000-000000000004'::uuid, 16.0821000, 108.2398000),  -- Sơn Trà
    ('61000000-0000-0000-0000-000000000006'::uuid, 16.0651000, 108.2049000),  -- Thanh Khê
    ('61000000-0000-0000-0000-000000000007'::uuid, 16.0302000, 108.2101000),  -- Cẩm Lệ
    ('61000000-0000-0000-0000-000000000008'::uuid, 16.0453000, 108.1902000),  -- Hòa Xuân / An Khê
    ('61000000-0000-0000-0000-000000000009'::uuid, 16.0689000, 108.2231000),  -- Hải Châu
    ('61000000-0000-0000-0000-000000000010'::uuid, 16.0203000, 108.2498000),  -- Ngũ Hành Sơn (xa)
    ('61000000-0000-0000-0000-000000000011'::uuid, 16.0562000, 108.2279000),  -- Hòa Cường
    ('61000000-0000-0000-0000-000000000014'::uuid, 16.0521000, 108.2118000),  -- Hòa Cường
    ('61000000-0000-0000-0000-000000000015'::uuid, 16.0401000, 108.2003000)   -- Cẩm Lệ
  ) AS v(user_id, lat, lng)
 WHERE np.user_id = v.user_id;

-- 4. Nơi cấp GPHN và nội dung thông báo còn nhắc TP.HCM -----------------------------------
UPDATE nurse_credentials SET issuing_authority = 'Sở Y tế TP. Đà Nẵng'
 WHERE issuing_authority = 'Sở Y tế TP.HCM';
UPDATE notifications SET body = replace(body, 'tại Quận 3', 'tại phường Hải Châu')
 WHERE user_id = '60000000-0000-0000-0000-000000000002' AND body LIKE '%tại Quận 3%';
