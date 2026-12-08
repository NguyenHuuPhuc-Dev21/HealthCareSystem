import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthContext';
import { LoginPage } from '../features/auth/LoginPage';
import { OtpPage } from '../features/auth/OtpPage';
import { LockedPage } from '../features/auth/LockedPage';
import { OnboardingWizard } from '../features/onboarding/OnboardingWizard';
import { PendingPage } from '../features/onboarding/PendingPage';
import { CredentialsPage } from '../features/credentials/CredentialsPage';
import { AvailabilityPage } from '../features/availabilities/AvailabilityPage';
import { JobBoardPage } from '../features/job-board/JobBoardPage';
import { ShiftDetailPage } from '../features/shifts/ShiftDetailPage';
import { ShiftExecutionPage } from '../features/shifts/ShiftExecutionPage';
import { MyShiftsPage } from '../features/shifts/MyShiftsPage';
import { NurseHomePage } from '../features/home/NurseHomePage';
import { DepositPage } from '../features/wallet/DepositPage';
import { WalletPage } from '../features/wallet/WalletPage';
import { WithdrawPage } from '../features/wallet/WithdrawPage';
import { CommissionPaymentPage } from '../features/commission-payment/CommissionPaymentPage';
import { TrustScorePage } from '../features/trust-score/TrustScorePage';
import { DisputeListPage } from '../features/disputes/DisputeListPage';
import { DisputeDetailPage } from '../features/disputes/DisputeDetailPage';
import { NotificationsPage } from '../features/notifications/NotificationsPage';
import { MessagesPage } from '../features/chat/MessagesPage';
import { NotificationProvider } from '../features/notifications/NotificationContext';
import { ProfilePage } from '../features/profile/ProfilePage';
import { NurseLayout } from '../components/layout/NurseLayout';
import { ProtectedRoute } from './ProtectedRoute';

/** Thanh SETUP của NAV-0: chỉ logo + chip trạng thái, dùng cho SH3/SH4. */
const SetupShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div>
    <div className="setup-bar">
      <span>CareNest</span>
      <span className="badge badge-pending">Đang thiết lập hồ sơ</span>
    </div>
    <div className="page-shell">{children}</div>
  </div>
);

export const AppRoutes: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <NotificationProvider>
          <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/otp" element={<OtpPage />} />

          <Route
            path="/onboarding"
            element={
              <ProtectedRoute zone="onboarding">
                <SetupShell>
                  <OnboardingWizard />
                </SetupShell>
              </ProtectedRoute>
            }
          />
          {/* Nộp lại một giấy tờ bị từ chối: vẫn là wizard, nhưng mở từ khu vực chờ duyệt. */}
          <Route
            path="/onboarding-fix"
            element={
              <ProtectedRoute zone="pending">
                <SetupShell>
                  <OnboardingWizard />
                </SetupShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/pending"
            element={
              <ProtectedRoute zone="pending">
                <PendingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/locked"
            element={
              <ProtectedRoute zone="locked">
                <LockedPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <NurseHomePage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <MessagesPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/credentials"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <CredentialsPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/jobs"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <JobBoardPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/jobs/:id"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <ShiftDetailPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/shifts"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <MyShiftsPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/shifts/:id"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <ShiftDetailPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/shifts/:id/execute"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <ShiftExecutionPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/schedule"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <AvailabilityPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/wallet"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <WalletPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/wallet/deposit"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <DepositPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/wallet/commission"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <CommissionPaymentPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/wallet/withdraw"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <WithdrawPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/trust-score"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <TrustScorePage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/disputes"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <DisputeListPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/disputes/:id"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <DisputeDetailPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <NotificationsPage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute zone="active">
                <NurseLayout>
                  <ProfilePage />
                </NurseLayout>
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        </NotificationProvider>
      </BrowserRouter>
    </AuthProvider>
  );
};