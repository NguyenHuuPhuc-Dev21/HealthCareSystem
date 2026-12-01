/**
 * Kênh hỗ trợ lấy từ biến môi trường — KHÔNG viết cứng số điện thoại (số bịa khiến điều dưỡng gọi nhầm).
 * Chưa cấu hình thì các màn hình ẩn mục hotline.
 *   VITE_SUPPORT_HOTLINE=1900xxxx            VITE_SUPPORT_HOURS=08:00 – 20:00 hằng ngày
 */
export const SUPPORT_HOTLINE: string = (import.meta.env.VITE_SUPPORT_HOTLINE ?? '').trim();
export const SUPPORT_HOURS: string = (import.meta.env.VITE_SUPPORT_HOURS ?? '').trim();
export const SUPPORT_TEL_HREF = SUPPORT_HOTLINE ? `tel:${SUPPORT_HOTLINE.replace(/[^\d+]/g, '')}` : '';
