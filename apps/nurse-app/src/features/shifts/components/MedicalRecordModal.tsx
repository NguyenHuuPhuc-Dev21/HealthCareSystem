import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertTriangle, FileText, Lock, ShieldCheck, X } from 'lucide-react-native';
import { mobilityLabel } from '../../../lib/clinical-labels';
import { tokens } from '../../../styles/tokens';
import {
  getBookingMedicalRecord,
  type MedicalRecordView,
  type RecordAccessBasis,
} from '../medical-record.api';

interface MedicalRecordModalProps {
  bookingId: string;
  bookingCode?: string;
  visible: boolean;
  onClose: () => void;
}

function accessBasisLabel(basis: RecordAccessBasis): string {
  if (basis === 'ACTIVE_BOOKING') return 'Ca đang hiệu lực';
  if (basis === 'POST_CHECKOUT_WINDOW') return 'Cửa sổ đối soát 12h sau kết ca';
  return 'Gia hạn truy cập bởi Quản trị viên';
}

export const MedicalRecordModal: React.FC<MedicalRecordModalProps> = ({
  bookingId,
  bookingCode,
  visible,
  onClose,
}) => {
  const [record, setRecord] = useState<MedicalRecordView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !bookingId) return;
    let alive = true;
    setLoading(true);
    setError(null);

    getBookingMedicalRecord(bookingId)
      .then((res) => {
        if (!alive) return;
        if (res.success && res.data) {
          setRecord(res.data);
        } else {
          setRecord(null);
          setError(
            res.error?.message ||
              'Không thể truy cập hồ sơ bệnh án (có thể đã quá cửa sổ 12 giờ sau khi kết ca).',
          );
        }
      })
      .catch(() => {
        if (alive) setError('Lỗi kết nối khi tải hồ sơ bệnh án.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [visible, bookingId]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>
                Hồ sơ bệnh án {bookingCode ? `· ${bookingCode}` : ''}
              </Text>
              <Text style={styles.subtitle}>
                Mọi lượt xem đều được ghi nhận nhật ký kiểm toán theo Luật BVDLCN.
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng hồ sơ bệnh án"
            >
              <X size={20} color={tokens.colors.inkPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {loading ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color={tokens.colors.brandJade} />
                <Text style={styles.muted}>Đang xác thực quyền truy cập...</Text>
              </View>
            ) : error ? (
              <View style={styles.errorBox}>
                <Lock size={18} color={tokens.colors.alertCrimson} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : record ? (
              <>
                <View style={styles.accessBanner}>
                  <ShieldCheck size={17} color={tokens.colors.brandJade} />
                  <Text style={styles.accessText}>
                    {accessBasisLabel(record.access.basis)}
                    {record.access.accessUntil ? ` · Hạn: ${record.access.accessUntil}` : ''}
                  </Text>
                </View>

                {record.patient.isInfectious && (
                  <View style={styles.warnBanner}>
                    <AlertTriangle size={17} color={tokens.colors.accentOchre} />
                    <Text style={styles.warnText}>
                      Lưu ý kiểm soát nhiễm khuẩn: người bệnh có ghi nhận bệnh lý truyền nhiễm.
                    </Text>
                  </View>
                )}

                <View style={styles.card}>
                  <Text style={styles.label}>Họ tên người bệnh</Text>
                  <Text style={styles.value}>{record.patient.fullName}</Text>

                  <Text style={styles.label}>Vận động / Cân nặng</Text>
                  <Text style={styles.value}>
                    {mobilityLabel(record.patient.mobilityStatus)}
                    {record.patient.weightKg ? ` · ${record.patient.weightKg} kg` : ''}
                  </Text>

                  <Text style={styles.label}>Tiền sử bệnh lý</Text>
                  <Text style={styles.value}>
                    {record.patient.medicalHistory || 'Gia đình chưa ghi chú tiền sử bệnh lý.'}
                  </Text>
                </View>

                {record.prescription && (
                  <View style={styles.card}>
                    <View style={styles.rxHeader}>
                      <FileText size={16} color={tokens.colors.brandJade} />
                      <Text style={styles.rxTitle}>Ảnh y lệnh / Đơn thuốc</Text>
                    </View>
                    <Image
                      source={{ uri: record.prescription.imageUrl }}
                      style={styles.rxImage}
                      resizeMode="contain"
                    />
                  </View>
                )}
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 42, 36, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    backgroundColor: tokens.colors.canvas,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    padding: 16,
    backgroundColor: tokens.colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: tokens.type.title,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  subtitle: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 16,
    gap: 12,
  },
  center: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 10,
  },
  muted: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimsonBorder,
  },
  errorText: {
    flex: 1,
    fontSize: tokens.type.body,
    color: tokens.colors.alertCrimson,
    fontWeight: '600',
  },
  accessBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  accessText: {
    flex: 1,
    fontSize: tokens.type.caption,
    color: tokens.colors.brandJadeDark,
    fontWeight: '600',
  },
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: tokens.colors.accentOchreSoft,
  },
  warnText: {
    flex: 1,
    fontSize: tokens.type.caption,
    color: tokens.colors.accentOchreDark,
    fontWeight: '600',
  },
  card: {
    backgroundColor: tokens.colors.paper,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    gap: 4,
  },
  label: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkMuted,
    marginTop: 6,
  },
  value: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkPrimary,
    fontWeight: '600',
  },
  rxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  rxTitle: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  rxImage: {
    width: '100%',
    height: 260,
    borderRadius: 10,
    backgroundColor: tokens.colors.subtle,
  },
});
