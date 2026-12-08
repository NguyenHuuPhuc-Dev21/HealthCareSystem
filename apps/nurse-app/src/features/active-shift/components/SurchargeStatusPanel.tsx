import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BadgeDollarSign, RefreshCw } from 'lucide-react-native';
import type { ConditionSurchargeView } from '@healthcare-system/shared';
import { tokens } from '../../../styles/tokens';
import {
  refuseAfterMismatch,
  type MobileShiftExecutionState,
} from '../active-shift.api';

const STATUS_TEXT: Record<string, string> = {
  AWAITING_FAMILY: 'Đang chờ gia đình trả lời',
  AWAITING_PAYMENT: 'Gia đình đã đồng ý — đang chờ chuyển khoản',
  IN_EFFECT: 'Phụ phí đã có hiệu lực — tiếp tục ca',
  DECLINED: 'Gia đình KHÔNG đồng ý phụ phí',
  EXPIRED: 'Hết hạn — gia đình không trả lời / không chuyển khoản kịp',
};

const DEFAULT_REFUSE_REASON = 'Gia đình không đồng ý phụ phí theo tình trạng thực tế';

export interface SurchargeStatusPanelProps {
  bookingId: string;
  surcharge: ConditionSurchargeView;
  onRefresh: () => void;
  onStopped: (state: MobileShiftExecutionState | undefined) => void;
}

/**
 * Trạng thái phụ phí sau khi điều dưỡng báo tình trạng thực tế nặng hơn khai báo (FR-SHIFT-02 · BR-07).
 * Gia đình từ chối hoặc quá hạn → điều dưỡng được dừng ca KHÔNG bị phạt (POST /condition-mismatch/refuse),
 * nhận hỗ trợ đi lại ICU_TRAVEL_SUPPORT; tiền của gia đình được hoàn 100%.
 */
export const SurchargeStatusPanel: React.FC<SurchargeStatusPanelProps> = ({
  bookingId,
  surcharge,
  onRefresh,
  onStopped,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canStop = surcharge.status === 'DECLINED' || surcharge.status === 'EXPIRED';
  const waiting = surcharge.status === 'AWAITING_FAMILY' || surcharge.status === 'AWAITING_PAYMENT';

  const executeStop = async () => {
    setBusy(true);
    setError(null);
    const res = await refuseAfterMismatch(bookingId, DEFAULT_REFUSE_REASON);
    setBusy(false);
    if (!res.success) {
      setError(res.message);
      return;
    }
    onStopped(res.data);
  };

  const handleStopPress = () => {
    if (busy) return;
    Alert.alert(
      'Xác nhận dừng ca',
      'Dừng ca này? Bạn không bị phạt, gia đình được hoàn tiền và bạn nhận hỗ trợ đi lại.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Dừng ca (không bị phạt)',
          style: 'destructive',
          onPress: () => void executeStop(),
        },
      ]
    );
  };

  return (
    <View style={[styles.panel, canStop ? styles.panelCrimson : styles.panelOchre]}>
      <View style={styles.headerRow}>
        <BadgeDollarSign
          size={20}
          color={canStop ? tokens.colors.alertCrimson : tokens.colors.accentOchre}
        />
        <Text style={styles.title}>
          Phụ phí tình trạng thực tế: +{surcharge.amount.toLocaleString('vi-VN')}đ
        </Text>
      </View>

      <Text style={styles.body}>
        <Text style={styles.statusBold}>{STATUS_TEXT[surcharge.status] ?? surcharge.status}</Text>
        {surcharge.paymentMethod === 'CASH' && surcharge.status === 'IN_EFFECT'
          ? ' (thu thêm tiền mặt cuối ca).'
          : '.'}
        {waiting ? ' Bạn có thể tiếp tục chăm sóc trong lúc chờ.' : ''}
      </Text>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {waiting || canStop ? (
        <View style={styles.actionsRow}>
          {waiting ? (
            <TouchableOpacity
              style={styles.refreshBtn}
              onPress={onRefresh}
              accessibilityRole="button"
              accessibilityLabel="Cập nhật trạng thái phụ phí"
            >
              <RefreshCw size={15} color={tokens.colors.inkPrimary} />
              <Text style={styles.refreshBtnText}>Cập nhật trạng thái</Text>
            </TouchableOpacity>
          ) : null}

          {canStop ? (
            <TouchableOpacity
              style={[styles.stopBtn, busy && styles.btnDisabled]}
              onPress={handleStopPress}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Dừng ca không bị phạt"
            >
              <Text style={styles.stopBtnText}>
                {busy ? 'Đang dừng ca...' : 'Dừng ca (không bị phạt)'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  panelOchre: {
    backgroundColor: tokens.colors.accentOchreSoft,
    borderColor: tokens.colors.accentOchreBorder,
  },
  panelCrimson: {
    backgroundColor: tokens.colors.alertCrimsonSoft,
    borderColor: tokens.colors.alertCrimsonBorder,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  title: {
    flex: 1,
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  body: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    lineHeight: 22,
    marginBottom: 10,
  },
  statusBold: {
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  errorBox: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimson,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  errorText: {
    fontSize: tokens.type.body,
    color: tokens.colors.alertCrimson,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  refreshBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: tokens.colors.borderStrong,
    backgroundColor: tokens.colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  refreshBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkPrimary,
  },
  stopBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: tokens.colors.alertCrimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.onAccent,
  },
  btnDisabled: {
    opacity: 0.65,
  },
});
