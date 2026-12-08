import React, { useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
  StyleProp,
  ActivityIndicator,
  Vibration,
} from 'react-native';
import { tokens } from '../../styles/tokens';
import { submitSosIncidentReport, triggerSos, type SosResult } from './sos.api';
import type { DeviceGeoCoords } from '../../lib/hardware-providers';

export interface SosButtonProps {
  bookingId: string;
  patientLatitude: number;
  patientLongitude: number;
  onRequestCurrentPosition?: () => Promise<DeviceGeoCoords>;
  getLatestVitals?: () => Record<string, unknown> | undefined;
  style?: StyleProp<ViewStyle>;
  variant?: 'compact' | 'full';
  onSosTriggered?: (result: SosResult) => void;
}

/**
 * Global zero-latency SOS button.
 * CRITICAL SAFETY REQUIREMENT:
 * 1. Calls Linking.openURL('tel:115') FIRST immediately, ensuring dialer opens with 0ms network latency even if offline.
 * 2. Asynchronously dispatches POST /bookings/:id/sos to server, falling back to offline-queue if network is down.
 */
export const SosButton: React.FC<SosButtonProps> = ({
  bookingId,
  patientLatitude,
  patientLongitude,
  onRequestCurrentPosition,
  getLatestVitals,
  style,
  variant = 'compact',
  onSosTriggered,
}) => {
  const [sending, setSending] = useState(false);
  const [sosAlertId, setSosAlertId] = useState<string | null>(null);
  const [reportVisible, setReportVisible] = useState(false);
  const [reportNote, setReportNote] = useState('');
  const [called115, setCalled115] = useState(true);
  const [hospital, setHospital] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const handleSubmitReport = async () => {
    if (!sosAlertId || reportBusy) return;
    if (reportNote.trim().length < 5) {
      Alert.alert('Thiếu nội dung', 'Vui lòng mô tả diễn biến sự cố tối thiểu 5 ký tự.');
      return;
    }
    setReportBusy(true);
    const res = await submitSosIncidentReport(sosAlertId, {
      note: reportNote,
      called115,
      hospital: hospital || null,
    });
    setReportBusy(false);
    if (res.success) {
      setReportVisible(false);
      setReportNote('');
      setHospital('');
      Alert.alert('Đã gửi báo cáo SOS', 'Báo cáo sự cố đã được gửi tới điều phối viên CareNest.');
    } else {
      Alert.alert('Không gửi được', res.error?.message || 'Vui lòng thử lại.');
    }
  };

  const executeSosSequence = async () => {
    // 1. FIRST ACTION: Dial 115 with zero network latency
    try {
      await Linking.openURL('tel:115');
    } catch {
      // In emulator or environments without telephony, openURL may fail
    }

    // 2. SECOND ACTION: Asynchronously obtain GPS and dispatch SOS to backend/queue
    setSending(true);
    let lat = patientLatitude;
    let lng = patientLongitude;

    if (onRequestCurrentPosition) {
      try {
        const coords = await onRequestCurrentPosition();
        lat = coords.latitude;
        lng = coords.longitude;
      } catch {
        // Fallback to shift patient coordinates if hardware GPS unavailable
      }
    }

    const currentVitals = getLatestVitals ? getLatestVitals() : undefined;

    try {
      const res = await triggerSos({
        bookingId,
        latitude: lat,
        longitude: lng,
        currentVitals,
      });

      setSending(false);
      onSosTriggered?.(res);

      if (res.isOfflineQueued) {
        Alert.alert(
          'Đã mở 115 & Lưu hàng đợi SOS',
          'Đã kích hoạt cuộc gọi 115. Do thiết bị đang ngoại tuyến, dữ liệu GPS và sinh tồn đã lưu vào hàng đợi và sẽ tự động gửi tới điều phối viên ngay khi có mạng.'
        );
      } else if (res.success) {
        const alertId = res.data?.emergency_id || null;
        setSosAlertId(alertId);
        Alert.alert(
          'Đã phát tín hiệu SOS',
          'Tọa độ GPS và chỉ số sinh tồn mới nhất đã được gửi tới điều phối viên và gia đình người bệnh.',
          alertId
            ? [
                { text: 'Đóng', style: 'cancel' },
                { text: 'Gửi báo cáo sự cố', onPress: () => setReportVisible(true) },
              ]
            : undefined
        );
      } else {
        Alert.alert('Chưa kết nối máy chủ', res.error?.message || 'Đã lưu yêu cầu vào thiết bị.');
      }
    } catch {
      setSending(false);
      Alert.alert(
        'Lưu ý ngoại tuyến',
        'Đã mở cuộc gọi 115. Dữ liệu cảnh báo tọa độ sẽ được gửi lại khi thiết bị có kết nối mạng.'
      );
    }
  };

  const handlePress = () => {
    Alert.alert(
      'Gọi cấp cứu SOS 115',
      'Ứng dụng sẽ mở ngay trình gọi 115 và đồng thời gửi tọa độ GPS cùng chỉ số sinh tồn tới điều phối viên và gia đình.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Gọi 115 ngay',
          style: 'destructive',
          onPress: () => {
            // Rung ngắn để xác nhận đã kích hoạt SOS mà không cần nhìn màn hình.
            Vibration.vibrate(120);
            void executeSosSequence();
          },
        },
      ]
    );
  };

  return (
    <>
      <TouchableOpacity
        style={[
          variant === 'full' ? styles.fullButton : styles.compactButton,
          sending && styles.buttonDisabled,
          style,
        ]}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel="Gọi cấp cứu khẩn cấp SOS 115"
        accessibilityHint="Mở ngay màn hình quay số 115 và phát cảnh báo định vị tới hệ thống"
        disabled={sending}
      >
        {sending ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <Text style={variant === 'full' ? styles.fullButtonText : styles.compactButtonText}>
            SOS 115
          </Text>
        )}
      </TouchableOpacity>

      <Modal
        visible={reportVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setReportVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Báo cáo diễn biến sau SOS</Text>
            <TextInput
              style={styles.modalTextarea}
              multiline
              numberOfLines={4}
              value={reportNote}
              onChangeText={setReportNote}
              placeholder="Mô tả tình trạng bệnh nhân, xử trí ban đầu..."
              placeholderTextColor={tokens.colors.inkMuted}
            />
            <TextInput
              style={styles.modalInput}
              value={hospital}
              onChangeText={setHospital}
              placeholder="Tên bệnh viện tiếp nhận (nếu chuyển viện)"
              placeholderTextColor={tokens.colors.inkMuted}
            />
            <View style={styles.modalSwitchRow}>
              <Text style={styles.modalSwitchLabel}>Đã gọi cấp cứu 115</Text>
              <Switch
                value={called115}
                onValueChange={setCalled115}
                trackColor={{ false: tokens.colors.borderHairline, true: tokens.colors.brandJade }}
              />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setReportVisible(false)}
              >
                <Text style={styles.modalCancelText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, reportBusy && styles.buttonDisabled]}
                disabled={reportBusy}
                onPress={() => void handleSubmitReport()}
              >
                <Text style={styles.modalSubmitText}>
                  {reportBusy ? 'Đang gửi...' : 'Gửi báo cáo'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  compactButton: {
    backgroundColor: tokens.colors.alertCrimson,
    paddingHorizontal: 16,
    height: tokens.spacing.touchTargetMin,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 90,
  },
  compactButtonText: {
    color: '#FFFFFF',
    fontSize: tokens.type.body,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  fullButton: {
    backgroundColor: tokens.colors.alertCrimson,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  fullButtonText: {
    color: '#FFFFFF',
    fontSize: tokens.type.bodyLg,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 42, 36, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: tokens.colors.paper,
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: tokens.type.title,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  modalTextarea: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 10,
    padding: 12,
    textAlignVertical: 'top',
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
  },
  modalInput: {
    height: 44,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
  },
  modalSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalSwitchLabel: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkPrimary,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  modalCancelText: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.inkSecondary,
  },
  modalSubmitBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: tokens.colors.brandJade,
  },
  modalSubmitText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.onAccent,
  },
});
