import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  QrCode,
  ShieldAlert,
  Wallet,
} from 'lucide-react-native';
import type { CommissionDebtDto } from '@healthcare-system/shared';
import { tokens } from '../../../styles/tokens';
import { COMMISSION_PERCENT } from '../../../lib/policy-text';

export interface CommissionDebtItemProps {
  debt: CommissionDebtDto;
  onPay: (debt: CommissionDebtDto) => void;
  isPaying?: boolean;
  availableBalance?: number | null;
}

interface CountdownState {
  text: string;
  isOverdue: boolean;
  isUrgent: boolean;
}

export function computeCountdown(dueAt: string, status: string, nowMs: number = Date.now()): CountdownState {
  const diffMs = new Date(dueAt).getTime() - nowMs;

  if (status === 'OVERDUE' || diffMs <= 0) {
    const overdueMs = Math.abs(diffMs);
    const overdueHours = Math.floor(overdueMs / (1000 * 3600));
    const overdueMins = Math.floor((overdueMs % (1000 * 3600)) / (1000 * 60));
    const overdueSecs = Math.floor((overdueMs % (1000 * 60)) / 1000);
    return {
      text:
        overdueHours > 0
          ? `${overdueHours}h ${overdueMins}m`
          : `${overdueMins}m ${overdueSecs}s`,
      isOverdue: true,
      isUrgent: true,
    };
  }

  const hours = Math.floor(diffMs / (1000 * 3600));
  const mins = Math.floor((diffMs % (1000 * 3600)) / (1000 * 60));
  const secs = Math.floor((diffMs % (1000 * 60)) / 1000);
  const isUrgent = diffMs < 2 * 3600 * 1000; // < 2 giờ

  const timeFormatted = `${hours.toString().padStart(2, '0')}:${mins
    .toString()
    .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

  return {
    text: timeFormatted,
    isOverdue: false,
    isUrgent,
  };
}

export const CommissionDebtItem: React.FC<CommissionDebtItemProps> = ({
  debt,
  onPay,
  isPaying = false,
  availableBalance = null,
}) => {
  const [countdown, setCountdown] = useState<CountdownState>(() =>
    computeCountdown(debt.dueAt, debt.status)
  );

  useEffect(() => {
    if (debt.status === 'PAID') return;

    const timer = setInterval(() => {
      setCountdown(computeCountdown(debt.dueAt, debt.status));
    }, 1000);

    return () => clearInterval(timer);
  }, [debt.dueAt, debt.status]);

  const isOverdue = debt.status === 'OVERDUE' || countdown.isOverdue;
  const isPaid = debt.status === 'PAID';
  const hasWalletBalance = availableBalance !== null && availableBalance !== undefined;
  const canPayFromWallet = hasWalletBalance && availableBalance >= debt.commissionAmount;

  const formatVND = (amount: number) => `${amount.toLocaleString('vi-VN')} đ`;

  const formatPaidDate = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return `${d.toLocaleDateString('vi-VN')} ${d.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
    } catch {
      return isoString;
    }
  };

  return (
    <View
      style={[
        styles.card,
        isOverdue && styles.cardOverdue,
        isPaid && styles.cardPaid,
      ]}
    >
      {/* Top Header: Mã ca & Badge trạng thái */}
      <View style={styles.headerRow}>
        <View style={styles.codeWrap}>
          <Text style={styles.bookingCodeText}>{debt.bookingCode}</Text>
          <Text style={styles.cashChipText}>Thu tiền mặt trực tiếp</Text>
        </View>

        {isPaid ? (
          <View style={styles.badgePaid}>
            <CheckCircle2 size={14} color={tokens.colors.brandJadeDark} />
            <Text style={styles.badgePaidText}>Đã nộp hoa hồng</Text>
          </View>
        ) : isOverdue ? (
          <View style={styles.badgeOverdue}>
            <ShieldAlert size={14} color={tokens.colors.alertCrimson} />
            <Text style={styles.badgeOverdueText}>Quá hạn {countdown.text}</Text>
          </View>
        ) : (
          <View
            style={[
              styles.badgePending,
              countdown.isUrgent && styles.badgeUrgent,
            ]}
          >
            <Clock
              size={14}
              color={countdown.isUrgent ? tokens.colors.accentOchre : tokens.colors.inkSecondary}
            />
            <Text
              style={[
                styles.badgePendingText,
                countdown.isUrgent && styles.badgeUrgentText,
              ]}
            >
              Còn {countdown.text}
            </Text>
          </View>
        )}
      </View>

      {/* Tên dịch vụ */}
      <Text style={styles.serviceNameText}>{debt.serviceName}</Text>

      {/* Chi tiết tài chính */}
      <View style={styles.detailsBox}>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Giá trị ca (tiền mặt đã nhận)</Text>
          <Text style={styles.detailValueBold}>{formatVND(debt.bookingAmount)}</Text>
        </View>

        <View style={[styles.detailRow, styles.commissionRow]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.commissionLabel}>Hoa hồng {COMMISSION_PERCENT}% cần nộp</Text>
          </View>
          <Text
            style={[
              styles.commissionValue,
              isOverdue && { color: tokens.colors.alertCrimson },
            ]}
          >
            {formatVND(debt.commissionAmount)}
          </Text>
        </View>
      </View>

      {/* Ghi chú chính sách */}
      <View style={styles.policyNotice}>
        <AlertCircle size={14} color={tokens.colors.inkMuted} style={{ marginTop: 2 }} />
        <Text style={styles.policyText}>
          {canPayFromWallet
            ? `Ví khả dụng đủ số dư (${formatVND(availableBalance!)}) — bạn có thể trừ thẳng từ ví hoặc chuyển khoản VietQR. Tiền ký quỹ và tiền tip không bị trừ.`
            : hasWalletBalance
            ? `Ví khả dụng (${formatVND(availableBalance!)}) chưa đủ — vui lòng nộp qua VietQR. Hệ thống không trừ tiền ký quỹ và không tính hoa hồng tiền tip.`
            : 'Hoa hồng không bao giờ trừ từ tiền ký quỹ — bạn có thể chọn trừ từ ví khả dụng (khi đủ số dư) hoặc chuyển khoản VietQR. Tiền tip không tính hoa hồng.'}
        </Text>
      </View>

      {/* CTA Button hoặc Thông tin đã nộp */}
      {isPaid ? (
        <View style={styles.paidInfoBox}>
          <CheckCircle2 size={16} color={tokens.colors.brandJade} />
          <Text style={styles.paidInfoText}>
            Đã quyết toán lúc {formatPaidDate(debt.paidAt)}
          </Text>
        </View>
      ) : (
        <TouchableOpacity
          style={[
            styles.payButton,
            isOverdue && styles.payButtonOverdue,
            isPaying && { opacity: 0.6 },
          ]}
          disabled={isPaying}
          onPress={() => onPay(debt)}
          activeOpacity={0.8}
        >
          {canPayFromWallet ? (
            <Wallet size={20} color={tokens.colors.paper} />
          ) : (
            <QrCode size={20} color={tokens.colors.paper} />
          )}
          <Text style={styles.payButtonText}>
            {isPaying
              ? 'Đang xử lý...'
              : canPayFromWallet
              ? `Chọn cách nộp (${formatVND(debt.commissionAmount)})`
              : `Nộp qua VietQR (${formatVND(debt.commissionAmount)})`}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.colors.paper,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    marginBottom: 14,
    gap: 12,
  },
  cardOverdue: {
    borderColor: tokens.colors.alertCrimson,
    borderWidth: 1.5,
    backgroundColor: '#FFFBFB',
  },
  cardPaid: {
    borderColor: tokens.colors.borderHairline,
    opacity: 0.95,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  codeWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  bookingCodeText: {
    fontFamily: 'monospace',
    fontSize: tokens.type.body,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
    backgroundColor: tokens.colors.canvas,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  cashChipText: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    fontWeight: '500',
  },
  badgePaid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: tokens.colors.brandJadeSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgePaidText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  badgeOverdue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimsonBorder,
  },
  badgeOverdueText: {
    fontSize: tokens.type.caption,
    fontWeight: '800',
    color: tokens.colors.alertCrimson,
  },
  badgePending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: tokens.colors.canvas,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  badgePendingText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.inkSecondary,
  },
  badgeUrgent: {
    backgroundColor: tokens.colors.accentOchreSoft,
    borderColor: tokens.colors.accentOchreBorder,
  },
  badgeUrgentText: {
    color: tokens.colors.accentOchre,
  },
  serviceNameText: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
    lineHeight: 23,
  },
  detailsBox: {
    backgroundColor: tokens.colors.canvas,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
  },
  detailValueBold: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  commissionRow: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.borderHairline,
  },
  commissionLabel: {
    fontSize: tokens.type.body,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
  },
  commissionValue: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '900',
    color: tokens.colors.brandJadeDark,
  },
  policyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 2,
  },
  policyText: {
    flex: 1,
    fontSize: tokens.type.caption,
    color: tokens.colors.inkMuted,
    lineHeight: 18,
  },
  payButton: {
    height: 52,
    borderRadius: 12,
    backgroundColor: tokens.colors.brandJade,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  payButtonOverdue: {
    backgroundColor: tokens.colors.alertCrimson,
  },
  payButtonText: {
    color: tokens.colors.paper,
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
  },
  paidInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    backgroundColor: tokens.colors.brandJadeSoft,
    borderRadius: 10,
  },
  paidInfoText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
});
