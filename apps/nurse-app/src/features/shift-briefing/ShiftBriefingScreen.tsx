import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { FileText, MessageSquare, Navigation, X } from 'lucide-react-native';
import { DEFAULT_CANCELLATION_PENALTY_RATE } from '@healthcare-system/shared';
import { showToast } from '../../components/Toast';
import { requestLocationNow } from '../../lib/location';
import { tokens } from '../../styles/tokens';
import { CANCEL_FREE_HOURS, TRUST_CANCEL_EARLY, TRUST_CANCEL_LATE } from '../../lib/policy-text';
import { getConversation, subscribeConversation } from '../chat/chat.api';
import { CHAT_LABELS } from '../chat/chat-labels';
import { countUnreadMessages } from '../chat/useConversation';
import { getTravelState, startTravel } from '../shifts/travel.api';
import { MedicalRecordModal } from '../shifts/components/MedicalRecordModal';
import { RoutePreviewCard } from '../shifts/components/RoutePreviewCard';
import { usePreferences } from '../../lib/PreferencesContext';
import {
  getNurseCancelPreview,
  nurseCancelBooking,
  type NurseCancelPreview,
  type NurseCancelResult,
} from '../shifts/nurse-cancel.api';

function formatVnClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

const CANCEL_REASONS = [
  'Lý do sức khỏe / việc gia đình đột xuất',
  'Trùng lịch ca làm việc khác',
  'Khoảng cách di chuyển không phù hợp',
  'Lý do khác',
];

interface ShiftBriefingScreenProps {
  bookingId?: string;
  bookingCode: string;
  serviceName: string;
  timeRange: string;
  patientName: string;
  patientAge: number;
  patientAddress: string;
  patientLatitude?: number;
  patientLongitude?: number;
  mobilityNote: string;
  allergies: string;
  isInvasive: boolean;
  prescriptionSummary?: string;
  unreadChatCount?: number;
  onOpenChat?: () => void;
  onProceedToCheckIn: () => void;
  onShiftCancelled?: (result: NurseCancelResult) => void;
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
  patientLatitude,
  patientLongitude,
  mobilityNote,
  allergies,
  isInvasive,
  prescriptionSummary,
  unreadChatCount,
  onOpenChat,
  onProceedToCheckIn,
  onShiftCancelled,
  onBack,
}) => {
  const { largeFont } = usePreferences();
  const [fetchedUnread, setFetchedUnread] = useState(0);
  const [travelStartedAt, setTravelStartedAt] = useState<string | null>(null);
  const [travelBusy, setTravelBusy] = useState(false);
  const [travelError, setTravelError] = useState<string | null>(null);
  const [showMedicalRecord, setShowMedicalRecord] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<NurseCancelPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancelNote, setCancelNote] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  const penaltyPercent = Math.round(DEFAULT_CANCELLATION_PENALTY_RATE * 100);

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

  const handleOpenCancelModal = () => {
    if (!bookingId) return;
    setShowCancelModal(true);
    setCancelError(null);
    setCancelPreview(null);
    setLoadingPreview(true);
    void getNurseCancelPreview(bookingId).then((res) => {
      setLoadingPreview(false);
      if (res.success) {
        setCancelPreview(res.data);
      } else {
        setCancelError(res.message);
      }
    });
  };

  const handleConfirmCancel = async () => {
    if (!bookingId || cancelBusy) return;
    setCancelBusy(true);
    setCancelError(null);
    const reason = `${cancelReason}${cancelNote.trim() ? ` — ${cancelNote.trim()}` : ''}`;
    const res = await nurseCancelBooking(bookingId, reason);
    setCancelBusy(false);
    if (!res.success) {
      setCancelError(res.message);
      return;
    }
    const r = res.data;
    setShowCancelModal(false);
    const summary =
      `Đã hủy ca ${r.bookingCode || bookingCode}. Điểm uy tín ${r.trustScoreDelta} (còn ${r.trustScore})` +
      (r.fine > 0 ? `, trừ ${r.fine.toLocaleString('vi-VN')}đ từ ký quỹ.` : ', không phạt tiền.') +
      (r.suspended
        ? ' Tài khoản tạm ngưng nhận ca vì điểm uy tín dưới ngưỡng — liên hệ CSKH.'
        : ' Hệ thống đang tìm điều dưỡng thay thế.');

    Alert.alert('Đã hủy ca trực', summary, [
      {
        text: 'Đóng',
        onPress: () => {
          if (onShiftCancelled) {
            onShiftCancelled(r);
          } else {
            onBack();
          }
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TouchableOpacity onPress={onBack} style={styles.backBtn}>
        <Text style={styles.backText}>Quay lại danh sách ca</Text>
      </TouchableOpacity>

      <Text style={styles.eyebrow}>Hồ sơ trước ca trực · {bookingCode}</Text>
      <Text style={[styles.title, largeFont && styles.titleLarge]}>{serviceName}</Text>
      <Text style={[styles.timeLine, largeFont && styles.timeLineLarge]}>
        Thời gian thực hiện: {timeRange}
      </Text>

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
        <Text style={[styles.addressText, largeFont && styles.addressTextLarge]}>
          {patientAddress}
        </Text>
        {typeof patientLatitude === 'number' && typeof patientLongitude === 'number' ? (
          <RoutePreviewCard
            destination={{ lat: patientLatitude, lng: patientLongitude }}
            destinationLabel={patientName}
            onOpenExternalMaps={handleOpenDirections}
          />
        ) : (
          <TouchableOpacity style={styles.secondaryBtn} onPress={handleOpenDirections}>
            <Text style={styles.secondaryBtnText}>Mở bản đồ chỉ đường</Text>
          </TouchableOpacity>
        )}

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

      {bookingId ? (
        <TouchableOpacity
          style={styles.chatBtn}
          onPress={() => setShowMedicalRecord(true)}
          accessibilityRole="button"
          accessibilityLabel="Xem hồ sơ bệnh án và ảnh y lệnh"
        >
          <FileText size={18} color={tokens.colors.brandJade} />
          <Text style={styles.chatBtnText}>Xem hồ sơ bệnh án &amp; ảnh y lệnh</Text>
        </TouchableOpacity>
      ) : null}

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

      {bookingId ? (
        <View style={styles.cancelCard}>
          <Text style={styles.cancelCardHeading}>Hủy ca này</Text>
          <Text style={styles.cancelCardBody}>
            Hủy trước giờ hẹn trên {CANCEL_FREE_HOURS} giờ: −{TRUST_CANCEL_EARLY} điểm uy tín, không phạt tiền.
            {'\n'}
            Hủy trong vòng {CANCEL_FREE_HOURS} giờ trước ca: −{TRUST_CANCEL_LATE} điểm uy tín, trừ {penaltyPercent}% giá trị ca từ ký quỹ.
          </Text>
          <TouchableOpacity
            style={styles.cancelTriggerBtn}
            onPress={handleOpenCancelModal}
            accessibilityRole="button"
            accessibilityLabel="Hủy ca"
          >
            <Text style={styles.cancelTriggerBtnText}>Hủy ca</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Modal
        visible={showCancelModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!cancelBusy) setShowCancelModal(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Xác nhận hủy ca</Text>
              <TouchableOpacity
                onPress={() => setShowCancelModal(false)}
                disabled={cancelBusy}
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Đóng hộp thoại hủy ca"
              >
                <X size={20} color={tokens.colors.inkSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
              <View style={styles.previewBox}>
                {loadingPreview ? (
                  <View style={styles.previewLoadingRow}>
                    <ActivityIndicator size="small" color={tokens.colors.alertCrimson} />
                    <Text style={styles.previewText}>Đang tính mức phạt và điểm uy tín...</Text>
                  </View>
                ) : cancelPreview ? (
                  <Text style={styles.previewText}>
                    Còn khoảng{' '}
                    <Text style={styles.previewStrong}>
                      {Math.max(0, Math.floor(cancelPreview.hoursBeforeStart))} giờ
                    </Text>{' '}
                    tới giờ hẹn. Hủy bây giờ:{' '}
                    <Text style={styles.previewStrong}>{cancelPreview.trustScoreDelta} điểm uy tín</Text>
                    {cancelPreview.fine > 0 ? (
                      <>
                        {' '}và bị trừ{' '}
                        <Text style={styles.previewStrong}>
                          {cancelPreview.finePercent}% ({cancelPreview.fine.toLocaleString('vi-VN')}đ)
                        </Text>{' '}
                        từ ký quỹ.
                      </>
                    ) : (
                      <>
                        , <Text style={styles.previewStrong}>không phạt tiền</Text> (hủy trước{' '}
                        {cancelPreview.freeHours} giờ).
                      </>
                    )}
                  </Text>
                ) : (
                  <Text style={styles.previewText}>
                    Hủy ca sau khi đã xác nhận sẽ ảnh hưởng tới{' '}
                    <Text style={styles.previewStrong}>
                      Điểm uy tín (−{TRUST_CANCEL_EARLY} đến −{TRUST_CANCEL_LATE} điểm)
                    </Text>{' '}
                    và có thể bị trừ{' '}
                    <Text style={styles.previewStrong}>{penaltyPercent}% giá trị ca</Text> nếu hủy trong vòng{' '}
                    {CANCEL_FREE_HOURS} giờ trước giờ hẹn.
                  </Text>
                )}
              </View>

              {cancelError ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{cancelError}</Text>
                </View>
              ) : null}

              <Text style={styles.fieldLabel}>Lý do hủy ca</Text>
              <View style={styles.reasonList}>
                {CANCEL_REASONS.map((reason) => {
                  const selected = cancelReason === reason;
                  return (
                    <TouchableOpacity
                      key={reason}
                      style={[styles.reasonOption, selected && styles.reasonOptionSelected]}
                      onPress={() => setCancelReason(reason)}
                      disabled={cancelBusy}
                    >
                      <Text
                        style={[
                          styles.reasonOptionText,
                          selected && styles.reasonOptionTextSelected,
                        ]}
                      >
                        {reason}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Ghi chú thêm cho điều phối viên (tùy chọn)</Text>
              <TextInput
                style={styles.noteInput}
                multiline
                numberOfLines={3}
                placeholder="Mô tả ngắn để bộ phận điều phối sắp xếp điều dưỡng thay thế..."
                placeholderTextColor={tokens.colors.inkMuted}
                value={cancelNote}
                onChangeText={setCancelNote}
                editable={!cancelBusy}
              />
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.keepShiftBtn}
                onPress={() => setShowCancelModal(false)}
                disabled={cancelBusy}
              >
                <Text style={styles.keepShiftBtnText}>Giữ lại ca này</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmCancelBtn, cancelBusy && styles.btnDisabled]}
                onPress={() => void handleConfirmCancel()}
                disabled={cancelBusy}
              >
                <Text style={styles.confirmCancelBtnText}>
                  {cancelBusy ? 'Đang hủy...' : 'Xác nhận hủy ca'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {bookingId ? (
        <MedicalRecordModal
          bookingId={bookingId}
          bookingCode={bookingCode}
          visible={showMedicalRecord}
          onClose={() => setShowMedicalRecord(false)}
        />
      ) : null}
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
  titleLarge: {
    fontSize: tokens.type.display,
    lineHeight: 38,
  },
  timeLine: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    marginBottom: 18,
  },
  timeLineLarge: {
    fontSize: tokens.type.bodyLg,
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
  addressTextLarge: {
    fontSize: tokens.type.title,
    lineHeight: 26,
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
  cancelCard: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimsonBorder,
    borderRadius: 14,
    padding: 16,
    marginTop: 16,
  },
  cancelCardHeading: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.alertCrimson,
    marginBottom: 6,
  },
  cancelCardBody: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    lineHeight: 22,
    marginBottom: 12,
  },
  cancelTriggerBtn: {
    height: tokens.spacing.touchTargetMin,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: tokens.colors.alertCrimsonBorder,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTriggerBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.alertCrimson,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(16, 42, 36, 0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: tokens.colors.paper,
    borderRadius: 16,
    maxHeight: '85%',
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  modalTitle: {
    fontSize: tokens.type.title,
    fontWeight: '700',
    color: tokens.colors.alertCrimson,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  previewBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimsonBorder,
    marginBottom: 14,
  },
  previewLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewText: {
    fontSize: tokens.type.body,
    color: tokens.colors.alertCrimsonDark,
    lineHeight: 22,
  },
  previewStrong: {
    fontWeight: '700',
    color: tokens.colors.alertCrimsonDark,
  },
  errorBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimson,
    marginBottom: 12,
  },
  errorText: {
    fontSize: tokens.type.body,
    color: tokens.colors.alertCrimson,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 8,
  },
  reasonList: {
    gap: 8,
    marginBottom: 14,
  },
  reasonOption: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.canvas,
  },
  reasonOptionSelected: {
    borderColor: tokens.colors.alertCrimson,
    backgroundColor: tokens.colors.alertCrimsonSoft,
  },
  reasonOptionText: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
  },
  reasonOptionTextSelected: {
    color: tokens.colors.alertCrimsonDark,
    fontWeight: '700',
  },
  noteInput: {
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 10,
    backgroundColor: tokens.colors.canvas,
    padding: 12,
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
    minHeight: 76,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.borderHairline,
  },
  keepShiftBtn: {
    flex: 1,
    height: tokens.spacing.touchTargetMin,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepShiftBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkPrimary,
  },
  confirmCancelBtn: {
    flex: 1,
    height: tokens.spacing.touchTargetMin,
    borderRadius: 10,
    backgroundColor: tokens.colors.alertCrimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelBtnText: {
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
  btnDisabled: {
    opacity: 0.65,
  },
});

