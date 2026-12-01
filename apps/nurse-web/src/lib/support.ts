/**
 * Kênh hỗ trợ hiển thị cho điều dưỡng — lấy từ .env (VITE_SUPPORT_HOTLINE, VITE_SUPPORT_HOURS).
 * Để trống thì giao diện ẩn mục hotline (không có số mặc định).
 *
 * TẠM (BE-3 dựng lại vì file này chưa được commit trong fix/nurse-uiux-audit) — FE-2 thay bằng bản gốc nếu khác.
 */
export const SUPPORT_HOTLINE: string = String(import.meta.env.VITE_SUPPORT_HOTLINE ?? '').trim();
export const SUPPORT_HOURS: string = String(import.meta.env.VITE_SUPPORT_HOURS ?? '').trim();
