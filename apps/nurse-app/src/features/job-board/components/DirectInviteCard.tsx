import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight, Clock, Star, User } from 'lucide-react-native';
import type { DirectInvitation } from '@healthcare-system/shared';
import { calculateJobNetAmount } from '@healthcare-system/shared';
import { tokens } from '../../../styles/tokens';
import { INVITE_WINDOW_MINUTES } from '../../../lib/policy-text';

export interface DirectInviteCardProps {
  invite: DirectInvitation;
  onViewDetail: (bookingId: string) => void;
  onDecline: (bookingId: string) => void;
  onExpire?: () => void;
}

export const DirectInviteCard: React.FC<DirectInviteCardProps> = ({
  invite,
  onViewDetail,
  onDecline,
  onExpire,
}) => {
  const calculateRemainingSeconds = (): number => {
    if (invite.expiresAt) {
      const diff = Math.floor((new Date(invite.expiresAt).getTime() - Date.now()) / 1000);
      return Math.max(0, diff);
    }
    return invite.expiresInSeconds ?? 15 * 60;
  };

  const [remainingSeconds, setRemainingSeconds] = useState<number>(calculateRemainingSeconds);
  const [isExpired, setIsExpired] = useState<boolean>(false);

  useEffect(() => {
    setRemainingSeconds(calculateRemainingSeconds());
    setIsExpired(false);
  }, [invite]);

  useEffect(() => {
    if (remainingSeconds <= 0) {
      setIsExpired(true);
      onExpire?.();
      return;
    }

    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setIsExpired(true);
          onExpire?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [remainingSeconds, onExpire]);

  if (isExpired) {
    return (
      <View style={styles.expiredCard}>
        <Text style={styles.expiredText}>
          Lời mời đã chuyển cho điều dưỡng khác do quá {INVITE_WINDOW_MINUTES} phút.
        </Text>
      </View>
    );
  }

  // Có giờ thì "1 giờ 05 phút", dưới 1 giờ "mm:ss" (cửa sổ chuẩn 15 phút — DIRECT_REQUEST_WINDOW_MINUTES).
  const hoursLeft = Math.floor(remainingSeconds / 3600);
  const minutes = String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(remainingSeconds % 60).padStart(2, '0');
  const timerText = hoursLeft > 0 ? `${hoursLeft} giờ ${minutes} phút` : `${minutes}:${seconds}`;
  // "2026-12-03" → "03/12/2026"
  const dateParts = invite.date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dateText = dateParts ? `${dateParts[3]}/${dateParts[2]}/${dateParts[1]}` : invite.date;
  const netAmount = calculateJobNetAmount(invite.totalAmount);

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.9}
      onPress={() => onViewDetail(invite.bookingId)}
      accessibilityRole="button"
      accessibilityLabel={`Lời mời trực tiếp từ ${invite.inviterName}, bấm để xem chi tiết ca`}
    >
      {/* Top Banner Tag */}
      <View style={styles.badgeRow}>
        <View style={styles.starBadge}>
          <Star size={14} color={tokens.colors.accentOchre} fill={tokens.colors.accentOchre} />
          <Text style={styles.starBadgeText}>Khách chọn trực tiếp bạn</Text>
        </View>
        <View style={styles.countdownBadge}>
          <Clock size={14} color={tokens.colors.alertCrimson} />
          <Text style={styles.countdownText}>
            ⏱ Còn {timerText}
          </Text>
        </View>
      </View>

      {/* Main Info */}
      <Text style={styles.serviceTitle}>
        {invite.serviceName} — {invite.totalAmount.toLocaleString('vi-VN')}đ
      </Text>

      <Text style={styles.metaText}>
        {invite.startTime} {dateText}
        {invite.district ? ` · Quận ${invite.district}` : ''} · Thu về{' '}
        <Text style={styles.netHighlight}>{netAmount.toLocaleString('vi-VN')}đ</Text>
      </Text>

      <View style={styles.patientRow}>
        <User size={15} color={tokens.colors.inkSecondary} />
        <Text style={styles.patientText}>
          Người bệnh: <Text style={styles.patientName}>{invite.patientName}</Text> ({invite.patientAge} tuổi) · Người mời: {invite.inviterName}
        </Text>
      </View>

      {/* Action Buttons: Xem chi tiết trước khi nhận */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.declineButton}
          onPress={(e) => {
            e.stopPropagation?.();
            onDecline(invite.bookingId);
          }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Từ chối lời mời"
        >
          <Text style={styles.declineButtonText}>Từ chối</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.viewDetailButton}
          onPress={() => onViewDetail(invite.bookingId)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Xem chi tiết và nhận ca"
        >
          <Text style={styles.viewDetailButtonText}>Xem chi tiết & Nhận ca</Text>
          <ChevronRight size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.colors.accentOchreSoft,
    borderColor: '#F0C36D',
    borderWidth: 2,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    shadowColor: tokens.colors.accentOchre,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  expiredCard: {
    backgroundColor: tokens.colors.subtle,
    borderColor: tokens.colors.borderHairline,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    alignItems: 'center',
  },
  expiredText: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkSecondary,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8,
  },
  starBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: tokens.colors.accentOchreSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: tokens.colors.accentOchreBorder,
  },
  starBadgeText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.accentOchreDark,
  },
  countdownBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  countdownText: {
    fontSize: tokens.type.caption,
    fontWeight: '800',
    color: tokens.colors.alertCrimson,
  },
  serviceTitle: {
    fontSize: tokens.type.title,
    fontWeight: '800',
    color: tokens.colors.inkPrimary,
    lineHeight: 26,
    marginBottom: 6,
  },
  metaText: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    marginBottom: 10,
  },
  netHighlight: {
    fontWeight: '800',
    color: tokens.colors.brandJade,
  },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: tokens.colors.accentOchreBorder,
  },
  patientText: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    flex: 1,
  },
  patientName: {
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  declineButton: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  declineButtonText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkSecondary,
  },
  viewDetailButton: {
    flex: 2,
    height: 52,
    borderRadius: 12,
    backgroundColor: tokens.colors.brandJade,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: tokens.colors.brandJade,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  viewDetailButtonText: {
    fontSize: tokens.type.body,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
