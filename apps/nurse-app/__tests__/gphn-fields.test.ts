import {
  GPHN_AUTHORITY_OPTIONS,
  GPHN_SCOPE_OPTIONS,
  gphnDateErrors,
  localTodayIso,
  nextDayIso,
} from '../src/lib/gphn-fields';

describe('gphn-fields standardization', () => {
  it('formats localTodayIso in YYYY-MM-DD using local calendar date', () => {
    const sample = new Date(2026, 6, 5, 1, 30, 0); // 2026-07-05 local
    expect(localTodayIso(sample)).toBe('2026-07-05');
  });

  it('computes nextDayIso across month and year boundaries', () => {
    expect(nextDayIso('2026-07-05')).toBe('2026-07-06');
    expect(nextDayIso('2026-12-31')).toBe('2027-01-01');
  });

  it('validates issued and expiry dates with gphnDateErrors', () => {
    const today = '2026-10-15';

    expect(gphnDateErrors('2026-10-16', '2030-01-01', today)).toEqual({
      issued: 'Ngày cấp không thể ở tương lai.',
      expiry: '',
    });

    expect(gphnDateErrors('2024-05-01', '2024-05-01', today)).toEqual({
      issued: '',
      expiry: 'Ngày hết hạn phải sau ngày cấp.',
    });

    expect(gphnDateErrors('2020-01-01', '2026-10-15', today)).toEqual({
      issued: '',
      expiry: 'GPHN đã hết hạn — ngày hết hạn phải sau hôm nay.',
    });

    expect(gphnDateErrors('2020-01-01', '2026-10-16', today)).toEqual({
      issued: '',
      expiry: '',
    });
  });

  it('exports standard GPHN authority and scope option lists', () => {
    expect(GPHN_AUTHORITY_OPTIONS).toContain('Bộ Y tế');
    expect(GPHN_AUTHORITY_OPTIONS).toContain('Sở Y tế TP. Đà Nẵng');
    expect(GPHN_AUTHORITY_OPTIONS.length).toBe(37);

    expect(GPHN_SCOPE_OPTIONS).toContain('Điều dưỡng đa khoa');
    expect(GPHN_SCOPE_OPTIONS).toContain('Hộ sinh');
    expect(GPHN_SCOPE_OPTIONS.length).toBe(14);
  });
});
