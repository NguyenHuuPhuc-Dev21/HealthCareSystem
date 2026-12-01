import type { ApiError } from './api-client';

/** Mã lỗi backend thường gặp khi đặt ca / báo giá → câu tiếng Việt (backend trả message tiếng Anh). */
const MESSAGES: Record<string, string> = {
  SERVICE_NOT_FOUND: 'Dịch vụ này không còn trong danh mục. Vui lòng tải lại trang và chọn dịch vụ khác.',
  SERVICE_NOT_AVAILABLE: 'Dịch vụ này đang tạm ngừng nhận đặt ca.',
  SERVICE_PROHIBITED: 'Dịch vụ này bị cấm thực hiện tại nhà.',
  INVALID_DURATION: 'Độ dài ca không hợp lệ: ca 4/8/12/24 giờ (gói ca cố định phải đúng độ dài của gói), dịch vụ theo lượt tối đa 4 giờ.',
  START_IN_PAST: 'Giờ bắt đầu phải ở tương lai.',
  END_BEFORE_START: 'Giờ kết thúc phải sau giờ bắt đầu.',
  SERVICE_NOT_BOOKABLE: 'Dịch vụ này hiện không đặt được.',
  INVALID_SLOT: 'Khung giờ không hợp lệ: giờ bắt đầu phải ở tương lai và ca dài tối đa 48 giờ.',
};

/** Câu thông báo lỗi chung cho các API không có bảng mã lỗi riêng. */
export function getErrorMessage(error?: ApiError, fallback = 'Đã có lỗi xảy ra. Vui lòng thử lại.'): string {
  if (!error) return fallback;
  if (error.code === 'NETWORK_ERROR') return 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  if (error.code === 'HTTP_403') return 'Bạn không có quyền thực hiện thao tác này.';
  if (MESSAGES[error.code]) return MESSAGES[error.code]!;
  return error.message || fallback;
}
