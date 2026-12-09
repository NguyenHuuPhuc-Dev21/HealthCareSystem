import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Coins,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react-native';
import type { CommissionDebtDto } from '@healthcare-system/shared';
import { tokens } from '../../styles/tokens';
import type { ActiveStackParamList } from '../../navigation/types';
import {
  clearCommissionDebtsMock,
  confirmCommissionPayment,
  getCommissionDebts,
  getCommissionPaymentLink,
  getCommissionPaymentStatus,
  payCommissionFromWallet,
  resetCommissionDebtsMock,
} from './commission-payment.api';
import { CommissionDebtItem } from './components/CommissionDebtItem';
import { VietQrSheet, type GenericVietQrLink } from '../wallet/components/VietQrSheet';
import { getWalletSummary } from '../wallet/wallet.api';
import { cancelCommissionReminder, syncAllCommissionReminders } from '../../lib/local-reminders';
import { env } from '../../lib/env';
import { COMMISSION_DUE_HOURS, COMMISSION_PERCENT } from '../../lib/policy-text';

type Props = NativeStackScreenProps<ActiveStackParamList, 'CommissionPayment'>;

export const CommissionPaymentScreen: React.FC<Props> = ({ navigation, route }) => {
  const targetBookingId = route.params?.bookingId;

  const [debts, setDebts] = useState<CommissionDebtDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<{
    bookingCode: string;
    amount: number;
    method?: 'WALLET' | 'VIETQR';
  } | null>(null);

  // Wallet balance & method picker modal state
  const [availableBalance, setAvailableBalance] = useState<number | null>(null);
  const [methodPickerDebt, setMethodPickerDebt] = useState<CommissionDebtDto | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<'WALLET' | 'VIETQR'>('WALLET');
  const [walletPaying, setWalletPaying] = useState<boolean>(false);
  const [walletPayError, setWalletPayError] = useState<string | null>(null);

  // VietQR Modal state
  const [activePayingDebt, setActivePayingDebt] = useState<CommissionDebtDto | null>(null);
  const [activePaymentLink, setActivePaymentLink] = useState<GenericVietQrLink | null>(null);
  const [qrSheetVisible, setQrSheetVisible] = useState<boolean>(false);
  const [loadingLink, setLoadingLink] = useState<boolean>(false);

  const initialTargetHandledRef = useRef<boolean>(false);

  const loadDebts = useCallback(async () => {
    try {
      setErrorMessage(null);
      const [debtsRes, walletRes] = await Promise.all([
        getCommissionDebts(),
        getWalletSummary(),
      ]);
      if (debtsRes.success && debtsRes.data) {
        setDebts(debtsRes.data);
        // Sync local reminders (2h before dueAt)
        void syncAllCommissionReminders(debtsRes.data);
      } else {
        setErrorMessage(debtsRes.error?.message || 'Không thể tải danh sách nợ hoa hồng.');
      }
      if (walletRes.success && walletRes.data) {
        setAvailableBalance(walletRes.data.availableBalance);
      }
    } catch {
      setErrorMessage('Lỗi kết nối khi tải danh sách nợ hoa hồng.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDebts();
  }, [loadDebts]);

  const openVietQrForDebt = useCallback(async (debt: CommissionDebtDto) => {
    setLoadingLink(true);
    setActivePayingDebt(debt);
    try {
      const res = await getCommissionPaymentLink(debt.bookingId);
      if (res.success && res.data) {
        const linkData = res.data;
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        setActivePaymentLink({
          id: debt.bookingId,
          amount: linkData.amount || debt.commissionAmount,
          qrImageUrl: linkData.qrCode,
          bankName: linkData.bankName ?? '',
          accountNumber: linkData.accountNumber ?? '',
          transferContent: linkData.transferContent,
          expiresAt,
        });
        setQrSheetVisible(true);
      } else {
        Alert.alert('Không thể tạo mã VietQR', res.error?.message || 'Vui lòng thử lại sau.');
        setActivePayingDebt(null);
      }
    } catch {
      Alert.alert('Lỗi kết nối', 'Không thể lấy thông tin thanh toán VietQR.');
      setActivePayingDebt(null);
    } finally {
      setLoadingLink(false);
    }
  }, []);

  // Check wallet balance first: offer 2 options when sufficient, else open VietQR directly
  const handleOpenPay = useCallback(
    (debt: CommissionDebtDto) => {
      setWalletPayError(null);
      if (availableBalance !== null && availableBalance >= debt.commissionAmount) {
        setMethodPickerDebt(debt);
        setSelectedMethod('WALLET');
        return;
      }
      void openVietQrForDebt(debt);
    },
    [availableBalance, openVietQrForDebt]
  );

  const handleConfirmMethod = async () => {
    if (!methodPickerDebt) return;
    const debt = methodPickerDebt;

    if (selectedMethod === 'VIETQR') {
      setMethodPickerDebt(null);
      setWalletPayError(null);
      void openVietQrForDebt(debt);
      return;
    }

    setWalletPaying(true);
    setWalletPayError(null);
    try {
      const res = await payCommissionFromWallet(debt.bookingId);
      if (res.success && res.data?.success) {
        await cancelCommissionReminder(debt.bookingId);
        setMethodPickerDebt(null);
        if (typeof res.data.remainingAvailableBalance === 'number') {
          setAvailableBalance(res.data.remainingAvailableBalance);
        }
        setSuccessBanner({
          bookingCode: debt.bookingCode,
          amount: debt.commissionAmount,
          method: 'WALLET',
        });
        await loadDebts();
      } else {
        setWalletPayError(
          res.error?.message ||
            'Không thể trừ từ ví khả dụng lúc này. Bạn có thể chuyển sang nộp qua VietQR.'
        );
      }
    } catch {
      setWalletPayError('Lỗi kết nối khi trừ từ ví khả dụng. Vui lòng thử nộp qua VietQR.');
    } finally {
      setWalletPaying(false);
    }
  };

  // When navigated with bookingId, automatically open payment flow once loaded
  useEffect(() => {
    if (!loading && targetBookingId && debts.length > 0 && !initialTargetHandledRef.current) {
      initialTargetHandledRef.current = true;
      const match = debts.find(
        (d) => d.bookingId === targetBookingId || d.bookingCode === targetBookingId
      );
      if (match && match.status !== 'PAID') {
        handleOpenPay(match);
      }
    }
  }, [loading, targetBookingId, debts, handleOpenPay]);

  // Handle successful VietQR payment
  const handlePaymentSuccess = async () => {
    if (!activePayingDebt) return;
    const paidDebt = activePayingDebt;

    // In mock mode, confirm immediately
    if (env.useMockWallet) {
      await confirmCommissionPayment(paidDebt.bookingId);
    }

    // Cancel local reminder for this booking
    await cancelCommissionReminder(paidDebt.bookingId);

    setQrSheetVisible(false);
    setActivePaymentLink(null);
    setActivePayingDebt(null);

    setSuccessBanner({
      bookingCode: paidDebt.bookingCode,
      amount: paidDebt.commissionAmount,
      method: 'VIETQR',
    });

    await loadDebts();
  };

  // Poll status handler passed to VietQrSheet
  const handleCheckStatus = async (): Promise<boolean> => {
    if (!activePayingDebt) return false;
    // In mock testing, we can simulate confirmation
    if (env.useMockWallet) {
      await confirmCommissionPayment(activePayingDebt.bookingId);
      return true;
    }
    const statusRes = await getCommissionPaymentStatus(activePayingDebt.bookingId);
    return statusRes.success && statusRes.data.status === 'PAID';
  };

  const handleRefresh = () => {
    setRefreshing(true);
    void loadDebts();
  };

  // Quick mock demo helpers
  const handleResetMock = async () => {
    setLoading(true);
    await resetCommissionDebtsMock();
    setSuccessBanner(null);
    await loadDebts();
  };

  const handleClearMock = async () => {
    setLoading(true);
    await clearCommissionDebtsMock();
    setSuccessBanner(null);
    await loadDebts();
  };

  const overdueCount = debts.filter((d) => d.status === 'OVERDUE').length;
  const unpaidCount = debts.filter((d) => d.status === 'UNPAID').length;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <ArrowLeft size={24} color={tokens.colors.inkPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Nộp hoa hồng ca tiền mặt</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[tokens.colors.brandJade]}
          />
        }
      >
        {/* Subtitle explanation */}
        <Text style={styles.headerSubtitle}>
          Ca tiền mặt: khách trả bạn 100% — bạn tự nộp {COMMISSION_PERCENT}% hoa hồng cho nền tảng trong {COMMISSION_DUE_HOURS} giờ sau
          check-out. Nếu ví khả dụng còn đủ tiền, bạn có thể chọn trừ thẳng từ ví hoặc chuyển khoản VietQR.
        </Text>

        {/* Available Wallet Balance Summary Bar */}
        <View style={styles.walletSummaryBar}>
          <View style={styles.walletSummaryLeft}>
            <View style={styles.walletIconTile}>
              <Wallet size={20} color={tokens.colors.brandJade} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.walletSummaryLabel}>Số dư ví khả dụng hiện có</Text>
              <Text style={styles.walletSummaryValue}>
                {availableBalance !== null
                  ? `${availableBalance.toLocaleString('vi-VN')} đ`
                  : 'Đang kiểm tra...'}
              </Text>
            </View>
          </View>
          {availableBalance !== null && availableBalance > 0 ? (
            <View style={styles.walletChip}>
              <Text style={styles.walletChipText}>Có thể trừ từ ví</Text>
            </View>
          ) : null}
        </View>

        {/* Banner Overdue (Red Danger) */}
        {overdueCount > 0 && (
          <View style={styles.dangerBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={20} color="#FFFFFF" />
              <Text style={styles.dangerBannerTitle}>
                Quá hạn nộp hoa hồng — tài khoản tạm khóa nhận ca
              </Text>
            </View>
            <Text style={styles.dangerBannerMessage}>
              Tài khoản bị tạm khóa nhận ca mới cho tới khi nộp đủ. Nộp ngay bên dưới để mở khóa tự
              động. ({overdueCount} ca quá hạn {COMMISSION_DUE_HOURS}h)
            </Text>
          </View>
        )}

        {/* Banner Success (Green Jade) */}
        {successBanner && (
          <View style={styles.successBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={20} color={tokens.colors.brandJadeDark} />
              <Text style={styles.successBannerTitle}>
                Đã xác nhận nộp {successBanner.amount.toLocaleString('vi-VN')} đ
              </Text>
            </View>
            <Text style={styles.successBannerMessage}>
              {successBanner.method === 'WALLET'
                ? `Đã trừ từ ví khả dụng cho đơn ${successBanner.bookingCode}. Khóa nhận ca (nếu có) đã được gỡ tự động.`
                : `Đơn ${successBanner.bookingCode} đã quyết toán thành công. Khóa nhận ca đã được gỡ tự động ngay khi hệ thống ghi nhận giao dịch.`}
            </Text>
          </View>
        )}

        {/* Error message */}
        {errorMessage && (
          <View style={styles.errorBox}>
            <AlertCircle size={18} color={tokens.colors.alertCrimson} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {/* Loading state */}
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={tokens.colors.brandJade} />
            <Text style={styles.loadingText}>Đang tải danh sách nộp hoa hồng...</Text>
          </View>
        ) : debts.length === 0 ? (
          /* Empty state */
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <Coins size={36} color={tokens.colors.brandJade} />
            </View>
            <Text style={styles.emptyTitle}>
              Không có ca tiền mặt nào đang chờ nộp hoa hồng
            </Text>
            <Text style={styles.emptySub}>
              Tất cả các ca trực nhận tiền mặt của bạn đều đã được quyết toán hoa hồng đầy đủ.
            </Text>
          </View>
        ) : (
          /* List of commission debts */
          <View style={styles.debtsList}>
            {debts.map((debt) => (
              <CommissionDebtItem
                key={debt.bookingId}
                debt={debt}
                onPay={handleOpenPay}
                availableBalance={availableBalance}
                isPaying={loadingLink && activePayingDebt?.bookingId === debt.bookingId}
              />
            ))}
          </View>
        )}

        {/* Mock testing quick actions (in dev / demo mode) */}
        {env.useMockWallet && (
          <View style={styles.demoActionsBox}>
            <Text style={styles.demoActionsTitle}>Công cụ kiểm thử (Mock mode):</Text>
            <View style={styles.demoButtonsRow}>
              <TouchableOpacity style={styles.demoButton} onPress={handleResetMock}>
                <RefreshCw size={14} color={tokens.colors.inkSecondary} />
                <Text style={styles.demoButtonText}>Khôi phục 3 ca mẫu</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.demoButton} onPress={handleClearMock}>
                <Text style={styles.demoButtonText}>Xóa hết (Test Empty)</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Payment Method Picker Modal (Wallet vs VietQR) */}
      <Modal
        visible={Boolean(methodPickerDebt)}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!walletPaying) {
            setMethodPickerDebt(null);
            setWalletPayError(null);
          }
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Chọn cách nộp hoa hồng</Text>
                {methodPickerDebt && (
                  <Text style={styles.modalSub}>
                    Ca {methodPickerDebt.bookingCode} · Cần nộp{' '}
                    {methodPickerDebt.commissionAmount.toLocaleString('vi-VN')} đ
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                disabled={walletPaying}
                onPress={() => {
                  setMethodPickerDebt(null);
                  setWalletPayError(null);
                }}
              >
                <X size={20} color={tokens.colors.inkPrimary} />
              </TouchableOpacity>
            </View>

            {methodPickerDebt && (
              <>
                <TouchableOpacity
                  style={[
                    styles.methodOption,
                    selectedMethod === 'WALLET' && styles.methodOptionActive,
                  ]}
                  disabled={walletPaying}
                  onPress={() => {
                    setSelectedMethod('WALLET');
                    setWalletPayError(null);
                  }}
                >
                  <Wallet
                    size={22}
                    color={
                      selectedMethod === 'WALLET'
                        ? tokens.colors.brandJade
                        : tokens.colors.inkSecondary
                    }
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.methodTitleRow}>
                      <Text style={styles.methodTitle}>Trừ thẳng vào ví khả dụng</Text>
                      <View style={styles.recommendPill}>
                        <Text style={styles.recommendPillText}>Nhanh nhất</Text>
                      </View>
                    </View>
                    <Text style={styles.methodDesc}>
                      Số dư: {(availableBalance ?? 0).toLocaleString('vi-VN')} đ → Còn lại{' '}
                      {Math.max(
                        0,
                        (availableBalance ?? 0) - methodPickerDebt.commissionAmount
                      ).toLocaleString('vi-VN')}{' '}
                      đ. Không đụng tiền ký quỹ.
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.methodOption,
                    selectedMethod === 'VIETQR' && styles.methodOptionActive,
                  ]}
                  disabled={walletPaying}
                  onPress={() => {
                    setSelectedMethod('VIETQR');
                    setWalletPayError(null);
                  }}
                >
                  <QrCode
                    size={22}
                    color={
                      selectedMethod === 'VIETQR'
                        ? tokens.colors.brandJade
                        : tokens.colors.inkSecondary
                    }
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.methodTitle}>Chuyển khoản qua mã VietQR</Text>
                    <Text style={styles.methodDesc}>
                      Giữ nguyên số dư ví khả dụng và tự chuyển khoản kèm mã{' '}
                      {methodPickerDebt.bookingCode}.
                    </Text>
                  </View>
                </TouchableOpacity>

                {walletPayError && (
                  <View style={styles.modalErrorBox}>
                    <AlertCircle size={18} color={tokens.colors.alertCrimson} />
                    <Text style={styles.modalErrorText}>{walletPayError}</Text>
                  </View>
                )}

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    disabled={walletPaying}
                    onPress={() => {
                      setMethodPickerDebt(null);
                      setWalletPayError(null);
                    }}
                  >
                    <Text style={styles.modalCancelText}>Hủy</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalConfirmBtn, walletPaying && { opacity: 0.65 }]}
                    disabled={walletPaying}
                    onPress={() => void handleConfirmMethod()}
                  >
                    <Text style={styles.modalConfirmText}>
                      {walletPaying
                        ? 'Đang trừ từ ví...'
                        : selectedMethod === 'WALLET'
                        ? `Trừ ${methodPickerDebt.commissionAmount.toLocaleString('vi-VN')} đ`
                        : 'Mở mã VietQR'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* VietQR Bottom Sheet Modal */}
      <VietQrSheet
        visible={qrSheetVisible}
        paymentLink={activePaymentLink}
        title={
          activePayingDebt
            ? `Nộp hoa hồng ca ${activePayingDebt.bookingCode}`
            : 'Nộp hoa hồng qua VietQR'
        }
        onSuccess={handlePaymentSuccess}
        onClose={() => {
          setQrSheetVisible(false);
          setActivePaymentLink(null);
          setActivePayingDebt(null);
        }}
        onCheckStatus={handleCheckStatus}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.colors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: tokens.colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: tokens.type.title,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    gap: 14,
  },
  headerSubtitle: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    lineHeight: 21,
  },
  dangerBanner: {
    backgroundColor: tokens.colors.alertCrimson,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  dangerBannerTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: tokens.type.body,
    fontWeight: '800',
    lineHeight: 20,
  },
  dangerBannerMessage: {
    color: tokens.colors.alertCrimsonSoft,
    fontSize: tokens.type.caption,
    lineHeight: 19,
  },
  successBanner: {
    backgroundColor: tokens.colors.brandJadeSoft,
    borderWidth: 1,
    borderColor: '#BFE8DC',
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  successBannerTitle: {
    flex: 1,
    color: tokens.colors.brandJadeDark,
    fontSize: tokens.type.body,
    fontWeight: '800',
  },
  successBannerMessage: {
    color: tokens.colors.brandJadeDark,
    fontSize: tokens.type.caption,
    lineHeight: 19,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    padding: 12,
    borderRadius: 10,
  },
  errorText: {
    flex: 1,
    color: tokens.colors.alertCrimson,
    fontSize: tokens.type.body,
    fontWeight: '600',
  },
  loadingBox: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
  },
  emptyCard: {
    backgroundColor: tokens.colors.paper,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    marginTop: 12,
  },
  emptyIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: tokens.colors.brandJadeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
  },
  debtsList: {
    marginTop: 4,
  },
  demoActionsBox: {
    marginTop: 20,
    padding: 14,
    backgroundColor: tokens.colors.paper,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    gap: 10,
  },
  demoActionsTitle: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.inkSecondary,
  },
  demoButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  demoButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 8,
    backgroundColor: tokens.colors.canvas,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  demoButtonText: {
    fontSize: tokens.type.caption,
    fontWeight: '600',
    color: tokens.colors.inkSecondary,
  },
  walletSummaryBar: {
    backgroundColor: tokens.colors.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  walletSummaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  walletIconTile: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: tokens.colors.brandJadeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletSummaryLabel: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    fontWeight: '600',
  },
  walletSummaryValue: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
    color: tokens.colors.brandJadeDark,
  },
  walletChip: {
    backgroundColor: tokens.colors.brandJadeSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: tokens.radii.pill,
  },
  walletChipText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(16, 42, 36, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: tokens.colors.paper,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 12,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  modalTitle: {
    fontSize: tokens.type.title,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
  },
  modalSub: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: tokens.colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.paper,
  },
  methodOptionActive: {
    borderColor: tokens.colors.brandJade,
    borderWidth: 1.5,
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  methodTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  methodTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
  },
  recommendPill: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.brandJade,
    borderRadius: tokens.radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  recommendPillText: {
    fontSize: tokens.type.micro,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  methodDesc: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    lineHeight: 19,
  },
  modalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    padding: 12,
    borderRadius: 10,
  },
  modalErrorText: {
    flex: 1,
    fontSize: tokens.type.caption,
    color: tokens.colors.alertCrimsonDark,
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkSecondary,
  },
  modalConfirmBtn: {
    flex: 2,
    height: 48,
    borderRadius: 12,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
    color: tokens.colors.paper,
  },
});
