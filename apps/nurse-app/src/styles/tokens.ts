/**
 * Elder-Friendly Design Tokens for Nurse Mobile App (React Native)
 * Unified with CareNest Web Clinical Ledger & Warm Precision (SRS §6 NFR-UI-01)
 */
export const tokens = {
  colors: {
    // 6 Core Semantic Tokens
    canvas: '#F5F6F2',
    paper: '#FFFFFF',
    subtle: '#EDF0EB',
    inkPrimary: '#102A24',
    inkSecondary: '#4A635D',
    inkMuted: '#526862',
    brandJade: '#0F6E5B',
    brandJadeDark: '#0B5546',
    brandJadeSoft: '#E6F2EE',
    borderHairline: '#D8E0DC',
    accentOchre: '#B45309',
    accentOchreSoft: '#FEF3C7',
    alertCrimson: '#B91C1C',
    alertCrimsonSoft: '#FEF2F2',

    // Bổ sung (audit UI/UX): các sắc độ trạng thái để không phải viết thẳng mã màu Tailwind trong màn hình
    borderStrong: '#B8C4BF',
    onAccent: '#FFFFFF',
    alertCrimsonDark: '#991B1B',
    alertCrimsonBorder: '#FCA5A5',
    accentOchreDark: '#92400E',
    accentOchreBorder: '#FCD34D',
    successSoft: '#ECFDF5',
    successBorder: '#A7F3D0',
    info: '#0369A1',
    infoSoft: '#E0F2FE',
    infoBorder: '#BAE6FD',

    // Compatibility aliases
    primary: '#0F6E5B',
    primaryDark: '#0B5546',
    background: '#F5F6F2',
    surface: '#FFFFFF',
    textMain: '#102A24',
    textMuted: '#4A635D',
    border: '#D8E0DC',
    error: '#B91C1C',
    success: '#15803D',
    warning: '#B45309',
  },
  /**
   * Thang cỡ chữ cố định — KHÔNG viết fontSize bằng số lẻ trong màn hình (npm run lint kiểm tra).
   * Theo docs/design/DESIGN.md §4 & §8 (Nurse elder-friendly): chữ NỘI DUNG dùng bodyLg (≥17px);
   * caption/body chỉ cho chữ phụ, mô tả, nhãn (spec "Phụ 13–14px"); micro chỉ cho số đếm trong huy hiệu tròn.
   */
  type: {
    micro: 11,
    caption: 13,
    body: 15,
    bodyLg: 17,
    title: 20,
    headline: 24,
    display: 32,
    hero: 40,
  },
  /** @deprecated dùng tokens.type.* — giữ lại để tương thích, đã khớp với thang mới */
  typography: {
    fontSizeBase: 17,
    fontSizeLarge: 20,
    fontSizeTitle: 24,
    lineHeightBase: 26,
  },
  spacing: {
    touchTargetMin: 48,
    /** DESIGN.md §7 — nút chính Nurse elder 56–60px */
    primaryButtonMin: 56,
    paddingBase: 16,
  },
  radii: {
    sm: 10,
    md: 14,
    lg: 18,
    pill: 999,
  },
};
