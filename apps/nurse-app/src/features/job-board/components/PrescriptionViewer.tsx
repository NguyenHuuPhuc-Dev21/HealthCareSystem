import React, { useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Calendar, FileCheck2, X, ZoomIn, ZoomOut } from 'lucide-react-native';
import { tokens } from '../../../styles/tokens';

export interface PrescriptionViewerProps {
  visible: boolean;
  imageUrl?: string;
  fileName?: string;
  prescribedDate?: string;
  expiryDays?: number;
  onClose: () => void;
}

export const PrescriptionViewer: React.FC<PrescriptionViewerProps> = ({
  visible,
  imageUrl,
  fileName,
  prescribedDate,
  expiryDays,
  onClose,
}) => {
  const [scale, setScale] = useState<number>(1);
  const [imageLoading, setImageLoading] = useState<boolean>(true);

  const toggleZoom = () => {
    setScale((prev) => (prev === 1 ? 2 : prev === 2 ? 3 : 1));
  };

  // Không thay ảnh y lệnh thiếu bằng ảnh minh hoạ: điều dưỡng có thể tưởng đó là đơn thuốc thật.

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <View style={styles.titleArea}>
            <FileCheck2 size={20} color={tokens.colors.brandJade} />
            <Text style={styles.titleText}>Y lệnh / Đơn thuốc gốc</Text>
          </View>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Đóng xem đơn thuốc"
          >
            <X size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Metadata info */}
        <View style={styles.metaBox}>
          <Text style={styles.fileName}>{fileName || 'Ảnh y lệnh người nhà tải lên'}</Text>
          <View style={styles.metaRow}>
            <Calendar size={14} color={tokens.colors.inkSecondary} />
            <Text style={styles.metaText}>
              {prescribedDate ? `Ngày kê: ${prescribedDate}` : 'Chưa có ngày kê đơn'}
              {expiryDays ? ` · Còn hạn: ${expiryDays} ngày` : ''}
            </Text>
          </View>
        </View>

        {/* Image Viewer Area */}
        <View style={styles.imageContainer}>
          <ScrollView
            maximumZoomScale={3}
            minimumZoomScale={1}
            contentContainerStyle={styles.scrollContent}
            centerContent
          >
            {imageUrl ? (
            <Image
              source={{ uri: imageUrl }}
              style={[
                styles.image,
                { transform: [{ scale }] },
              ]}
              resizeMode="contain"
              onLoadStart={() => setImageLoading(true)}
              onLoadEnd={() => setImageLoading(false)}
            />
            ) : (
              <View style={styles.missingBox} accessibilityRole="alert">
                <Text style={styles.missingTitle}>Chưa xem được ảnh y lệnh</Text>
                <Text style={styles.missingText}>
                  Hệ thống chưa cung cấp ảnh y lệnh cho ca này. Hãy đối chiếu y lệnh giấy bản gốc tại nhà người bệnh trước khi
                  thực hiện; không làm thủ thuật xâm lấn khi không có y lệnh hợp lệ.
                </Text>
              </View>
            )}
            {imageUrl && imageLoading && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color={tokens.colors.brandJade} />
                <Text style={styles.loadingText}>Đang tải ảnh y lệnh...</Text>
              </View>
            )}
          </ScrollView>

          {/* Floating Zoom Control */}
          <TouchableOpacity
            style={styles.zoomFab}
            onPress={toggleZoom}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Phóng to hoặc thu nhỏ ảnh"
          >
            {scale > 1 ? (
              <ZoomOut size={22} color="#FFFFFF" />
            ) : (
              <ZoomIn size={22} color="#FFFFFF" />
            )}
            <Text style={styles.zoomFabText}>{scale}x</Text>
          </TouchableOpacity>
        </View>

        {/* Bottom bar */}
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.bottomCloseButton}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Text style={styles.bottomCloseText}>Đóng</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  missingBox: {
    margin: 24,
    padding: 20,
    borderRadius: tokens.radii.md,
    backgroundColor: tokens.colors.accentOchreSoft,
    borderWidth: 1,
    borderColor: tokens.colors.accentOchreBorder,
    gap: 8,
  },
  missingTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  missingText: {
    fontSize: tokens.type.body,
    lineHeight: 22,
    color: tokens.colors.inkPrimary,
  },
  container: {
    flex: 1,
    backgroundColor: tokens.colors.inkPrimary,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: tokens.colors.inkPrimary,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.inkPrimary,
  },
  titleArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titleText: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.subtle,
  },
  closeButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: tokens.colors.inkPrimary,
  },
  metaBox: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: tokens.colors.inkPrimary,
  },
  fileName: {
    fontSize: tokens.type.body,
    fontWeight: '600',
    color: tokens.colors.borderHairline,
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: tokens.type.caption,
    color: tokens.colors.borderStrong,
  },
  imageContainer: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#020617',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: 360,
    height: 480,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  loadingText: {
    marginTop: 10,
    fontSize: tokens.type.body,
    color: tokens.colors.subtle,
  },
  zoomFab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: tokens.colors.brandJade,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  zoomFabText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  bottomBar: {
    padding: 16,
    backgroundColor: tokens.colors.inkPrimary,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.inkPrimary,
  },
  bottomCloseButton: {
    height: 52,
    borderRadius: 12,
    backgroundColor: tokens.colors.inkPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomCloseText: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
