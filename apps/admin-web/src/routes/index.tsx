import { Navigate, Route, Routes } from 'react-router-dom';
import {
  AdminLoginPage,
  AdminTwoFactorPage,
  AdminVerifyOtpPage,
  GuestOnly,
  RequireAuth,
} from '../features/auth';
import { NurseReviewPage } from '../features/nurse-verification/NurseReviewPage';
import { VerificationQueuePage } from '../features/nurse-verification/VerificationQueuePage';
import { CustomerEkycQueuePage } from '../features/customer-ekyc/CustomerEkycQueuePage';
import { CustomerEkycReviewPage } from '../features/customer-ekyc/CustomerEkycReviewPage';
import { PrivacyRequestsPage } from '../features/privacy-requests/PrivacyRequestsPage';
import { UsersPage } from '../features/users/UsersPage';
import { ConfigsPage } from '../features/configs/ConfigsPage';
import { CatalogPage } from '../features/catalog/CatalogPage';
import { FinancePage } from '../features/finance/FinancePage';
import { DisputeDetailPage } from '../features/disputes/DisputeDetailPage';
import { DisputesPage } from '../features/disputes/DisputesPage';

export const AppRoutes = () => {
  return (
    <Routes>
      {/* Đăng nhập: SĐT → OTP → 2FA (bắt buộc với Admin) */}
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<AdminLoginPage />} />
        <Route path="/login/otp" element={<AdminVerifyOtpPage />} />
        <Route path="/login/2fa" element={<AdminTwoFactorPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        {/* A1 Tổng quan chưa làm → tạm vào A2 */}
        <Route path="/" element={<Navigate to="/nurse-verification" replace />} />
        <Route path="/nurse-verification" element={<VerificationQueuePage />} />
        <Route path="/nurse-verification/:nurseId" element={<NurseReviewPage />} />
        {/* eKYC khách hàng (FR-AUTH-03) — cùng mục "Duyệt hồ sơ" trên sidebar */}
        <Route path="/customer-ekyc" element={<CustomerEkycQueuePage />} />
        <Route path="/customer-ekyc/:customerId" element={<CustomerEkycReviewPage />} />
        {/* Yêu cầu xoá / ẩn danh dữ liệu người bệnh (NĐ 13) — cũng thuộc "Duyệt hồ sơ" */}
        <Route path="/privacy-requests" element={<PrivacyRequestsPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/configs" element={<ConfigsPage />} />
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/finance" element={<FinancePage />} />
        <Route path="/disputes" element={<DisputesPage />} />
        <Route path="/disputes/:id" element={<DisputeDetailPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
