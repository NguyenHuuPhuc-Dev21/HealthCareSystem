/**
 * Con số chính sách hiển thị trên nurse-web — khớp giá trị mặc định của system_configs (SRS §5.1 / §5.2, ADR-0004).
 * Chỉ để hiển thị lời giải thích; số tiền / điểm thật luôn do backend tính.
 *
 * TẠM (BE-3 dựng lại vì file này chưa được commit trong fix/nurse-uiux-audit) — FE-2 thay bằng bản gốc nếu khác.
 */
import { DEFAULT_TRAVEL_BUFFER_MINUTES } from '@healthcare-system/shared';

/** PLATFORM_COMMISSION_RATE = 0.15 */
export const COMMISSION_PERCENT = 15;
/** Phần điều dưỡng nhận (85%) */
export const NET_PERCENT = 100 - COMMISSION_PERCENT;
/** CASH_COMMISSION_DUE_HOURS = 24 — hạn nộp hoa hồng ca tiền mặt sau check-out */
export const COMMISSION_DUE_HOURS = 24;
/** TRAVEL_BUFFER_MINUTES = 60 — đệm di chuyển giữa hai ca */
export const TRAVEL_BUFFER_MINUTES = DEFAULT_TRAVEL_BUFFER_MINUTES;
/** NURSE_CANCEL_FREE_HOURS = 12 — hủy trước mốc này chỉ trừ điểm uy tín */
export const CANCEL_FREE_HOURS = 12;
/** TRUST_PENALTY_NURSE_CANCEL_EARLY / _LATE */
export const TRUST_CANCEL_EARLY = 5;
export const TRUST_CANCEL_LATE = 20;
/** MIN_NURSE_DEPOSIT = 300.000đ (hiển thị kèm "đ" ở nơi dùng) */
export const MIN_DEPOSIT_TEXT = '300.000';
