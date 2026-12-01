/**
 * Gợi ý cho các ô của Giấy phép hành nghề (GPHN) — dùng ở hồ sơ đăng ký (OnboardingWizard) và gia hạn GPHN
 * (CredentialsPage). Ô vẫn cho gõ tự do (<input list> + <datalist>): GPHN cũ có thể do Sở Y tế của tỉnh
 * trước sáp nhập (trước 01/07/2025) cấp, hoặc ghi phạm vi theo cách khác.
 */

/** Ngày hôm nay theo giờ máy người dùng (YYYY-MM-DD). Không dùng toISOString(): đó là giờ UTC, lệch 7 tiếng. */
export function localTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Ngày kế tiếp của một ngày YYYY-MM-DD. */
export function nextDayIso(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return localTodayIso(new Date(y, m - 1, d + 1));
}

/**
 * Lỗi ngày cấp / ngày hết hạn (giống kiểm tra ở backend nurse-onboarding & credential-review):
 * ngày cấp không được ở tương lai; ngày hết hạn phải sau ngày cấp và sau hôm nay.
 */
export function gphnDateErrors(issued: string, expiry: string, today: string = localTodayIso()) {
  return {
    issued: issued && issued > today ? 'Ngày cấp không thể ở tương lai.' : '',
    expiry: !expiry
      ? ''
      : issued && expiry <= issued
        ? 'Ngày hết hạn phải sau ngày cấp.'
        : expiry <= today
          ? 'GPHN đã hết hạn — ngày hết hạn phải sau hôm nay.'
          : '',
  };
}

/** Cơ quan cấp GPHN: Bộ Y tế, cơ quan y tế ngành, và Sở Y tế 34 tỉnh, thành phố (từ 01/07/2025). */
export const GPHN_AUTHORITY_OPTIONS: readonly string[] = [
  'Bộ Y tế',
  'Cục Quân y — Bộ Quốc phòng',
  'Cục Y tế — Bộ Công an',
  'Sở Y tế TP. Hà Nội',
  'Sở Y tế TP. Hồ Chí Minh',
  'Sở Y tế TP. Đà Nẵng',
  'Sở Y tế TP. Hải Phòng',
  'Sở Y tế TP. Cần Thơ',
  'Sở Y tế TP. Huế',
  'Sở Y tế tỉnh An Giang',
  'Sở Y tế tỉnh Bắc Ninh',
  'Sở Y tế tỉnh Cà Mau',
  'Sở Y tế tỉnh Cao Bằng',
  'Sở Y tế tỉnh Đắk Lắk',
  'Sở Y tế tỉnh Điện Biên',
  'Sở Y tế tỉnh Đồng Nai',
  'Sở Y tế tỉnh Đồng Tháp',
  'Sở Y tế tỉnh Gia Lai',
  'Sở Y tế tỉnh Hà Tĩnh',
  'Sở Y tế tỉnh Hưng Yên',
  'Sở Y tế tỉnh Khánh Hòa',
  'Sở Y tế tỉnh Lai Châu',
  'Sở Y tế tỉnh Lâm Đồng',
  'Sở Y tế tỉnh Lạng Sơn',
  'Sở Y tế tỉnh Lào Cai',
  'Sở Y tế tỉnh Nghệ An',
  'Sở Y tế tỉnh Ninh Bình',
  'Sở Y tế tỉnh Phú Thọ',
  'Sở Y tế tỉnh Quảng Ngãi',
  'Sở Y tế tỉnh Quảng Ninh',
  'Sở Y tế tỉnh Quảng Trị',
  'Sở Y tế tỉnh Sơn La',
  'Sở Y tế tỉnh Tây Ninh',
  'Sở Y tế tỉnh Thái Nguyên',
  'Sở Y tế tỉnh Thanh Hóa',
  'Sở Y tế tỉnh Tuyên Quang',
  'Sở Y tế tỉnh Vĩnh Long',
];

/** Phạm vi hành nghề thường gặp của điều dưỡng / hộ sinh / y, bác sĩ nghỉ hưu nhận chăm sóc tại nhà. */
export const GPHN_SCOPE_OPTIONS: readonly string[] = [
  'Điều dưỡng đa khoa',
  'Điều dưỡng hồi sức cấp cứu',
  'Điều dưỡng nội khoa',
  'Điều dưỡng ngoại khoa',
  'Điều dưỡng nhi khoa',
  'Điều dưỡng lão khoa',
  'Điều dưỡng sản phụ khoa',
  'Điều dưỡng phục hồi chức năng',
  'Hộ sinh',
  'Y sĩ đa khoa',
  'Khám bệnh, chữa bệnh đa khoa',
  'Khám bệnh, chữa bệnh nội khoa',
  'Khám bệnh, chữa bệnh y học cổ truyền',
  'Kỹ thuật y — Phục hồi chức năng',
];
