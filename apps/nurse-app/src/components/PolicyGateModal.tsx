import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Check,
  CheckCircle2,
  FileCheck2,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import {
  PLATFORM_POLICIES,
  PLATFORM_POLICY_VERSION,
} from '@healthcare-system/shared';
import { tokens } from '../styles/tokens';
import { AppButton } from './AppButton';

export interface PolicyGateModalProps {
  open: boolean;
  mode: 'gate' | 'preview';
  onAccept: () => void;
  onClose?: () => void;
  onLogout?: () => void;
}

export const PolicyGateModal: React.FC<PolicyGateModalProps> = ({
  open,
  mode,
  onAccept,
  onClose,
  onLogout,
}) => {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (open) {
      setChecked(false);
    }
  }, [open]);

  if (!open) return null;

  const isGate = mode === 'gate';

  const handleBackdropPress = () => {
    if (!isGate) {
      onClose?.();
    }
  };

  const handleAccept = () => {
    if (isGate && !checked) return;
    onAccept();
    if (!isGate) {
      onClose?.();
    }
  };

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleBackdropPress}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleBackdropPress}
          accessibilityLabel="Đóng hộp thoại chính sách"
        />
        <View style={styles.sheet} accessibilityViewIsModal>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.iconBox}>
                <ShieldCheck size={20} color={tokens.colors.brandJade} />
              </View>
              <View style={styles.headerTextWrap}>
                <Text style={styles.headerTitle}>
                  Chính sách &amp; Điều khoản nền tảng CareNest
                </Text>
                <Text style={styles.headerSubtitle}>
                  Phiên bản {PLATFORM_POLICY_VERSION} · Bắt buộc chấp thuận trước khi sử dụng nền tảng
                </Text>
              </View>
            </View>

            {!isGate && onClose ? (
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Đóng chính sách"
                testID="policy-modal-close-btn"
              >
                <X size={20} color={tokens.colors.inkSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Policy Sections */}
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator
          >
            {PLATFORM_POLICIES.map((section) => (
              <View key={section.id} style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.sectionSummary}>{section.summary}</Text>
                <View style={styles.itemList}>
                  {section.items.map((item, idx) => (
                    <View key={idx} style={styles.itemRow}>
                      <Text style={styles.bullet}>•</Text>
                      <Text style={styles.itemText}>{item}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            {isGate ? (
              <TouchableOpacity
                style={styles.checkboxRow}
                onPress={() => setChecked((prev) => !prev)}
                activeOpacity={0.75}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                testID="policy-gate-checkbox"
              >
                <View
                  style={[
                    styles.checkboxBox,
                    checked && styles.checkboxBoxChecked,
                  ]}
                >
                  {checked ? (
                    <Check size={14} color={tokens.colors.onAccent} strokeWidth={3} />
                  ) : null}
                </View>
                <Text style={styles.checkboxLabel}>
                  Tôi đã đọc, hiểu rõ và đồng ý tuân thủ toàn bộ Điều khoản sử dụng, Chính sách bảo mật (Luật BVDLCN 91/2025 &amp; NĐ 356/2025) và Quy tắc an toàn/SLA của CareNest.
                </Text>
              </TouchableOpacity>
            ) : null}

            <View
              style={[
                styles.actionsRow,
                isGate && onLogout ? styles.actionsRowSpread : styles.actionsRowEnd,
              ]}
            >
              {isGate && onLogout ? (
                <TouchableOpacity
                  style={styles.logoutBtn}
                  onPress={onLogout}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel="Đăng xuất"
                >
                  <LogOut size={16} color={tokens.colors.alertCrimson} />
                  <Text style={styles.logoutText}>Đăng xuất</Text>
                </TouchableOpacity>
              ) : null}

              <View style={styles.rightActions}>
                {!isGate && onClose ? (
                  <AppButton
                    label="Đóng"
                    variant="secondary"
                    onPress={onClose}
                    style={styles.closeActionBtn}
                  />
                ) : null}
                <AppButton
                  label={isGate ? 'Tôi đồng ý và tiếp tục' : 'Tôi đã đọc & Đồng ý'}
                  icon={
                    isGate ? (
                      <CheckCircle2 size={18} color={tokens.colors.onAccent} />
                    ) : (
                      <FileCheck2 size={18} color={tokens.colors.onAccent} />
                    )
                  }
                  onPress={handleAccept}
                  disabled={isGate && !checked}
                  style={styles.acceptBtn}
                  testID="policy-modal-accept-btn"
                />
              </View>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 42, 36, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: tokens.spacing.paddingBase,
  },
  sheet: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '88%',
    backgroundColor: tokens.colors.paper,
    borderRadius: tokens.radii.lg,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.brandJadeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
  },
  headerSubtitle: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: tokens.radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 18,
    gap: 14,
  },
  sectionCard: {
    padding: 14,
    borderRadius: tokens.radii.md,
    backgroundColor: tokens.colors.subtle,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  sectionTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 6,
  },
  sectionSummary: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    lineHeight: 22,
    marginBottom: 10,
  },
  itemList: {
    gap: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bullet: {
    fontSize: tokens.type.body,
    color: tokens.colors.brandJade,
    fontWeight: '700',
    lineHeight: 22,
  },
  itemText: {
    flex: 1,
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
    lineHeight: 22,
  },
  footer: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.paper,
    gap: 12,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    minHeight: tokens.spacing.touchTargetMin,
    paddingVertical: 4,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    marginTop: 2,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: tokens.colors.borderStrong,
    backgroundColor: tokens.colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: {
    borderColor: tokens.colors.brandJade,
    backgroundColor: tokens.colors.brandJade,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkPrimary,
    lineHeight: 22,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  actionsRowSpread: {
    justifyContent: 'space-between',
  },
  actionsRowEnd: {
    justifyContent: 'flex-end',
  },
  logoutBtn: {
    minHeight: tokens.spacing.touchTargetMin,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: tokens.radii.sm,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimsonBorder,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  logoutText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.alertCrimson,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  closeActionBtn: {
    minWidth: 88,
  },
  acceptBtn: {
    flexShrink: 1,
  },
});
