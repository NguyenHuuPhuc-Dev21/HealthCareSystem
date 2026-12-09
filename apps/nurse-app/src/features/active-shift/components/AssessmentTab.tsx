import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { Check } from 'lucide-react-native';
import { tokens } from '../../../styles/tokens';
import { usePreferences } from '../../../lib/PreferencesContext';
import { DEFAULT_SURCHARGE_HEAVY_PATIENT_RATE } from '@healthcare-system/shared';

interface AssessmentTabProps {
  completed: boolean;
  mobility: string;
  mismatchReported: boolean;
  saving?: boolean;
  onSaveAssessment: (params: {
    mobility: string;
    hasMismatch: boolean;
    mismatchAction?: 'SURCHARGE' | 'STOP_NO_PENALTY';
    reason?: string;
  }) => void;
}

const MOBILITY_OPTIONS = [
  { key: 'INDEPENDENT', label: 'Tự đi lại bình thường' },
  { key: 'PARTIAL', label: 'Hỗ trợ xe lăn / Đỡ di chuyển' },
  { key: 'BEDRIDDEN', label: 'Nằm liệt giường / Hạn chế hoàn toàn' },
];

export const AssessmentTab: React.FC<AssessmentTabProps> = ({
  completed,
  mobility,
  mismatchReported,
  saving = false,
  onSaveAssessment,
}) => {
  const { largeFont } = usePreferences();
  const [selectedMobility, setSelectedMobility] = useState(mobility || 'PARTIAL');
  const [hasMismatch, setHasMismatch] = useState(mismatchReported);
  const [mismatchAction, setMismatchAction] = useState<'SURCHARGE' | 'STOP_NO_PENALTY'>('SURCHARGE');
  const [reason, setReason] = useState('');

  useEffect(() => {
    setSelectedMobility(mobility || 'PARTIAL');
  }, [mobility]);

  useEffect(() => {
    setHasMismatch(mismatchReported);
  }, [mismatchReported]);

  const surchargePercent = Math.round(DEFAULT_SURCHARGE_HEAVY_PATIENT_RATE * 100);
  const isDirty =
    selectedMobility !== (mobility || 'PARTIAL') ||
    hasMismatch !== mismatchReported ||
    reason.trim().length > 0;
  const isStoppingShift = hasMismatch && mismatchAction === 'STOP_NO_PENALTY';
  const showOutlineCompletedCta = completed && !isDirty && !isStoppingShift;

  const handleSave = () => {
    if (hasMismatch && reason.trim().length < 5) {
      Alert.alert('Cần ghi rõ mô tả', 'Vui lòng mô tả sai lệch thể trạng thực tế (ít nhất 5 ký tự).');
      return;
    }
    if (hasMismatch && mismatchAction === 'STOP_NO_PENALTY') {
      Alert.alert(
        'Xác nhận dừng ca do sai lệch',
        'Hệ thống sẽ kết thúc ca ngay lập tức (không phạt ký quỹ) và ghi nhận báo cáo sai lệch. Tiếp tục?',
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Xác nhận dừng ca',
            style: 'destructive',
            onPress: () =>
              onSaveAssessment({
                mobility: selectedMobility,
                hasMismatch,
                mismatchAction,
                reason: reason.trim(),
              }),
          },
        ]
      );
      return;
    }
    onSaveAssessment({
      mobility: selectedMobility,
      hasMismatch,
      mismatchAction: hasMismatch ? mismatchAction : undefined,
      reason: hasMismatch ? reason.trim() : undefined,
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.ledgerCard}>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.pill,
              { backgroundColor: completed ? tokens.colors.brandJadeSoft : tokens.colors.accentOchreSoft },
            ]}
          >
            {completed ? (
              <Check size={13} color={tokens.colors.brandJadeDark} strokeWidth={2.5} />
            ) : (
              <View style={styles.pendingPillDot} />
            )}
            <Text
              style={[
                styles.pillText,
                { color: completed ? tokens.colors.brandJadeDark : tokens.colors.accentOchre },
              ]}
            >
              {completed ? 'Đã hoàn tất' : 'Cần thực hiện'}
            </Text>
          </View>
        </View>
        <Text style={[styles.cardTitle, largeFont && styles.cardTitleLg]}>
          Đánh giá thể trạng 30 phút đầu ca
        </Text>

        <Text style={[styles.description, largeFont && styles.descriptionLg]}>
          Quan sát tri giác, mức độ vận động và so sánh với mô tả khi đặt ca để bảo đảm an toàn chăm sóc.
        </Text>

        <Text style={[styles.label, largeFont && styles.labelLg]}>Mức độ vận động thực tế tại nhà</Text>
        <View style={styles.optionsList} accessibilityRole="radiogroup">
          {MOBILITY_OPTIONS.map((opt) => {
            const active = selectedMobility === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.optionBtn, active && styles.optionBtnActive]}
                onPress={() => setSelectedMobility(opt.key)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                  {active && <View style={styles.radioInner} />}
                </View>
                <Text style={[styles.optionText, largeFont && styles.optionTextLg, active && styles.optionTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Sai lệch thể trạng */}
        <TouchableOpacity
          style={styles.mismatchToggle}
          onPress={() => setHasMismatch((v) => !v)}
        >
          <View style={[styles.checkbox, hasMismatch && styles.checkboxChecked]}>
            {hasMismatch && <Check size={14} color={tokens.colors.paper} strokeWidth={3} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.mismatchTitle, largeFont && styles.mismatchTitleLg]}>
              Phát hiện thể trạng thực tế nặng hơn mô tả
            </Text>
            <Text style={[styles.mismatchSub, largeFont && styles.mismatchSubLg]}>
              Ví dụ: người bệnh liệt giường hoặc cần chăm sóc đặc biệt chưa khai báo trước
            </Text>
          </View>
        </TouchableOpacity>

        {hasMismatch && (
          <View style={styles.mismatchBox}>
            <Text style={styles.label}>Chọn hướng xử lý phù hợp</Text>
            <TouchableOpacity
              style={[
                styles.actionChoice,
                mismatchAction === 'SURCHARGE' && styles.actionChoiceActive,
              ]}
              onPress={() => setMismatchAction('SURCHARGE')}
            >
              <Text style={styles.actionChoiceTitle}>
                Tiếp tục ca và đề xuất phụ phí (+{surchargePercent}%)
              </Text>
              <Text style={styles.actionChoiceDesc}>
                Gửi thông báo xác nhận phụ phí chăm sóc người bệnh nặng tới gia đình
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.actionChoice,
                mismatchAction === 'STOP_NO_PENALTY' && styles.actionChoiceCrimson,
              ]}
              onPress={() => setMismatchAction('STOP_NO_PENALTY')}
            >
              <Text style={[styles.actionChoiceTitle, { color: tokens.colors.alertCrimson }]}>
                Dừng ca an toàn (vượt quá năng lực hiện tại)
              </Text>
              <Text style={styles.actionChoiceDesc}>
                Không bị phạt tiền và không bị trừ điểm uy tín
              </Text>
            </TouchableOpacity>

            <Text style={[styles.label, { marginTop: 10 }]}>Mô tả chi tiết tình trạng thực tế</Text>
            <TextInput
              style={styles.textArea}
              multiline
              numberOfLines={3}
              placeholder="Ghi rõ tình trạng người bệnh (VD: bệnh nhân nặng cần 2 người hỗ trợ xoay trở...)"
              value={reason}
              onChangeText={setReason}
              placeholderTextColor={tokens.colors.inkMuted}
            />
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.saveBtn,
            showOutlineCompletedCta && styles.saveBtnOutline,
            isStoppingShift && { backgroundColor: tokens.colors.alertCrimson },
            saving && { opacity: 0.65 },
          ]}
          disabled={saving}
          onPress={handleSave}
        >
          <Text
            style={[
              styles.saveBtnText,
              showOutlineCompletedCta && styles.saveBtnTextOutline,
            ]}
          >
            {saving
              ? 'Đang gửi lên hệ thống...'
              : isStoppingShift
              ? 'Xác nhận dừng ca do sai lệch'
              : showOutlineCompletedCta
              ? 'Cập nhật đánh giá 30 phút'
              : completed && isDirty
              ? 'Lưu thay đổi đánh giá'
              : 'Lưu đánh giá ban đầu'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  ledgerCard: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 14,
    padding: 16,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 6,
  },
  cardTitleLg: {
    fontSize: tokens.type.title,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: tokens.radii.pill,
  },
  pendingPillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: tokens.colors.accentOchre,
  },
  pillText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
  },
  description: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    lineHeight: 21,
    marginBottom: 14,
  },
  descriptionLg: {
    fontSize: tokens.type.bodyLg,
    lineHeight: 24,
  },
  label: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 8,
  },
  labelLg: {
    fontSize: tokens.type.bodyLg,
  },
  optionsList: {
    gap: 8,
    marginBottom: 16,
  },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.canvas,
  },
  optionBtnActive: {
    borderColor: tokens.colors.brandJade,
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: tokens.colors.borderStrong,
    backgroundColor: tokens.colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  radioOuterActive: {
    borderColor: tokens.colors.brandJade,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: tokens.colors.brandJade,
  },
  optionText: {
    flex: 1,
    fontSize: tokens.type.body,
    fontWeight: '500',
    color: tokens.colors.inkPrimary,
  },
  optionTextLg: {
    fontSize: tokens.type.bodyLg,
  },
  optionTextActive: {
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  mismatchToggle: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.borderHairline,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: tokens.colors.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: tokens.colors.accentOchre,
    borderColor: tokens.colors.accentOchre,
  },
  checkmark: {
    color: tokens.colors.paper,
    fontSize: tokens.type.caption,
    fontWeight: '700',
  },
  mismatchTitle: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  mismatchTitleLg: {
    fontSize: tokens.type.bodyLg,
  },
  mismatchSub: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
    lineHeight: 19,
  },
  mismatchSubLg: {
    fontSize: tokens.type.body,
    lineHeight: 22,
  },
  mismatchBox: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: tokens.colors.canvas,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  actionChoice: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.paper,
    marginBottom: 8,
  },
  actionChoiceActive: {
    borderColor: tokens.colors.brandJade,
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  actionChoiceCrimson: {
    borderColor: tokens.colors.alertCrimson,
    backgroundColor: tokens.colors.alertCrimsonSoft,
  },
  actionChoiceTitle: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 2,
  },
  actionChoiceDesc: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    lineHeight: 19,
  },
  textArea: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 10,
    padding: 12,
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
    minHeight: 76,
    textAlignVertical: 'top',
  },
  saveBtn: {
    marginTop: 14,
    height: tokens.spacing.touchTargetMin,
    borderRadius: 12,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnOutline: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1.5,
    borderColor: tokens.colors.brandJade,
  },
  saveBtnText: {
    color: tokens.colors.paper,
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
  },
  saveBtnTextOutline: {
    color: tokens.colors.brandJadeDark,
  },
});

