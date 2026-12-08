import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MapPinOff, RefreshCw, Settings } from 'lucide-react-native';
import { RESULTS } from 'react-native-permissions';
import {
  getLastPosition,
  requestLocationNow,
  startLiveLocation,
  subscribeLiveLocation,
  subscribeLocationError,
  type LocationErrorKind,
} from '../lib/location';
import { checkLocationPermission, openAppSettings } from '../lib/hardware-providers';
import { tokens } from '../styles/tokens';

/**
 * Nhắc điều dưỡng bật định vị. Vị trí do lib/location.ts gửi lên (PUT /nurse/location) khi app mở;
 * nếu quyền vị trí bị chặn hoặc máy tắt GPS thì điều dưỡng sẽ không thấy ca trong bán kính 10 km,
 * không nhận được ca gấp qua Radar và không hiện khi khách tìm.
 */
export const LocationBanner: React.FC = () => {
  const [problem, setProblem] = useState<LocationErrorKind>(null);
  const [retrying, setRetrying] = useState(false);

  const inspectPermission = useCallback(async () => {
    if (getLastPosition()) {
      setProblem(null);
      return;
    }
    const status = await checkLocationPermission();
    if (status === RESULTS.DENIED || status === RESULTS.BLOCKED) {
      setProblem('denied');
    }
  }, []);

  useEffect(() => {
    let alive = true;

    const unsubPos = subscribeLiveLocation(() => {
      if (alive) setProblem(null);
    });

    const unsubErr = subscribeLocationError((err) => {
      if (alive) setProblem(err);
    });

    void inspectPermission();

    return () => {
      alive = false;
      unsubPos();
      unsubErr();
    };
  }, [inspectPermission]);

  const handleRetry = useCallback(async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      const pos = await requestLocationNow();
      if (pos) {
        setProblem(null);
        startLiveLocation();
      }
    } finally {
      setRetrying(false);
    }
  }, [retrying]);

  if (!problem) return null;

  const detailMessage =
    problem === 'denied'
      ? 'Bạn đã chặn quyền vị trí. Vui lòng mở Cài đặt để cho phép truy cập vị trí rồi bấm "Thử lại".'
      : problem === 'unsupported'
        ? 'Thiết bị này chưa hỗ trợ định vị GPS.'
        : 'Chưa lấy được vị trí — kiểm tra đã bật định vị (GPS / Location) trên máy chưa.';

  return (
    <View
      style={styles.banner}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <View style={styles.headerRow}>
        <MapPinOff size={20} color={tokens.colors.accentOchreDark} />
        <Text style={styles.title}>Chưa bật định vị GPS</Text>
      </View>

      <Text style={styles.message}>
        Hệ thống chưa có vị trí của bạn — Bảng việc chỉ hiện ca trong bán kính 10 km quanh bạn, nên
        bạn sẽ không thấy ca nào, không nhận được ca gấp và không hiện khi khách tìm điều dưỡng.{' '}
        {detailMessage}
      </Text>

      {problem !== 'unsupported' && (
        <View style={styles.actions}>
          {problem === 'denied' && (
            <TouchableOpacity
              style={styles.settingsBtn}
              onPress={() => void openAppSettings()}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Mở Cài đặt quyền vị trí"
            >
              <Settings size={16} color={tokens.colors.accentOchreDark} />
              <Text style={styles.settingsBtnText}>Mở Cài đặt</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => void handleRetry()}
            disabled={retrying}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Thử lấy vị trí lại"
          >
            <RefreshCw size={16} color={tokens.colors.onAccent} />
            <Text style={styles.retryBtnText}>
              {retrying ? 'Đang kiểm tra...' : 'Thử lại'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    backgroundColor: tokens.colors.accentOchreSoft,
    borderWidth: 1,
    borderColor: tokens.colors.accentOchreBorder,
    borderRadius: tokens.radii.md,
    padding: 14,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  title: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.accentOchreDark,
  },
  message: {
    fontSize: tokens.type.caption,
    fontWeight: '600',
    color: tokens.colors.accentOchreDark,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  settingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.accentOchreDark,
  },
  settingsBtnText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.accentOchreDark,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.accentOchreDark,
  },
  retryBtnText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.onAccent,
  },
});
