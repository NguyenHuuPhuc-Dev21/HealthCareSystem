import React, { useState } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useFocusEffect } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Award,
  Bell,
  Calendar,
  ChevronRight,
  Coins,
  FileText,
  LogOut,
  MessageSquare,
  Shield,
  ShieldCheck,
  Star,
  Type,
  User,
  UserX,
} from 'lucide-react-native';
import { DocType, DisputeStatus, NurseTier, VerificationStatus } from '@healthcare-system/shared';
import { AppButton, CareNestLogoMark, PolicyGateModal, StatusBadge } from '../../components';
import { useAuth } from '../auth/AuthContext';
import { useRadar } from '../radar/RadarContext';
import { getMyDisputes } from '../disputes/disputes.api';
import { getConversations } from '../chat/chat.api';
import { formatMaskedPhone } from '../../lib/formatters';
import { IS_DEV } from '../../lib/hardware-providers';
import { tokens } from '../../styles/tokens';
import type { ActiveStackParamList, MainTabParamList } from '../../navigation/types';
import { calculateGphnDaysRemaining } from '../credentials/credentials.api';
import { NOTIFICATION_LABELS } from '../notifications/notification-labels';
import { useTrustScoreSummary } from '../trust-score/useTrustScoreSummary';
import { COMMISSION_DUE_HOURS, COMMISSION_PERCENT, MIN_DEPOSIT_TEXT } from '../../lib/policy-text';
import { loadLargeFontPreference, saveLargeFontPreference } from '../../lib/storage';

type AccountNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'ProfileTab'>,
  NativeStackNavigationProp<ActiveStackParamList>
>;

interface AccountScreenProps {
  navigation: AccountNavProp;
}

export const AccountScreen: React.FC<AccountScreenProps> = ({ navigation }) => {
  const { session, logout, enterDevZone } = useAuth();
  const { isOnline } = useRadar();
  const profile = session?.profile;
  const user = session?.user;
  const credentials = session?.credentials ?? [];

  const [largeFont, setLargeFont] = useState(false);
  const [showPolicies, setShowPolicies] = useState(false);

  React.useEffect(() => {
    let alive = true;
    void loadLargeFontPreference().then((enabled) => {
      if (alive) setLargeFont(enabled);
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleToggleLargeFont = (next: boolean) => {
    setLargeFont(next);
    void saveLargeFontPreference(next);
  };
  const { summary: trustSummary } = useTrustScoreSummary();
  const [needsRebuttalCount, setNeedsRebuttalCount] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useFocusEffect(
    React.useCallback(() => {
      let alive = true;
      void getConversations()
        .then((res) => {
          if (alive && res.success && res.data) {
            setUnreadMessages(res.data.unreadTotal);
          }
        })
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, [])
  );

  React.useEffect(() => {
    let active = true;
    const loadDisputeBadge = async () => {
      try {
        const res = await getMyDisputes();
        if (active && res.success) {
          const count = res.data.filter(
            (d) =>
              d.status === DisputeStatus.OPEN &&
              d.openedBy === 'PATIENT' &&
              !d.nurseRebuttal
          ).length;
          setNeedsRebuttalCount(count);
        }
      } catch {
        // ignore
      }
    };
    void loadDisputeBadge();
    const unsub = navigation.addListener('focus', () => {
      void loadDisputeBadge();
    });
    return () => {
      active = false;
      unsub();
    };
  }, [navigation]);

  const isTier2 = profile?.tier === NurseTier.TIER_2_SPECIALIST;
  // Nghỉ hưu: cờ hồ sơ hoặc Quyết định nghỉ hưu đã được Admin duyệt (profile từ API không mang cờ này).
  const isRetired =
    Boolean(profile?.is_retired_medical_staff) ||
    credentials.some(
      (c) => c.doc_type === DocType.RETIREMENT_DECISION && c.verification_status === VerificationStatus.APPROVED
    );
  const trustScore = trustSummary?.score ?? null;
  const trustScoreText = trustScore != null ? `${trustScore}/100` : 'chưa có điểm';
  const ratingAvg = trustSummary?.ratingAvg ?? 0;

  const gphnCred = credentials.find((c) => c.doc_type === DocType.GPHN);
  const hasPendingGphn = credentials.some(
    (c) => c.doc_type === DocType.GPHN && c.verification_status === VerificationStatus.PENDING
  );
  const expiryDate = profile?.gphn_expiry_date || gphnCred?.expiry_date;
  const daysRemaining = calculateGphnDaysRemaining(expiryDate);

  const getGphnSubText = (): string => {
    if (hasPendingGphn) {
      return 'GPHN mới vừa nộp — Đang chờ duyệt';
    }
    if (daysRemaining === null) {
      return 'Chưa có GPHN — Hoạt động ở Cấp 1';
    }
    if (daysRemaining <= 0) {
      return 'Đã hết hạn — Bấm để nộp GPHN mới';
    }
    return `Hết hạn ${expiryDate} — còn ${daysRemaining} ngày`;
  };

  const handleLogout = () => {
    Alert.alert(
      'Đăng xuất',
      'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản CareNest?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: () => {
            void logout();
          },
        },
      ]
    );
  };

  const initials = user?.full_name
    ? user.full_name
        .split(' ')
        .map((w) => w[0])
        .slice(-2)
        .join('')
        .toUpperCase()
    : 'DD';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Top Bar per APP-N5 */}
      <View style={styles.appTop}>
        <View style={styles.brandRow}>
          <CareNestLogoMark size={26} />
          <Text style={styles.brandText}>CareNest</Text>
        </View>
        <View style={styles.topRight}>
          <View style={styles.avatarMini}>
            <Text style={styles.avatarMiniText}>{initials}</Text>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Profile Card Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarLg}>
            <Text style={styles.avatarLgText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.userName, largeFont && styles.userNameLarge]}>
              {user?.full_name || 'Điều dưỡng CareNest'}
            </Text>
            <Text style={styles.userPhone}>
              {formatMaskedPhone(user?.phone || '') || 'Chưa cập nhật SĐT'}
            </Text>
          </View>
        </View>

        {/* Chips Row per APP-N5 */}
        <View style={styles.chipsRow}>
          <StatusBadge
            label={isTier2 ? 'Cấp 2' : 'Cấp 1'}
            tone={isTier2 ? 'jade' : 'neutral'}
          />
          <TouchableOpacity
            style={styles.chipJade}
            onPress={() => navigation.navigate('TrustScore')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Xem chi tiết điểm uy tín"
          >
            <ShieldCheck color={tokens.colors.brandJade} size={14} />
            <Text style={styles.chipJadeText}>Điểm uy tín {trustScoreText}</Text>
          </TouchableOpacity>
          {ratingAvg > 0 ? (
            <View style={styles.chipAmber}>
              <Star color={tokens.colors.accentOchre} size={14} />
              <Text style={styles.chipAmberText}>{ratingAvg.toFixed(1)}</Text>
            </View>
          ) : null}
          {isRetired ? (
            <View style={styles.chipBadge}>
              <Award color={tokens.colors.brandJadeDark} size={14} />
              <Text style={styles.chipBadgeText}>Cán bộ y tế nghỉ hưu</Text>
            </View>
          ) : null}
          <View style={isOnline ? styles.chipJade : styles.chipBadge}>
            <View
              style={[
                styles.onlineDot,
                !isOnline && { backgroundColor: tokens.colors.inkSecondary },
              ]}
            />
            <Text style={isOnline ? styles.chipJadeText : styles.chipBadgeText}>
              {isOnline ? 'Sẵn sàng nhận ca' : 'Đang ngoại tuyến'}
            </Text>
          </View>
        </View>

        {/* Menu List per APP-N5 */}
        <View style={styles.menuCard}>
          {/* 1. Giấy tờ & GPHN */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('Credentials')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Giấy tờ và Giấy phép hành nghề"
          >
            <View style={styles.menuIconBox}>
              <FileText color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Giấy tờ &amp; GPHN
              </Text>
              <Text
                style={[
                  styles.menuSub,
                  daysRemaining !== null && daysRemaining <= 0 && styles.menuSubRed,
                  daysRemaining !== null && daysRemaining > 0 && daysRemaining <= 30 && styles.menuSubAmber,
                ]}
              >
                {getGphnSubText()}
              </Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 2. Lịch rảnh & ngày nghỉ */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('Availability')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Lịch rảnh và ngày nghỉ"
          >
            <View style={styles.menuIconBox}>
              <Calendar color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Lịch rảnh &amp; ngày nghỉ
              </Text>
              <Text style={styles.menuSub}>Đăng ký khung giờ trực hằng tuần</Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 3. Ký quỹ điều dưỡng (A10 / ADR-0004) */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('Deposit')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Ví ký quỹ điều dưỡng"
          >
            <View style={styles.menuIconBox}>
              <Shield color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Ví ký quỹ &amp; Quyền lợi
              </Text>
              <Text style={styles.menuSub}>Quản lý ký quỹ {MIN_DEPOSIT_TEXT}đ, nạp bù &amp; ân hạn</Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 4. Nộp hoa hồng ca tiền mặt (A11) */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('CommissionPayment')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Nộp hoa hồng ca tiền mặt"
          >
            <View style={styles.menuIconBox}>
              <Coins color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Nộp hoa hồng ca tiền mặt
              </Text>
              <Text style={styles.menuSub}>Nộp {COMMISSION_PERCENT}% hoa hồng ca thu tiền mặt trong {COMMISSION_DUE_HOURS} giờ</Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 5. Đánh giá & TrustScore (A13) */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('TrustScore')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Đánh giá và điểm uy tín"
          >
            <View style={styles.menuIconBox}>
              <ShieldCheck color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Đánh giá &amp; điểm uy tín
              </Text>
              <Text style={styles.menuSub}>
                Điểm uy tín {trustScoreText} · Lịch sử &amp; đánh giá khách hàng
              </Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 5b. Tin nhắn (GET /conversations) */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('MessagesInbox')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Tin nhắn với gia đình"
          >
            <View style={styles.menuIconBox}>
              <MessageSquare color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Tin nhắn
              </Text>
              <Text style={styles.menuSub}>
                Hộp thư trao đổi ẩn danh với gia đình theo từng ca
              </Text>
            </View>
            {unreadMessages > 0 ? (
              <View style={styles.unreadPill}>
                <Text style={styles.unreadPillText}>
                  {unreadMessages > 99 ? '99+' : unreadMessages}
                </Text>
              </View>
            ) : null}
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 6. Khiếu nại & phản hồi (A15) */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('DisputeList')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Khiếu nại và phản hồi"
          >
            <View style={styles.menuIconBox}>
              <Shield color={tokens.colors.accentOchre} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Khiếu nại{needsRebuttalCount > 0 ? ` (${needsRebuttalCount} cần phản hồi)` : ''}
              </Text>
              <Text style={styles.menuSub}>
                Phản hồi bằng chứng &amp; theo dõi phân xử
              </Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 7. Ngừng hợp tác & hoàn ký quỹ (A10 / ADR-0004) */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('AccountClosure')}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Ngừng hợp tác và hoàn ký quỹ"
          >
            <View style={styles.menuIconBox}>
              <UserX color={tokens.colors.alertCrimson} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Ngừng hợp tác &amp; hoàn ký quỹ
              </Text>
              <Text style={styles.menuSub}>Thủ tục tất toán &amp; hoàn tiền sau 7 ngày</Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* Cài đặt thông báo (A17) */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => void Linking.openSettings()}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={NOTIFICATION_LABELS.accountSettingsTitle}
          >
            <View style={styles.menuIconBox}>
              <Bell color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                {NOTIFICATION_LABELS.accountSettingsTitle}
              </Text>
              <Text style={styles.menuSub}>
                {NOTIFICATION_LABELS.accountSettingsSub}
              </Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 5. Cỡ chữ lớn Toggle */}
          <View style={styles.menuItem}>
            <View style={styles.menuIconBox}>
              <Type color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Cỡ chữ lớn
              </Text>
              <Text style={styles.menuSub}>Tăng kích thước văn bản hỗ trợ đọc</Text>
            </View>
            <Switch
              value={largeFont}
              onValueChange={handleToggleLargeFont}
              trackColor={{ false: tokens.colors.borderHairline, true: tokens.colors.brandJade }}
              thumbColor={tokens.colors.paper}
              accessibilityLabel="Bật tắt cỡ chữ lớn"
            />
          </View>

          {/* Xem điều khoản & chính sách */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => setShowPolicies(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Xem điều khoản và chính sách"
            testID="account-view-policy-row"
          >
            <View style={styles.menuIconBox}>
              <FileText color={tokens.colors.brandJade} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitle, largeFont && styles.menuTitleLarge]}>
                Xem điều khoản &amp; chính sách
              </Text>
              <Text style={styles.menuSub}>
                Điều khoản sử dụng, Bảo mật (Luật 91/2025 &amp; NĐ 356/2025) &amp; SLA
              </Text>
            </View>
            <ChevronRight color={tokens.colors.inkSecondary} size={20} />
          </TouchableOpacity>

          {/* 4. Đăng xuất */}
          <TouchableOpacity
            style={[styles.menuItem, styles.menuItemDanger]}
            onPress={handleLogout}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Đăng xuất khỏi tài khoản"
          >
            <View style={[styles.menuIconBox, styles.menuIconBoxDanger]}>
              <LogOut color={tokens.colors.alertCrimson} size={22} />
            </View>
            <View style={styles.menuTextBox}>
              <Text style={[styles.menuTitleDanger, largeFont && styles.menuTitleLarge]}>
                Đăng xuất
              </Text>
            </View>
            <ChevronRight color={tokens.colors.alertCrimson} size={20} />
          </TouchableOpacity>
        </View>

        {/* DEV Navigation Testing Box */}
        {IS_DEV ? (
          <View style={styles.devCard}>
            <Text style={styles.devCardTitle}>[DEV] Kiểm thử chuyển vùng tài khoản</Text>
            <View style={styles.devStack}>
              <AppButton
                label="[DEV] Chuyển vùng Onboarding"
                variant="secondary"
                onPress={() => void enterDevZone('onboarding')}
              />
              <AppButton
                label="[DEV] Chuyển vùng Chờ duyệt"
                variant="secondary"
                onPress={() => void enterDevZone('pending')}
              />
              <AppButton
                label="[DEV] Chuyển vùng Bị khóa"
                variant="secondary"
                onPress={() => void enterDevZone('locked')}
              />
            </View>
          </View>
        ) : null}
      </ScrollView>

      <PolicyGateModal
        open={showPolicies}
        mode="preview"
        onAccept={() => setShowPolicies(false)}
        onClose={() => setShowPolicies(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: tokens.colors.canvas,
  },
  appTop: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    backgroundColor: tokens.colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandText: {
    fontSize: tokens.type.title,
    fontWeight: '800',
    color: tokens.colors.brandJade,
    letterSpacing: -0.4,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarMini: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMiniText: {
    color: '#FFFFFF',
    fontSize: tokens.type.caption,
    fontWeight: '700',
  },
  content: {
    padding: 18,
    paddingBottom: 36,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },
  avatarLg: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLgText: {
    color: '#FFFFFF',
    fontSize: tokens.type.title,
    fontWeight: '700',
  },
  profileInfo: {
    flex: 1,
  },
  userName: {
    fontSize: tokens.type.title,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 3,
  },
  userNameLarge: {
    fontSize: tokens.type.headline,
  },
  userPhone: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  chipJade: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: tokens.colors.brandJadeSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: tokens.radii.pill,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: tokens.colors.brandJade,
  },
  chipJadeText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  chipAmber: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: tokens.colors.accentOchreSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: tokens.radii.pill,
  },
  chipAmberText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.accentOchre,
  },
  chipBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: tokens.colors.infoSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: tokens.radii.pill,
  },
  chipBadgeText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.info,
  },
  menuCard: {
    backgroundColor: tokens.colors.paper,
    borderRadius: tokens.radii.md,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    overflow: 'hidden',
    marginBottom: 20,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
    minHeight: tokens.spacing.touchTargetMin,
  },
  menuItemDanger: {
    borderBottomWidth: 0,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: tokens.colors.brandJadeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconBoxDanger: {
    backgroundColor: tokens.colors.alertCrimsonSoft,
  },
  menuTextBox: {
    flex: 1,
  },
  menuTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  menuTitleLarge: {
    fontSize: tokens.type.title,
  },
  menuTitleDanger: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.alertCrimson,
  },
  menuSub: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
  },
  menuSubRed: {
    color: tokens.colors.alertCrimson,
    fontWeight: '600',
  },
  menuSubAmber: {
    color: tokens.colors.accentOchre,
    fontWeight: '600',
  },
  devCard: {
    backgroundColor: tokens.colors.paper,
    borderRadius: tokens.radii.md,
    padding: 16,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  devCardTitle: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkSecondary,
    marginBottom: 10,
  },
  devStack: {
    gap: 10,
  },
  unreadPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: tokens.colors.alertCrimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadPillText: {
    fontSize: tokens.type.micro,
    fontWeight: '800',
    color: tokens.colors.onAccent,
  },
});
