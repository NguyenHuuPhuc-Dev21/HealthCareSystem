import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Alert } from 'react-native';
import { AlertTriangle, CheckCircle2, Coins, QrCode } from 'lucide-react-native';
import { tokens } from '../../../styles/tokens';
import {
  DEFAULT_SETTLEMENT_COOLING_HOURS,
  DEFAULT_RECORD_ACCESS_EXPIRY_HOURS,
  DEFAULT_PLATFORM_COMMISSION_RATE,
} from '@healthcare-system/shared';
import { COMMISSION_DUE_HOURS, COMMISSION_PERCENT } from '../../../lib/policy-text';

export interface HandoverCheckoutTabProps {
  assessmentCompleted: boolean;
  completedActivitiesCount: number;
  totalActivitiesCount: number;
  submitting?: boolean;
  paymentMethod?: 'CASH' | 'BANK_TRANSFER';
  bookingAmount?: number;
  bookingCode?: string;
  bookingId?: string;
  isCheckoutSuccess?: boolean;
  onPayCommissionNow?: (bookingId: string) => void;
  onCloseAfterCheckout?: () => void;
  onSubmitCheckOut: (payload: {
    finalHr: string;
    finalBp: string;
    handoverNote: string;
  }) => void;
}

export const HandoverCheckoutTab: React.FC<HandoverCheckoutTabProps> = ({
  assessmentCompleted,
  completedActivitiesCount,
  totalActivitiesCount,
  submitting = false,
  paymentMethod = 'CASH',
  bookingAmount,
  bookingCode = 'HC-2026-1057',
  bookingId = 'bk-cash-1057',
  isCheckoutSuccess = false,
  onPayCommissionNow,
  onCloseAfterCheckout,
  onSubmitCheckOut,
}) => {
  // Không điền sẵn số "đẹp": điều dưỡng phải đo và nhập chỉ số cuối ca thật (dữ liệu vào hồ sơ bệnh án).
  const [finalHr, setFinalHr] = useState('');
  const [finalBp, setFinalBp] = useState('');
  const [handoverNote, setHandoverNote] = useState('');

  const allActivitiesDone = completedActivitiesCount === totalActivitiesCount;
  const isCash = paymentMethod === 'CASH';
  // Không giả định giá ca (trước đây mặc định 500.000đ): chưa có số tiền thật thì chỉ nêu tỉ lệ, không nêu số.
  const commissionAmount =
    typeof bookingAmount === 'number' ? Math.floor(bookingAmount * DEFAULT_PLATFORM_COMMISSION_RATE) : null;

  const handleComplete = () => {
    if (!assessmentCompleted) {
      Alert.alert(
        'Chưa hoàn tất đánh giá 30 phút',
        'Vui lòng quay lại mục Sàng lọc 30p để lưu đánh giá thể trạng trước khi ra về.'
      );
      return;
    }
    if (!finalHr.trim() || !finalBp.trim()) {
      Alert.alert('Thiếu sinh tồn cuối ca', 'Cần ghi nhận Mạch và Huyết áp trước khi bàn giao.');
      return;
    }
    if (!Number(finalHr.trim()) || !/^\d{2,3}\s*\/\s*\d{2,3}$/.test(finalBp.trim())) {
      Alert.alert(
        'Định dạng sinh tồn chưa hợp lệ',
        'Vui lòng nhập Mạch là số và Huyết áp theo dạng 120/80.'
      );
      return;
    }
    if (handoverNote.trim().length < 10) {
      Alert.alert(
        'Thiếu ghi chú bàn giao',
        'Vui lòng nhập tóm tắt tình trạng người bệnh và dặn dò gia đình (tối thiểu 10 ký tự).'
      );
      return;
    }

    Alert.alert(
      'Xác nhận kết thúc ca trực',
      'Sau khi lưu báo cáo và kết thúc ca, bạn không thể chỉnh sửa hồ sơ ca này. Bạn chắc chắn muốn hoàn tất?',
      [
        { text: 'Kiểm tra lại', style: 'cancel' },
        {
          text: 'Xác nhận kết thúc ca',
          onPress: () =>
            onSubmitCheckOut({
              finalHr: finalHr.trim(),
              finalBp: finalBp.trim(),
              handoverNote: handoverNote.trim(),
            }),
        },
      ]
    );
  };

  // Trạng thái sau check-out: Nếu là ca tiền mặt, hiển thị thẻ nộp hoa hồng ngay
  if (isCheckoutSuccess && isCash) {
    return (
      <View style={styles.postCheckoutCard}>
        <View style={styles.cashNoticeHeader}>
          <Coins size={28} color={tokens.colors.alertCrimson} />
          <View style={{ flex: 1 }}>
            <Text style={styles.postCheckoutTitle}>
              {typeof bookingAmount === 'number' && commissionAmount !== null
                ? `Khách trả tiền mặt ${bookingAmount.toLocaleString('vi-VN')}đ — nộp ${commissionAmount.toLocaleString('vi-VN')}đ hoa hồng trong ${COMMISSION_DUE_HOURS} giờ`
                : `Ca tiền mặt — nộp ${COMMISSION_PERCENT}% hoa hồng trong ${COMMISSION_DUE_HOURS} giờ`}
            </Text>
            <Text style={styles.postCheckoutSub}>
              Đơn {bookingCode} đã kết thúc. Vui lòng nộp {COMMISSION_PERCENT}% hoa hồng nền tảng trong {COMMISSION_DUE_HOURS} giờ qua
              VietQR để tránh tài khoản bị tạm khóa nhận ca.
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.payNowBtn}
          onPress={() => onPayCommissionNow?.(bookingId)}
          activeOpacity={0.8}
        >
          <QrCode size={20} color="#FFFFFF" />
          <Text style={styles.payNowBtnText}>
            {commissionAmount !== null
              ? `Nộp hoa hồng ngay (${commissionAmount.toLocaleString('vi-VN')}đ)`
              : 'Nộp hoa hồng ngay'}
          </Text>
        </TouchableOpacity>

        {onCloseAfterCheckout && (
          <TouchableOpacity
            style={styles.dismissBtn}
            onPress={onCloseAfterCheckout}
            activeOpacity={0.8}
          >
            <Text style={styles.dismissBtnText}>Để sau và về trang chủ</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      {/* Ca tiền mặt nhắc nhở trước check-out */}
      {isCash && (
        <View style={styles.cashPreNotice}>
          <AlertTriangle size={18} color={tokens.colors.accentOchre} />
          <Text style={styles.cashPreNoticeText}>
            {typeof bookingAmount === 'number' && commissionAmount !== null
              ? `Ca tiền mặt: Bạn thu trực tiếp ${bookingAmount.toLocaleString('vi-VN')}đ từ khách. Sau khi kết thúc ca, bạn cần nộp ${commissionAmount.toLocaleString('vi-VN')}đ hoa hồng (${COMMISSION_PERCENT}%) trong vòng ${COMMISSION_DUE_HOURS} giờ.`
              : `Ca tiền mặt: sau khi kết thúc ca, bạn cần nộp ${COMMISSION_PERCENT}% giá ca làm hoa hồng trong vòng ${COMMISSION_DUE_HOURS} giờ.`}
          </Text>
        </View>
      )}

      {/* Kiểm tra điều kiện hoàn tất ca */}
      <View style={styles.ledgerCard}>
        <Text style={styles.cardTitle}>Kiểm tra trước khi kết thúc ca</Text>
        <View style={styles.gateRow}>
          <Text style={styles.gateLabel}>Đánh giá thể trạng 30 phút</Text>
          <Text
            style={[
              styles.gateState,
              {
                color: assessmentCompleted
                  ? tokens.colors.brandJade
                  : tokens.colors.accentOchre,
              },
            ]}
          >
            {assessmentCompleted ? 'Đã xong' : 'Chưa lưu'}
          </Text>
        </View>
        <View style={[styles.gateRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
          <Text style={styles.gateLabel}>Quy trình chăm sóc đã thực hiện</Text>
          <Text
            style={[
              styles.gateState,
              {
                color: allActivitiesDone
                  ? tokens.colors.brandJade
                  : tokens.colors.inkPrimary,
              },
            ]}
          >
            {completedActivitiesCount} / {totalActivitiesCount} mục
          </Text>
        </View>
      </View>

      {/* Biểu mẫu bàn giao bắt buộc */}
      <View style={styles.ledgerCard}>
        <Text style={styles.cardTitle}>Báo cáo ca tối thiểu và bàn giao</Text>
        <Text style={styles.cardSub}>
          Hệ thống yêu cầu hoàn tất báo cáo này trước khi đóng ca và gửi bản tóm tắt cho người nhà.
        </Text>

        <View style={styles.rowInputs}>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>Mạch cuối ca (l/phút)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={finalHr}
              onChangeText={setFinalHr}
              placeholder="VD: 75"
              placeholderTextColor={tokens.colors.inkMuted}
              accessibilityLabel="Mạch cuối ca, lần mỗi phút"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>Huyết áp cuối ca</Text>
            <TextInput
              style={styles.input}
              value={finalBp}
              onChangeText={setFinalBp}
              placeholder="VD: 120/80"
              placeholderTextColor={tokens.colors.inkMuted}
              keyboardType="numbers-and-punctuation"
              accessibilityLabel="Huyết áp cuối ca (tâm thu/tâm trương)"
            />
          </View>
        </View>

        <Text style={[styles.inputLabel, { marginTop: 12 }]}>
          Tình trạng người bệnh và dặn dò gia đình
        </Text>
        <TextInput
          style={styles.textArea}
          multiline
          numberOfLines={4}
          placeholder="Ghi nhận vết thương, ăn uống, giấc ngủ hoặc lưu ý cho ca tiếp theo..."
          value={handoverNote}
          onChangeText={setHandoverNote}
          placeholderTextColor={tokens.colors.inkMuted}
        />

        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>
            Sau khi bấm kết thúc ca: Thù lao tự động quyết toán sau{' '}
            {DEFAULT_SETTLEMENT_COOLING_HOURS} giờ (nếu không có phản hồi bất thường) và quyền xem
            hồ sơ bệnh án đóng lại sau {DEFAULT_RECORD_ACCESS_EXPIRY_HOURS} giờ để bảo vệ quyền riêng
            tư.
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.checkoutBtn, submitting && { opacity: 0.65 }]}
          disabled={submitting}
          onPress={handleComplete}
        >
          <Text style={styles.checkoutBtnText}>
            {submitting ? 'Đang gửi báo cáo...' : 'Lưu báo cáo và kết thúc ca'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  ledgerCard: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 14,
    padding: 16,
  },
  cardTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 6,
  },
  cardSub: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    lineHeight: 20,
    marginBottom: 14,
  },
  gateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  gateLabel: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
  },
  gateState: {
    fontSize: tokens.type.body,
    fontWeight: '700',
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 12,
  },
  inputLabel: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkSecondary,
    marginBottom: 6,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    backgroundColor: tokens.colors.canvas,
  },
  textArea: {
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 10,
    backgroundColor: tokens.colors.canvas,
    padding: 12,
    fontSize: tokens.type.body,
    minHeight: 96,
    textAlignVertical: 'top',
    color: tokens.colors.inkPrimary,
  },
  noticeBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: tokens.colors.canvas,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  noticeText: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    lineHeight: 20,
  },
  checkoutBtn: {
    marginTop: 16,
    height: 54,
    borderRadius: 12,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutBtnText: {
    color: '#FFFFFF',
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
  },
  cashPreNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: tokens.colors.accentOchreSoft,
    borderWidth: 1,
    borderColor: tokens.colors.accentOchreBorder,
    borderRadius: 12,
    padding: 12,
  },
  cashPreNoticeText: {
    flex: 1,
    fontSize: tokens.type.caption,
    color: tokens.colors.accentOchreDark,
    lineHeight: 19,
    fontWeight: '500',
  },
  postCheckoutCard: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 2,
    borderColor: tokens.colors.alertCrimson,
    borderRadius: 16,
    padding: 20,
    gap: 16,
    shadowColor: tokens.colors.alertCrimson,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 3,
  },
  cashNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  postCheckoutTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
    color: tokens.colors.alertCrimson,
    lineHeight: 23,
    marginBottom: 6,
  },
  postCheckoutSub: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    lineHeight: 20,
  },
  payNowBtn: {
    height: 52,
    borderRadius: 12,
    backgroundColor: tokens.colors.alertCrimson,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  payNowBtnText: {
    color: '#FFFFFF',
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
  },
  dismissBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: tokens.colors.canvas,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkSecondary,
  },
});

