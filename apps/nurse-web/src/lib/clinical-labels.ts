/** Nhãn tiếng Việt cho mức vận động của người bệnh (mobility_status_enum). */
const MOBILITY_LABELS: Record<string, string> = {
  NORMAL: 'Tự đi lại',
  PARTIAL: 'Cần hỗ trợ một phần',
  BEDRIDDEN: 'Nằm tại giường',
};

export function mobilityLabel(value?: string | null): string {
  if (!value) return 'Chưa cập nhật';
  return MOBILITY_LABELS[value] ?? value;
}
