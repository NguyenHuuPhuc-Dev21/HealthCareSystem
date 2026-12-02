export const PLATFORM_POLICY_VERSION = '2026.2';

export interface PlatformPolicySection {
  id: 'terms' | 'privacy' | 'safety_sla';
  title: string;
  summary: string;
  items: string[];
}

export const PLATFORM_POLICIES: PlatformPolicySection[] = [
  {
    id: 'terms',
    title: '1. Điều khoản sử dụng nền tảng CareNest',
    summary:
      'CareNest là nền tảng công nghệ kết nối dịch vụ điều dưỡng chăm sóc tại nhà theo nhu cầu, không phải cơ sở khám chữa bệnh.',
    items: [
      'Người dùng cam kết cung cấp thông tin trung thực khi đăng ký tài khoản, hồ sơ người bệnh hoặc chứng chỉ hành nghề (CCCD, bằng cấp, GPHN).',
      'Nghiêm cấm chia sẻ số điện thoại cá nhân, thông tin liên hệ ngoài luồng hoặc thực hiện thanh toán trực tiếp ngoài nền tảng đối với các ca được đặt qua CareNest.',
      'Mọi trao đổi trong ca trực được lưu trữ tại hệ thống chat ẩn danh để phục vụ đối soát và giải quyết khiếu nại khi cần thiết.',
    ],
  },
  {
    id: 'privacy',
    title: '2. Chính sách bảo mật & Dữ liệu cá nhân (Luật BVDLCN 91/2025/QH15 & NĐ 356/2025/NĐ-CP)',
    summary:
      'Dữ liệu sức khỏe, tình trạng bệnh lý và giấy tờ định danh là dữ liệu cá nhân nhạy cảm và được bảo vệ nghiêm ngặt theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.',
    items: [
      'Khách hàng và người thân chỉ cung cấp thông tin y tế khi có sự đồng ý hợp lệ của người bệnh hoặc người giám hộ hợp pháp.',
      'Điều dưỡng chỉ được cấp quyền xem hồ sơ người bệnh liên quan đến ca đã nhận; quyền truy cập tự động đóng sau 12 giờ kể từ khi hoàn tất check-out.',
      'Số điện thoại của hai bên được ẩn danh trên toàn bộ giao diện ứng dụng và web. Người dùng có quyền yêu cầu rút lại đồng ý hoặc xóa/ẩn danh dữ liệu theo quy định.',
    ],
  },
  {
    id: 'safety_sla',
    title: '3. An toàn lâm sàng, Ký quỹ & Quy tắc SLA / Hoàn hủy',
    summary:
      'Các quy tắc bắt buộc nhằm bảo vệ an toàn cho người bệnh, quyền lợi của điều dưỡng và tính minh bạch tài chính.',
    items: [
      'Dịch vụ xâm lấn (Nhóm 2) bắt buộc có y lệnh/đơn thuốc hợp lệ trong vòng 7 ngày và chỉ do Điều dưỡng Cấp 2 có GPHN còn hiệu lực thực hiện; dịch vụ Nhóm 3 bị nghiêm cấm hoàn toàn.',
      'Điều dưỡng check-in tại nhà bằng GPS trong bán kính ≤ 200 m kèm ảnh selfie trực tiếp (chặn định vị giả lập và ảnh từ thư viện). Khi có tình huống nguy kịch, kích hoạt nút SOS gọi 115 ngay lập tức.',
      'Phí nền tảng mặc định 15%. Khoản ký quỹ 300.000đ của điều dưỡng chỉ dùng để bảo chứng và trừ phạt vi phạm SLA (không dùng để khấu trừ hoa hồng ca tiền mặt).',
      'Quy định hoàn/hủy ca (khách hủy > 12h hoàn 100%; 2–12h phí 20%; < 2h phí 50%; điều dưỡng hủy ≤ 12h trừ 20% giá trị ca vào quỹ thưởng thay thế và trừ 20 điểm TrustScore) áp dụng thống nhất theo bảng SLA của hệ thống.',
    ],
  },
];

export function isPolicyAcceptedInStorage(
  storageKey: string,
  version: string = PLATFORM_POLICY_VERSION
): boolean {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { version?: string; acceptedAt?: string };
    return parsed?.version === version && Boolean(parsed?.acceptedAt);
  } catch {
    return false;
  }
}

export function savePolicyAcceptanceInStorage(
  storageKey: string,
  version: string = PLATFORM_POLICY_VERSION
): void {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ version, acceptedAt: new Date().toISOString() })
    );
  } catch {
    // ignore storage errors
  }
}
