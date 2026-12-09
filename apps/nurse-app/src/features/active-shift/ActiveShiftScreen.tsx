import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActionSheetIOS,
} from 'react-native';
import { showToast } from '../../components/Toast';
import { SafeAreaView } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { ArrowLeft, Check, MessageSquare, MoreVertical } from 'lucide-react-native';
import { tokens } from '../../styles/tokens';
import { usePreferences } from '../../lib/PreferencesContext';
import { SosButton } from '../sos/SosButton';
import { getConversation, subscribeConversation } from '../chat/chat.api';
import { CHAT_LABELS } from '../chat/chat-labels';
import { countUnreadMessages } from '../chat/useConversation';
import {
  getBookingExtensions,
  getShiftExecutionState,
  submitInitialAssessment,
  addVitalSigns as submitVitalSigns,
  toggleCareActivity,
  respondToExtension,
  rejectInvalidPrescription,
  submitCheckOut,
  executeQueuedShiftAction,
  ExtensionHistoryItem,
  ExtensionHistoryStatus,
  PendingExtensionDto,
  ConditionSurchargeView,
  MobileShiftExecutionState,
} from './active-shift.api';
import {
  subscribeQueue,
  setupQueueAutoSync,
  processQueue,
  getPendingQueueCount,
  isNetworkConnected,
} from './offline-queue';
import { shiftRealtime, type ExtensionRequestPayload } from '../../lib/realtime';
import { DeviceGeoCoords, IS_DEV } from '../../lib/hardware-providers';
import {
  DEFAULT_TRAVEL_SUPPORT_VND,
  DEFAULT_SETTLEMENT_COOLING_HOURS,
  DEFAULT_RECORD_ACCESS_EXPIRY_HOURS,
  DEFAULT_PLATFORM_COMMISSION_RATE,
} from '@healthcare-system/shared';
import { addCashCommissionDebtMock } from '../commission-payment/commission-payment.api';
import { AssessmentTab } from './components/AssessmentTab';
import { VitalsTab, VitalEntry } from './components/VitalsTab';
import { CareAndPrescriptionTab, CareActivityItem } from './components/CareAndPrescriptionTab';
import { HandoverCheckoutTab } from './components/HandoverCheckoutTab';
import { SurchargeStatusPanel } from './components/SurchargeStatusPanel';
import { COMMISSION_DUE_HOURS, COMMISSION_PERCENT } from '../../lib/policy-text';

type WorkspaceTab = 'ASSESSMENT' | 'VITALS' | 'CARE' | 'CHECKOUT';

const DEFAULT_CARE_ACTIVITIES: CareActivityItem[] = [
  { id: '1', title: 'Đo sinh tồn ban đầu (Mạch, Huyết áp, Thân nhiệt, SpO2)', completed: false },
  { id: '2', title: 'Đối chiếu y lệnh gốc và thuốc, vật tư tại chỗ', completed: false },
  { id: '3', title: 'Thực hiện quy trình chăm sóc điều dưỡng', completed: false },
  { id: '4', title: 'Đo sinh tồn cuối ca và hướng dẫn người nhà theo dõi', completed: false },
];

interface ActiveShiftScreenProps {
  bookingId: string;
  bookingCode: string;
  patientName: string;
  patientAge: number;
  patientAddress: string;
  patientLatitude: number;
  patientLongitude: number;
  serviceName: string;
  isInvasive: boolean;
  paymentMethod?: 'CASH' | 'BANK_TRANSFER';
  bookingAmount?: number;
  onPayCommissionNow?: (bookingId: string) => void;
  onOpenDispute?: (bookingId: string) => void;
  onOpenChat?: (bookingId: string) => void;
  unreadChatCount?: number;
  onRequestCurrentPosition?: () => Promise<DeviceGeoCoords>;
  onCaptureLivePhoto?: () => Promise<string | null>;
  onBack?: () => void;
  onShiftCompleted: (outcome?: { type: 'COMPLETED' | 'CANCELLED_SAFE'; note?: string }) => void;
}

export const ActiveShiftScreen: React.FC<ActiveShiftScreenProps> = ({
  bookingId,
  bookingCode,
  patientName,
  patientAge,
  patientAddress,
  patientLatitude,
  patientLongitude,
  serviceName,
  isInvasive,
  paymentMethod = 'CASH',
  bookingAmount,
  onPayCommissionNow,
  onOpenDispute,
  onOpenChat,
  unreadChatCount,
  onRequestCurrentPosition,
  onCaptureLivePhoto,
  onBack,
  onShiftCompleted,
}) => {
  const { largeFont } = usePreferences();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('ASSESSMENT');

  // Network and offline queue states
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);
  const [syncingQueue, setSyncingQueue] = useState<boolean>(false);

  // Assessment state
  const [assessmentCompleted, setAssessmentCompleted] = useState(false);
  const [mobilityStatus, setMobilityStatus] = useState('PARTIAL');
  const [mismatchReported, setMismatchReported] = useState(false);
  const [conditionSurcharge, setConditionSurcharge] = useState<ConditionSurchargeView | null>(null);
  const [savingAssessment, setSavingAssessment] = useState(false);

  // Vitals state
  const [vitalsList, setVitalsList] = useState<VitalEntry[]>(
    IS_DEV
      ? [{ id: 'v-0', time: '08:05', hr: 76, sys: 120, dia: 80, temp: 36.8, spo2: 98 }]
      : []
  );

  // Care activities checklist
  const [activities, setActivities] = useState<CareActivityItem[]>(DEFAULT_CARE_ACTIVITIES);
  const [rejectingRx, setRejectingRx] = useState(false);

  // Extension request loaded from server or realtime WebSocket
  const [pendingExtension, setPendingExtension] = useState<PendingExtensionDto | null>(null);
  const [extensions, setExtensions] = useState<ExtensionHistoryItem[]>([]);
  const [extensionSubmitting, setExtensionSubmitting] = useState(false);

  // Check-out state
  const [submittingCheckout, setSubmittingCheckout] = useState(false);

  // Chat unread count
  const [fetchedChatUnread, setFetchedChatUnread] = useState(0);

  useEffect(() => {
    if (unreadChatCount !== undefined || !bookingId) return;
    let alive = true;
    let unsub: (() => void) | undefined;

    void getConversation(bookingId).then((res) => {
      if (!alive || !res.success || !res.data) return;
      setFetchedChatUnread(countUnreadMessages(res.data.messages));
      unsub = subscribeConversation(res.data.id, (msg) => {
        if (msg.senderRole !== 'NURSE' && !msg.readAt) {
          setFetchedChatUnread((prev) => prev + 1);
        }
      });
    });

    return () => {
      alive = false;
      if (unsub) unsub();
    };
  }, [bookingId, unreadChatCount]);

  const effectiveChatUnread = unreadChatCount ?? fetchedChatUnread;

  const applyShiftExecutionState = useCallback((data: MobileShiftExecutionState) => {
      if (typeof data.assessmentCompleted === 'boolean') {
        setAssessmentCompleted(data.assessmentCompleted);
      }
      if (data.mobilityStatus) {
        setMobilityStatus(data.mobilityStatus);
      }
      if (typeof data.mismatchReported === 'boolean') {
        setMismatchReported(data.mismatchReported);
      }
      if (data.conditionSurcharge !== undefined) {
        setConditionSurcharge(data.conditionSurcharge);
      }
      if (data.pendingExtension !== undefined) {
        setPendingExtension(data.pendingExtension);
      }
      if (Array.isArray(data.careActivities) && data.careActivities.length > 0) {
        setActivities(data.careActivities);
      }
      if (Array.isArray(data.vitalSigns)) {
        setVitalsList(
          data.vitalSigns.map((v, idx) => ({
            id: v.id || `srv-${idx}`,
            time: v.timestamp || '--:--',
            hr: v.heartRate,
            sys: v.bloodPressureSystolic,
            dia: v.bloodPressureDiastolic,
            temp: v.temperature,
            spo2: v.spo2,
          }))
        );
      }
    }, []);

  const refreshShiftState = useCallback(async () => {
    try {
      const res = await getShiftExecutionState(bookingId);
      if (res.success && res.data) {
        applyShiftExecutionState(res.data);
      }
    } catch {
      // Fallback to local state if server is not reachable
    }
  }, [applyShiftExecutionState, bookingId]);

  // 1. Initial State Loading from Server + 30s polling for extension & surcharge status
  useEffect(() => {
    let alive = true;
    void getShiftExecutionState(bookingId)
      .then((res) => {
        if (!alive || !res.success || !res.data) return;
        applyShiftExecutionState(res.data);
      })
      .catch(() => {
        // Fallback to local state if server is not reachable
      });

    void getBookingExtensions(bookingId)
      .then((res) => {
        if (alive && res.success) {
          setExtensions(res.data);
        }
      })
      .catch(() => undefined);

    const timer = setInterval(() => {
      void getShiftExecutionState(bookingId)
        .then((res) => {
          if (!alive || !res.success || !res.data) return;
          applyShiftExecutionState(res.data);
        })
        .catch(() => {
          // Ignore transient polling failures
        });
    }, 30_000);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [applyShiftExecutionState, bookingId]);

  // 2. Realtime WebSocket for Shift Updates (e.g. extension requests from customer)
  useEffect(() => {
    shiftRealtime.connect(bookingId);

    const unsubExtension = shiftRealtime.subscribe<ExtensionRequestPayload>(
      'EXTENSION_REQUESTED',
      (payload) => {
        setPendingExtension({
          id: payload.extensionId,
          hours: payload.hours,
          extraAmount: payload.extraAmount,
        });
      }
    );

    return () => {
      unsubExtension();
      shiftRealtime.disconnect();
    };
  }, [bookingId]);

  // 3. Network Monitoring & Offline Queue Subscription
  useEffect(() => {
    void isNetworkConnected().then(setIsOnline);
    void getPendingQueueCount(bookingId).then(setPendingQueueCount);

    const unsubNetInfo = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);
    });

    const unsubQueue = subscribeQueue((queue) => {
      const shiftItems = queue.filter((item) => item.bookingId === bookingId);
      setPendingQueueCount(shiftItems.length);
    });

    const unsubAutoSync = setupQueueAutoSync(executeQueuedShiftAction, bookingId);

    return () => {
      unsubNetInfo();
      unsubQueue();
      unsubAutoSync();
    };
  }, [bookingId]);

  const handleManualSync = async () => {
    setSyncingQueue(true);
    try {
      const res = await processQueue(executeQueuedShiftAction, bookingId);
      if (res.processed > 0) {
        showToast(`Đã đồng bộ ${res.processed} mục lên máy chủ`);
      } else if (res.remaining > 0) {
        Alert.alert('Đồng bộ chưa hoàn tất', `Còn ${res.remaining} mục chưa thể gửi. Vui lòng thử lại sau.`);
      }
    } finally {
      setSyncingQueue(false);
    }
  };

  const handleRespondExtension = async (approved: boolean) => {
    if (!pendingExtension || extensionSubmitting) return;
    setExtensionSubmitting(true);
    try {
      const res = await respondToExtension(bookingId, pendingExtension.id, approved);
      if (res.success) {
        const acceptedHours = pendingExtension.hours;
        setPendingExtension(null);
        void getBookingExtensions(bookingId)
          .then((extRes) => {
            if (extRes.success) setExtensions(extRes.data);
          })
          .catch(() => undefined);
        showToast(
          approved
            ? `Đã đồng ý gia hạn — ca trực được cộng thêm ${acceptedHours} giờ`
            : 'Đã từ chối yêu cầu gia hạn ca'
        );
      } else {
        Alert.alert(
          'Không thể gửi phản hồi',
          res.error?.message || 'Vui lòng kiểm tra kết nối và thử lại.'
        );
      }
    } catch {
      Alert.alert('Lỗi kết nối', 'Không thể gửi phản hồi gia hạn tới máy chủ. Vui lòng thử lại.');
    } finally {
      setExtensionSubmitting(false);
    }
  };

  const handleSaveAssessment = async ({
    mobility,
    hasMismatch,
    mismatchAction,
    reason,
  }: {
    mobility: string;
    hasMismatch: boolean;
    mismatchAction?: 'SURCHARGE' | 'STOP_NO_PENALTY';
    reason?: string;
  }) => {
    setSavingAssessment(true);
    try {
      const res = await submitInitialAssessment(bookingId, {
        actualMobility: mobility,
        mentalStatus: 'Tỉnh táo, tiếp xúc tốt',
        isConditionMatched: !hasMismatch,
        mismatchReason: reason,
        requestedAction:
          mismatchAction === 'STOP_NO_PENALTY'
            ? 'REFUSE'
            : mismatchAction === 'SURCHARGE'
            ? 'SURCHARGE'
            : undefined,
      });

      if (!res.success) {
        Alert.alert(
          'Không thể lưu đánh giá',
          res.error?.message || 'Máy chủ từ chối lưu đánh giá 30 phút. Vui lòng thử lại.'
        );
        return;
      }

      setMobilityStatus(mobility);
      setMismatchReported(hasMismatch);
      setAssessmentCompleted(true);
      if (res.data?.conditionSurcharge !== undefined) {
        setConditionSurcharge(res.data.conditionSurcharge);
      }

      if (hasMismatch && mismatchAction === 'STOP_NO_PENALTY') {
        Alert.alert(
          'Đã dừng ca an toàn',
          `Yêu cầu dừng ca do thể trạng người bệnh nặng hơn thực tế đã được ghi nhận (${reason}). Bạn không bị phạt hay trừ điểm uy tín.`,
          [{ text: 'Đóng', onPress: () => onShiftCompleted({ type: 'CANCELLED_SAFE', note: reason }) }]
        );
        return;
      }

      if (res.isOfflineQueued) {
        showToast('Đã lưu đánh giá vào máy — sẽ tự gửi khi có mạng', { kind: 'info' });
      } else {
        showToast(
          hasMismatch
            ? 'Đã lưu đánh giá 30 phút và gửi đề xuất phụ phí tới gia đình'
            : 'Đã lưu đánh giá 30 phút'
        );
      }
      setActiveTab('VITALS');
    } catch {
      Alert.alert('Lỗi kết nối', 'Không thể gửi đánh giá 30 phút lên máy chủ. Vui lòng thử lại.');
    } finally {
      setSavingAssessment(false);
    }
  };

  const handleAddVitals = async (entry: VitalEntry): Promise<boolean> => {
    try {
      const res = await submitVitalSigns(bookingId, {
        timestamp: entry.time,
        heartRate: entry.hr,
        bloodPressureSystolic: entry.sys,
        bloodPressureDiastolic: entry.dia,
        temperature: entry.temp,
        spo2: entry.spo2,
      });

      if (!res.success) {
        Alert.alert(
          'Không thể lưu sinh tồn',
          res.error?.message || 'Máy chủ chưa lưu được chỉ số sinh tồn. Vui lòng thử lại.'
        );
        return false;
      }

      setVitalsList((prev) => [entry, ...prev]);

      if (res.isOfflineQueued) {
        showToast('Đã lưu sinh tồn vào máy — sẽ tự gửi khi có mạng', { kind: 'info' });
      }

      return true;
    } catch {
      Alert.alert('Lỗi kết nối', 'Chưa gửi được chỉ số sinh tồn lên hệ thống. Vui lòng thử lại.');
      return false;
    }
  };

  const handleToggleActivity = async (id: string) => {
    const target = activities.find((a) => a.id === id);
    if (!target) return;
    const nextCompleted = !target.completed;

    setActivities((prev) =>
      prev.map((a) => (a.id === id ? { ...a, completed: nextCompleted } : a))
    );

    try {
      const res = await toggleCareActivity(bookingId, id, nextCompleted);
      if (!res.success) {
        setActivities((prev) =>
          prev.map((a) => (a.id === id ? { ...a, completed: target.completed } : a))
        );
        Alert.alert(
          'Chưa cập nhật được mục chăm sóc',
          res.error?.message || 'Vui lòng kiểm tra kết nối và thử lại.'
        );
      }
    } catch {
      setActivities((prev) =>
        prev.map((a) => (a.id === id ? { ...a, completed: target.completed } : a))
      );
      Alert.alert('Lỗi kết nối', 'Không thể đồng bộ trạng thái quy trình chăm sóc lên máy chủ.');
    }
  };

  const handlePrescriptionRejected = async ({
    reason,
    evidencePhotoUri,
  }: {
    reason: string;
    evidencePhotoUri: string;
  }) => {
    setRejectingRx(true);
    try {
      const res = await rejectInvalidPrescription(bookingId, { reason, evidencePhotoUri });
      if (!res.success) {
        Alert.alert(
          'Chưa gửi được báo cáo y lệnh',
          res.error?.message || 'Vui lòng thử lại hoặc liên hệ điều phối viên.'
        );
        return;
      }
      Alert.alert(
        'Đã hủy ca do y lệnh không hợp lệ',
        `Ca trực đã dừng an toàn. Bạn được miễn toàn bộ phí phạt và hỗ trợ ${DEFAULT_TRAVEL_SUPPORT_VND.toLocaleString('vi-VN')}đ chi phí di chuyển.`,
        [{ text: 'Xong', onPress: () => onShiftCompleted({ type: 'CANCELLED_SAFE', note: reason }) }]
      );
    } catch {
      Alert.alert('Lỗi kết nối', 'Không thể gửi báo cáo từ chối y lệnh lên máy chủ.');
    } finally {
      setRejectingRx(false);
    }
  };

  const handleSubmitCheckOut = async ({
    finalHr,
    finalBp,
    handoverNote,
  }: {
    finalHr: string;
    finalBp: string;
    handoverNote: string;
  }) => {
    const [rawSys, rawDia] = finalBp.split('/').map((part) => Number(part.trim()));
    const latest = vitalsList[0];
    // Không tự điền chỉ số sinh tồn: thiếu số đo thật thì chặn kết ca (dữ liệu vào hồ sơ bệnh án).
    if (!rawSys || !rawDia || !Number(finalHr)) {
      Alert.alert('Thiếu chỉ số cuối ca', 'Vui lòng đo và nhập mạch, huyết áp cuối ca trước khi kết thúc.');
      return;
    }
    if (!latest?.temp || !latest?.spo2) {
      Alert.alert(
        'Chưa có nhiệt độ và SpO2',
        'Vui lòng đo sinh tồn (nhiệt độ, SpO2) ở tab "Sinh tồn" ít nhất một lần trong ca trước khi kết thúc.'
      );
      setActiveTab('VITALS');
      return;
    }
    setSubmittingCheckout(true);

    try {
      const res = await submitCheckOut(bookingId, {
        checkoutTime: new Date().toISOString(),
        finalVitals: {
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
          heartRate: Number(finalHr),
          bloodPressureSystolic: rawSys,
          bloodPressureDiastolic: rawDia,
          temperature: latest.temp,
          spo2: latest.spo2,
        },
        completedActivityIds: activities.filter((a) => a.completed).map((a) => a.id),
        handoverNote,
      });

      if (!res.success) {
        Alert.alert(
          'Chưa hoàn tất check-out',
          res.error?.message || 'Không thể lưu báo cáo bàn giao lên hệ thống. Vui lòng thử lại.'
        );
        return;
      }

      if (paymentMethod === 'CASH') {
        // Không giả định giá ca 500.000đ: chưa có số tiền thật thì chỉ nhắc tỉ lệ và thời hạn.
        const commAmt =
          typeof bookingAmount === 'number' ? Math.floor(bookingAmount * DEFAULT_PLATFORM_COMMISSION_RATE) : null;
        if (typeof bookingAmount === 'number') {
          void addCashCommissionDebtMock(bookingId, bookingCode, serviceName, bookingAmount);
        }

        Alert.alert(
          'Hoàn tất ca trực tiền mặt',
          typeof bookingAmount === 'number' && commAmt !== null
            ? `Khách trả tiền mặt ${bookingAmount.toLocaleString('vi-VN')}đ — nộp ${commAmt.toLocaleString('vi-VN')}đ hoa hồng trong ${COMMISSION_DUE_HOURS} giờ.`
            : `Vui lòng nộp ${COMMISSION_PERCENT}% giá ca làm hoa hồng trong ${COMMISSION_DUE_HOURS} giờ (xem số tiền tại mục Nộp hoa hồng).`,
          [
            {
              text: 'Nộp hoa hồng ngay',
              onPress: () => {
                if (onPayCommissionNow) {
                  onPayCommissionNow(bookingId);
                } else {
                  onShiftCompleted({ type: 'COMPLETED', note: handoverNote });
                }
              },
            },
            {
              text: 'Để sau và về trang chủ',
              style: 'cancel',
              onPress: () => onShiftCompleted({ type: 'COMPLETED', note: handoverNote }),
            },
          ]
        );
        return;
      }

      Alert.alert(
        'Hoàn tất ca trực',
        `Đã lưu báo cáo bàn giao lên hệ thống. Thù lao sẽ quyết toán sau ${DEFAULT_SETTLEMENT_COOLING_HOURS} giờ và quyền xem bệnh án sẽ khóa sau ${DEFAULT_RECORD_ACCESS_EXPIRY_HOURS} giờ.`,
        [{ text: 'Xong', onPress: () => onShiftCompleted({ type: 'COMPLETED', note: handoverNote }) }]
      );
    } catch {
      Alert.alert('Lỗi kết nối', 'Chưa gửi được báo cáo bàn giao. Vui lòng thử lại.');
    } finally {
      setSubmittingCheckout(false);
    }
  };

  const getLatestVitalsRecord = () => {
    const latest = vitalsList[0];
    if (!latest) return undefined;
    return {
      heartRate: String(latest.hr),
      bpSystolic: String(latest.sys),
      bpDiastolic: String(latest.dia),
      temp: String(latest.temp),
      spo2: String(latest.spo2),
    };
  };

  const completedActivitiesCount = activities.filter((a) => a.completed).length;
  const shortCode = bookingCode.includes('-')
    ? bookingCode.split('-').filter(Boolean).slice(-1)[0] || bookingCode
    : bookingCode;
  const canOpenMoreMenu = Boolean(onOpenDispute) || (IS_DEV && !pendingExtension);
  const triggerDevExtension = () =>
    shiftRealtime.simulateEvent('EXTENSION_REQUESTED', {
      extensionId: `ext-${Date.now()}`,
      hours: 1,
      extraAmount: 162500,
    });

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Sticky Top Header + SOS Bar */}
      <View style={styles.topHeader}>
        {/* Tier 1: Back to Home + Patient Identity + Emergency SOS */}
        <View style={styles.headerTopRow}>
          {onBack ? (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Về trang chủ"
              accessibilityHint="Quay lại màn hình chính, ca trực vẫn đang tiếp tục"
            >
              <ArrowLeft size={20} color={tokens.colors.inkPrimary} />
            </TouchableOpacity>
          ) : null}

          <View style={styles.headerTextWrap}>
            <Text style={[styles.headerPatient, largeFont && styles.headerPatientLg]} numberOfLines={1}>
              {patientName} · {patientAge}t
            </Text>
            <View style={styles.liveMetaRow}>
              <View style={styles.liveDot} />
              <Text style={[styles.liveMetaText, largeFont && styles.liveMetaTextLg]} numberOfLines={1}>
                Đang trực · {shortCode}
              </Text>
            </View>
          </View>

          <SosButton
            bookingId={bookingId}
            patientLatitude={patientLatitude}
            patientLongitude={patientLongitude}
            onRequestCurrentPosition={onRequestCurrentPosition}
            getLatestVitals={getLatestVitalsRecord}
          />
        </View>

        {/* Tier 2: Service Context + Quick Chat / More Actions */}
        <View style={styles.headerContextRow}>
          <Text style={[styles.headerService, largeFont && styles.headerServiceLg]} numberOfLines={1}>
            {serviceName}
          </Text>

          <View style={styles.headerActions}>
            {onOpenChat ? (
              <TouchableOpacity
                style={styles.chatBtn}
                onPress={() => onOpenChat(bookingId)}
                accessibilityRole="button"
                accessibilityLabel={CHAT_LABELS.chatActionButton}
              >
                <MessageSquare size={15} color={tokens.colors.brandJadeDark} />
                <Text style={styles.chatBtnText}>{CHAT_LABELS.chatActionButton}</Text>
                {effectiveChatUnread > 0 ? (
                  <View style={styles.chatUnreadBadge}>
                    <Text style={styles.chatUnreadText}>
                      {effectiveChatUnread > 99 ? '99+' : effectiveChatUnread}
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            ) : null}
            {/* Khiếu nại và công cụ DEV được gom vào menu phụ, tách khỏi vùng nút SOS. */}
            {canOpenMoreMenu ? (
              <TouchableOpacity
                style={styles.moreBtn}
                onPress={() =>
                  openMoreMenu({
                    onDispute: onOpenDispute ? () => onOpenDispute(bookingId) : undefined,
                    onSimulateExtension: IS_DEV && !pendingExtension ? triggerDevExtension : undefined,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel="Tùy chọn khác của ca trực"
                accessibilityHint="Mở menu tùy chọn ca trực"
              >
                <MoreVertical size={18} color={tokens.colors.inkPrimary} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Offline Queue Status Banner */}
        {(!isOnline || pendingQueueCount > 0) && (
          <View
            style={[
              styles.offlineBanner,
              !isOnline ? styles.offlineBannerOffline : styles.offlineBannerSyncing,
            ]}
          >
            <Text style={styles.offlineText}>
              {!isOnline
                ? `Đang ngoại tuyến — ${pendingQueueCount} mục chờ gửi`
                : `Có mạng trở lại — ${pendingQueueCount} mục chờ đồng bộ`}
            </Text>
            {isOnline && pendingQueueCount > 0 && (
              <TouchableOpacity
                style={styles.syncNowBtn}
                onPress={handleManualSync}
                disabled={syncingQueue}
              >
                <Text style={styles.syncNowText}>
                  {syncingQueue ? 'Đang gửi...' : 'Gửi ngay'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* 4-Tab Clinical Navigation */}
        <View style={styles.tabBar} accessibilityRole="tablist">
          {[
            { key: 'ASSESSMENT' as const, label: 'Sàng lọc', pending: !assessmentCompleted, done: assessmentCompleted },
            { key: 'VITALS' as const, label: 'Sinh tồn', pending: false, done: vitalsList.length > 0 },
            {
              key: 'CARE' as const,
              label: 'Chăm sóc',
              pending: false,
              done: activities.length > 0 && completedActivitiesCount === activities.length,
            },
            { key: 'CHECKOUT' as const, label: 'Bàn giao', pending: false, done: false },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabItem, active && styles.tabItemActive]}
                onPress={() => setActiveTab(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]} numberOfLines={1}>
                  {tab.label}
                </Text>
                {tab.pending ? (
                  <View style={styles.pendingDot} />
                ) : tab.done ? (
                  <Check
                    size={13}
                    color={active ? tokens.colors.brandJade : tokens.colors.brandJadeDark}
                    strokeWidth={2.5}
                  />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Scrollable Workspace Content */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Real-time Extension Request Banner */}
        {pendingExtension && (
          <View style={styles.extensionBanner}>
            <Text style={styles.extensionTitle}>
              Gia đình đề nghị gia hạn thêm {pendingExtension.hours} giờ (+{pendingExtension.extraAmount.toLocaleString('vi-VN')} đ)
            </Text>
            <Text style={styles.extensionSub}>
              Kiểm tra lịch kế tiếp của bạn trước khi xác nhận làm thêm giờ.
            </Text>
            <View style={styles.extensionActions}>
              <TouchableOpacity
                style={[styles.extDeclineBtn, extensionSubmitting && { opacity: 0.6 }]}
                disabled={extensionSubmitting}
                onPress={() => void handleRespondExtension(false)}
              >
                <Text style={styles.extDeclineText}>Từ chối</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.extAcceptBtn, extensionSubmitting && { opacity: 0.6 }]}
                disabled={extensionSubmitting}
                onPress={() => void handleRespondExtension(true)}
              >
                <Text style={styles.extAcceptText}>
                  {extensionSubmitting ? 'Đang gửi...' : `Đồng ý thêm ${pendingExtension.hours} giờ`}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Lịch sử gia hạn ca (GET /bookings/:id/extensions) */}
        {extensions.length > 0 && (
          <View style={styles.extHistoryCard}>
            <Text style={styles.extHistoryHeading}>
              Lịch sử gia hạn ca ({extensions.length})
            </Text>
            {extensions.map((ext) => (
              <View key={ext.id} style={styles.extHistoryRow}>
                <Text style={styles.extHistoryHours}>
                  +{ext.hours} giờ · {ext.amount.toLocaleString('vi-VN')} đ
                </Text>
                <View style={styles.extHistoryBadge}>
                  <Text style={styles.extHistoryBadgeText}>
                    {extensionStatusLabel(ext.status)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Condition Mismatch Surcharge Status Panel */}
        {conditionSurcharge && (
          <SurchargeStatusPanel
            bookingId={bookingId}
            surcharge={conditionSurcharge}
            onRefresh={() => {
              void refreshShiftState();
            }}
            onStopped={() => {
              showToast('Đã dừng ca — bạn không bị phạt.');
              onShiftCompleted({
                type: 'CANCELLED_SAFE',
                note: 'Gia đình không đồng ý phụ phí theo tình trạng thực tế',
              });
            }}
          />
        )}

        {activeTab === 'ASSESSMENT' && (
          <AssessmentTab
            completed={assessmentCompleted}
            mobility={mobilityStatus}
            mismatchReported={mismatchReported}
            saving={savingAssessment}
            onSaveAssessment={handleSaveAssessment}
          />
        )}

        {activeTab === 'VITALS' && (
          <VitalsTab vitalsList={vitalsList} onAddVitals={handleAddVitals} />
        )}

        {activeTab === 'CARE' && (
          <CareAndPrescriptionTab
            bookingId={bookingId}
            activities={activities}
            isInvasive={isInvasive}
            rejecting={rejectingRx}
            onCaptureEvidencePhoto={onCaptureLivePhoto}
            onToggleActivity={handleToggleActivity}
            onPrescriptionRejected={handlePrescriptionRejected}
          />
        )}

        {activeTab === 'CHECKOUT' && (
          <HandoverCheckoutTab
            assessmentCompleted={assessmentCompleted}
            completedActivitiesCount={completedActivitiesCount}
            totalActivitiesCount={activities.length}
            submitting={submittingCheckout}
            paymentMethod={paymentMethod}
            bookingAmount={bookingAmount}
            bookingCode={bookingCode}
            bookingId={bookingId}
            onPayCommissionNow={onPayCommissionNow}
            onSubmitCheckOut={handleSubmitCheckOut}
          />
        )}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

function extensionStatusLabel(status: ExtensionHistoryStatus): string {
  switch (status) {
    case 'CONFIRMED':
      return 'Đã xác nhận';
    case 'AWAITING_PAYMENT':
      return 'Chờ thanh toán';
    case 'AWAITING_NURSE':
      return 'Chờ phản hồi';
    case 'DECLINED':
      return 'Đã từ chối';
    case 'EXPIRED':
      return 'Hết hạn';
  }
}

function openMoreMenu({
  onDispute,
  onSimulateExtension,
}: {
  onDispute?: () => void;
  onSimulateExtension?: () => void;
}) {
  const actions: Array<{ label: string; onPress: () => void }> = [];
  if (onDispute) {
    actions.push({ label: 'Khiếu nại ca trực', onPress: onDispute });
  }
  if (onSimulateExtension) {
    actions.push({ label: '[DEV] Mô phỏng gia hạn 1 giờ', onPress: onSimulateExtension });
  }
  if (actions.length === 0) return;

  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [...actions.map((a) => a.label), 'Hủy'],
        cancelButtonIndex: actions.length,
        title: 'Tùy chọn ca trực',
      },
      (index) => {
        if (index < actions.length) {
          actions[index].onPress();
        }
      }
    );
    return;
  }
  Alert.alert('Tùy chọn ca trực', undefined, [
    ...actions.map((a) => ({ text: a.label, onPress: a.onPress })),
    { text: 'Hủy', style: 'cancel' },
  ]);
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: tokens.colors.canvas,
  },
  topHeader: {
    backgroundColor: tokens.colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
    paddingTop: 10,
    paddingHorizontal: 16,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: tokens.radii.sm,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerContextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 10,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  moreBtn: {
    width: 40,
    height: 40,
    borderRadius: tokens.radii.sm,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    backgroundColor: tokens.colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: tokens.radii.sm,
    borderWidth: 1,
    borderColor: tokens.colors.brandJade,
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  chatBtnText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  chatUnreadBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: tokens.colors.alertCrimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatUnreadText: {
    fontSize: tokens.type.micro,
    fontWeight: '700',
    color: tokens.colors.paper,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerPatient: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  headerPatientLg: {
    fontSize: tokens.type.title,
  },
  liveMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: tokens.colors.brandJade,
  },
  liveMetaText: {
    fontSize: tokens.type.caption,
    fontWeight: '600',
    color: tokens.colors.brandJadeDark,
  },
  liveMetaTextLg: {
    fontSize: tokens.type.body,
  },
  headerService: {
    flex: 1,
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
  },
  headerServiceLg: {
    fontSize: tokens.type.body,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 10,
  },
  offlineBannerOffline: {
    backgroundColor: tokens.colors.alertCrimsonSoft,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimsonBorder,
  },
  offlineBannerSyncing: {
    backgroundColor: tokens.colors.accentOchreSoft,
    borderWidth: 1,
    borderColor: tokens.colors.accentOchreBorder,
  },
  offlineText: {
    fontSize: tokens.type.caption,
    fontWeight: '600',
    color: tokens.colors.alertCrimsonDark,
    flex: 1,
  },
  syncNowBtn: {
    backgroundColor: tokens.colors.brandJade,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  syncNowText: {
    color: '#FFFFFF',
    fontSize: tokens.type.caption,
    fontWeight: '700',
  },
  tabBar: {
    flexDirection: 'row',
    gap: 4,
  },
  tabItem: {
    flex: 1,
    minHeight: tokens.spacing.touchTargetMin,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    flexDirection: 'row',
    gap: 4,
  },
  tabItemActive: {
    borderBottomColor: tokens.colors.brandJade,
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  tabLabel: {
    fontSize: tokens.type.caption,
    fontWeight: '600',
    color: tokens.colors.inkSecondary,
  },
  tabLabelActive: {
    color: tokens.colors.brandJadeDark,
    fontWeight: '700',
  },
  pendingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: tokens.colors.accentOchre,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  extensionBanner: {
    backgroundColor: tokens.colors.accentOchreSoft,
    borderWidth: 1,
    borderColor: tokens.colors.accentOchreBorder,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  extensionTitle: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
    marginBottom: 3,
  },
  extensionSub: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginBottom: 10,
  },
  extensionActions: {
    flexDirection: 'row',
    gap: 10,
  },
  extDeclineBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extDeclineText: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkSecondary,
  },
  extAcceptBtn: {
    flex: 2,
    height: 42,
    borderRadius: 10,
    backgroundColor: tokens.colors.accentOchre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extAcceptText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  extHistoryCard: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  extHistoryHeading: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  extHistoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.borderHairline,
  },
  extHistoryHours: {
    fontSize: tokens.type.caption,
    fontWeight: '600',
    color: tokens.colors.inkPrimary,
  },
  extHistoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  extHistoryBadgeText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
});
