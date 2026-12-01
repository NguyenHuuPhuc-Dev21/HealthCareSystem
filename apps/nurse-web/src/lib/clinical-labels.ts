/**
 * Nhãn tiếng Việt cho dữ liệu lâm sàng hiển thị cho điều dưỡng.
 *
 * TẠM (BE-3 dựng lại vì file này chưa được commit trong fix/nurse-uiux-audit) — FE-2 thay bằng bản gốc nếu khác.
 */
const MOBILITY_LABELS: Record<string, string> = {
  NORMAL: 'Tự đi lại',
  PARTIAL: 'Hỗ trợ di chuyển',
  BEDRIDDEN: 'Nằm tại giường',
};

/** NORMAL / PARTIAL / BEDRIDDEN → nhãn; giá trị đã là nhãn (dữ liệu mock) thì giữ nguyên. */
export function mobilityLabel(mobility: string | null | undefined): string {
  if (!mobility) return 'Chưa rõ';
  return MOBILITY_LABELS[mobility] ?? mobility;
}
