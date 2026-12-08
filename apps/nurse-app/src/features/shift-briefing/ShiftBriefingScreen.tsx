import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Linking } from 'react-native';
import { MessageSquare, Navigation } from 'lucide-react-native';
import { showToast } from '../../components/Toast';
import { requestLocationNow } from '../../lib/location';
import { tokens } from '../../styles/tokens';
import { getConversation, subscribeConversation } from '../chat/chat.api';
import { CHAT_LABELS } from '../chat/chat-labels';
import { countUnreadMessages } from '../chat/useConversation';
import { getTravelState, startTravel } from '../shifts/travel.api';

function formatVnClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

interface ShiftBriefingScreenProps {
  bookingId?: string;
  bookingCode: string;
  serviceName: string;
  timeRange: string;
  patientName: string;
  patientAge: number;
  patientAddress: string;
  mobilityNote: string;
  allergies: string;
  isInvasive: boolean;
  prescriptionSummary?: string;
  unreadChatCount?: number;
  onOpenChat?: () => void;
  onProceedToCheckIn: () => void;
  onBack: () => void;
}

export const ShiftBriefingScreen: React.FC<ShiftBriefingScreenProps> = ({
  bookingId,
  bookingCode,
  serviceName,
  timeRange,
  patientName,
  patientAge,
  patientAddress,
  mobilityNote,
  allergies,
  isInvasive,
  prescriptionSummary,
  unreadChatCount,
  onOpenChat,
  onProceedToCheckIn,
  onBack,
}) => {
  const [fetchedUnread, setFetchedUnread] = useState(0);
  const [travelStartedAt, setTravelStartedAt] = useState<string | null>(null);
  const [travelBusy, setTravelBusy] = useState(false);
  const [travelError, setTravelError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingId) return;
    let alive = true;
    void getTravelState(bookingId).then((res) => {
      if (alive && res.success) {
        setTravelStartedAt(res.data.travelStartedAt);
      }
    });
    return () => {
      alive = false;
    };
  }, [bookingId]);

  const handleStartTravel = async () => {
    if (!bookingId || travelBusy) return;
    setTravelBusy(true);
    setTravelError(null);
    void requestLocationNow();
    const res = await startTravel(bookingId);
    setTravelBusy(false);
    if (res.success) {
      setTravelStartedAt(res.data.travelStartedAt);
      showToast('Đã bắt đầu di chuyển — người nhà đang theo dõi lộ trình của bạn.');
    } else {
      setTravelError(res.message);
    }
  };

  useEffect(() => {
    if (unreadChatCount !== undefined || !bookingId) return;
    let alive = true;
    let unsub: (() => void) | undefined;

    void getConversation(bookingId).then((res) => {
      if (!alive || !res.success || !res.data) return;
      setFetchedUnread(countUnreadMessages(res.data.messages));
      unsub = subscribeConversation(res.data.id, (msg) => {
        if (msg.senderRole !== 'NURSE' && !msg.readAt) {
          setFetchedUnread((prev) => prev + 1);
        }
      });
    });

    return () => {
      alive = false;
      if (unsub) unsub();
    };
  }, [bookingId, unreadChatCount]);

  const effectiveUnread = unreadChatCount ?? fetchedUnread;

  const handleOpenDirections = () => {
    const query = encodeURIComponent(patientAddress);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TouchableOpacity onPress={onBack} style={styles.backBtn}>
        <Text style={styles.backText}>Quay lại danh sách ca</Text>
      </TouchableOpacity>

      <Text style={styles.eyebrow}>Hồ sơ trước ca trực · {bookingCode}</Text>
      <Text style={styles.title}>{serviceName}</Text>
      <Text style={styles.timeLine}>Thời gian thực hiện: {timeRange}</Text>

      {/* Phiếu thông tin người bệnh */}
      <View style={styles.ledgerCard}>
        <Text style={styles.cardHeading}>Thông tin người bệnh</Text>

        <View style={styles.ledgerRow}>
          <Text style={styles.rowLabel}>Họ tên &amp; độ tuổi</Text>
          <Text style={styles.rowValue}>{patientName} ({patientAge} tuổi)</Text>
        </View>

        <View style={styles.ledgerRow}>
          <Text style={styles.rowLabel}>Khả năng vận động dự kiến</Text>
          <Text style={styles.rowValue}>{mobilityNote}</Text>
        </View>

        <View style={[styles.ledgerRow, styles.ledgerRowLast]}>
          <Text style={styles.rowLabel}>Lưu ý dị ứng</Text>
          <Text style={[styles.rowValue, { color: tokens.colors.alertCrimson }]}>
            {allergies || 'Chưa có thông tin dị ứng — hỏi người nhà trước khi dùng thuốc'}
          </Text>
        </View>
      </View>

      {/* Địa chỉ & Điều hướng */}
      <View style={styles.ledgerCard}>
        <Text style={styles.cardHeading}>Địa điểm chăm sóc</Text>
        <Text style={styles.addressText}>{patientAddress}</Text>
        <TouchableOpacity style={styles.secondaryBtn} onPress={handleOpenDirections}>
          <Text style={styles.secondaryBtnText}>Mở bản đồ chỉ đường</Text>
        </TouchableOpacity>

        {bookingId && !travelStartedAt ? (
          <View style={styles.travelWrap}>
            <TouchableOpacity
              style={[styles.travelBtn, travelBusy && styles.travelBtnDisabled]}
              onPress={() => void handleStartTravel()}
              disabled={travelBusy}
              accessibilityRole="button"
              accessibilityLabel="Bắt đầu di chuyển tới nhà người bệnh"
            >
              <Navigation size={18} color={tokens.colors.onAccent} />
              <Text style={styles.travelBtnText}>
                {travelBusy ? 'Đang bắt đầu…' : 'Bắt đầu di chuyển'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.travelHint}>
              Bấm khi bạn chuẩn bị đi: hệ thống gửi vị trí GPS ngay, người nhà nhận thông báo và theo
              dõi được lộ trình của bạn tới khi điểm danh.
            </Text>
            {travelError ? (
              <Text style={styles.travelError} accessibilityRole="alert">
                {travelError}
              </Text>
            ) : null}
          </View>
        ) : null}

        {travelStartedAt ? (
          <View style={styles.travelStatusChip} accessibilityLiveRegion="polite">
            <View style={styles.travelStatusDot} />
            <Text style={styles.travelStatusText}>
              Đang di chuyển từ {formatVnClock(travelStartedAt)} — người nhà đang xem lộ trình của bạn
            </Text>
          </View>
        ) : null}
      </View>

      {/* Y lệnh kèm theo nếu là ca Cấp 2 */}
      {isInvasive && (
        <View style={[styles.ledgerCard, { borderColor: tokens.colors.accentOchre, backgroundColor: '#FFFDF7' }]}>
          <Text style={[styles.cardHeading, { color: tokens.colors.accentOchre }]}>
            Kiểm tra y lệnh bác sĩ tại nhà
          </Text>
          <Text style={styles.bodyCopy}>
            {prescriptionSummary ||
              'Ca thủ thuật xâm lấn có đính kèm ảnh y lệnh. Khi tới nơi, bạn cần đối chiếu bản gốc và hộp thuốc trước khi thực hiện.'}
          </Text>
        </View>
      )}

      {onOpenChat ? (
        <TouchableOpacity
          style={styles.chatBtn}
          onPress={onOpenChat}
          accessibilityRole="button"
          accessibilityLabel={CHAT_LABELS.chatActionButton}
        >
          <MessageSquare size={18} color={tokens.colors.brandJade} />
          <Text style={styles.chatBtnText}>{CHAT_LABELS.chatActionButton}</Text>
          {effectiveUnread > 0 ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>
                {effectiveUnread > 99 ? '99+' : effectiveUnread}
              </Text>
            </View>
          ) : null}
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity style={styles.primaryBtn} onPress={onProceedToCheckIn}>
        <Text style={styles.primaryBtnText}>Tôi đã tới nơi, điểm danh vào ca</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: tokens.colors.canvas,
  },
  content: {
    padding: 18,
    paddingBottom: 36,
  },
  backBtn: {
    marginBottom: 14,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  backText: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.brandJade,
  },
  eyebrow: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.brandJade,
    marginBottom: 4,
  },
  title: {
    fontSize: tokens.type.headline,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    lineHeight: 31,
    marginBottom: 6,
  },
  timeLine: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    marginBottom: 18,
  },
  ledgerCard: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  cardHeading: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 10,
  },
  ledgerRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  ledgerRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  rowLabel: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginBottom: 2,
  },
  rowValue: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '600',
    color: tokens.colors.inkPrimary,
  },
  addressText: {
    fontSize: tokens.type.bodyLg,
    color: tokens.colors.inkPrimary,
    lineHeight: 23,
    marginBottom: 12,
  },
  bodyCopy: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    lineHeight: 22,
  },
  secondaryBtn: {
    height: tokens.spacing.touchTargetMin,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.colors.paper,
  },
  secondaryBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.brandJade,
  },
  primaryBtn: {
    height: 54,
    borderRadius: 12,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryBtnText: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  chatBtn: {
    height: tokens.spacing.touchTargetMin,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: tokens.colors.brandJade,
    backgroundColor: tokens.colors.brandJadeSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
    marginBottom: 8,
  },
  chatBtnText: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: tokens.colors.alertCrimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.paper,
  },
  travelWrap: {
    marginTop: 12,
    gap: 6,
  },
  travelBtn: {
    height: tokens.spacing.touchTargetMin,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.brandJade,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  travelBtnDisabled: {
    opacity: 0.65,
  },
  travelBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.onAccent,
  },
  travelHint: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    lineHeight: 19,
  },
  travelError: {
    fontSize: tokens.type.caption,
    fontWeight: '600',
    color: tokens.colors.alertCrimson,
  },
  travelStatusChip: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.brandJadeSoft,
    borderWidth: 1,
    borderColor: tokens.colors.brandJade,
  },
  travelStatusDot: {
    width: 8,
    height: 8,
    borderRadius: tokens.radii.pill,
    backgroundColor: tokens.colors.brandJade,
  },
  travelStatusText: {
    flex: 1,
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
    lineHeight: 19,
  },
});

