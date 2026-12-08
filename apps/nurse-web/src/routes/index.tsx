import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthContext';
import { LoginPage } from '../features/auth/LoginPage';
import { OtpPage } from '../features/auth/OtpPage';
import { LockedPage } from '../features/auth/LockedPage';
import { NotificationProvider } from '../features/notifications/NotificationContext';
import { NurseLayout } from '../components/layout/NurseLayout';
import { CardListSkeleton } from '../components/Skeleton';
import { ProtectedRoute } from './ProtectedRoute';

const OnboardingWizard = lazy(() =>
  import('../features/onboarding/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard })),
);
const PendingPage = lazy(() =>
  import('../features/onboarding/PendingPage').then((m) => ({ default: m.PendingPage })),
);
const CredentialsPage = lazy(() =>
  import('../features/credentials/CredentialsPage').then((m) => ({ default: m.CredentialsPage })),
);
const AvailabilityPage = lazy(() =>
  import('../features/availabilities/AvailabilityPage').then((m) => ({ default: m.AvailabilityPage })),
);
const JobBoardPage = lazy(() =>
  import('../features/job-board/JobBoardPage').then((m) => ({ default: m.JobBoardPage })),
);
const ShiftDetailPage = lazy(() =>
  import('../features/shifts/ShiftDetailPage').then((m) => ({ default: m.ShiftDetailPage })),
);
const ShiftExecutionPage = lazy(() =>
  import('../features/shifts/ShiftExecutionPage').then((m) => ({ default: m.ShiftExecutionPage })),
);
const MyShiftsPage = lazy(() =>
  import('../features/shifts/MyShiftsPage').then((m) => ({ default: m.MyShiftsPage })),
);
const NurseHomePage = lazy(() =>
  import('../features/home/NurseHomePage').then((m) => ({ default: m.NurseHomePage })),
);
const DepositPage = lazy(() =>
  import('../features/wallet/DepositPage').then((m) => ({ default: m.DepositPage })),
);
const WalletPage = lazy(() =>
  import('../features/wallet/WalletPage').then((m) => ({ default: m.WalletPage })),
);
const WithdrawPage = lazy(() =>
  import('../features/wallet/WithdrawPage').then((m) => ({ default: m.WithdrawPage })),
);
const CommissionPaymentPage = lazy(() =>
  import('../features/commission-payment/CommissionPaymentPage').then((m) => ({
    default: m.CommissionPaymentPage,
  })),
);
const TrustScorePage = lazy(() =>
  import('../features/trust-score/TrustScorePage').then((m) => ({ default: m.TrustScorePage })),
);
const DisputeListPage = lazy(() =>
  import('../features/disputes/DisputeListPage').then((m) => ({ default: m.DisputeListPage })),
);
const DisputeDetailPage = lazy(() =>
  import('../features/disputes/DisputeDetailPage').then((m) => ({ default: m.DisputeDetailPage })),
);
const NotificationsPage = lazy(() =>
  import('../features/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);
const MessagesPage = lazy(() =>
  import('../features/chat/MessagesPage').then((m) => ({ default: m.MessagesPage })),
);
const ProfilePage = lazy(() =>
  import('../features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);

const RouteFallback: React.FC = () => (
  <div className="page" style={{ paddingTop: 24 }}>
    <CardListSkeleton count={2} label="Đang tải trang" />
  </div>
);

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
          <Suspense fallback={<RouteFallback />}>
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
          </Suspense>
        </NotificationProvider>
      </BrowserRouter>
    </AuthProvider>
  );
};