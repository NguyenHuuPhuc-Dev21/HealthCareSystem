import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Info } from 'lucide-react-native';
import { tokens } from '../styles/tokens';

/**
 * Toast không chặn thao tác — dùng cho phản hồi THÀNH CÔNG (đã lưu, đã đồng bộ…).
 * Lỗi cần người dùng quyết định, cảnh báo an toàn và SOS vẫn dùng Alert.alert.
 *
 *   showToast('Đã lưu chỉ số sinh tồn');
 *   showToast('Đang ngoại tuyến — sẽ gửi khi có mạng', { kind: 'info' });
 */
export type ToastKind = 'success' | 'info';
interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

type Listener = (t: ToastItem) => void;
const listeners = new Set<Listener>();
let seq = 0;

export function showToast(message: string, opts: { kind?: ToastKind } = {}): void {
  const item = { id: ++seq, message, kind: opts.kind ?? 'success' };
  // Đọc to cho người dùng trình đọc màn hình, vì toast không nhận focus.
  AccessibilityInfo.announceForAccessibility?.(message);
  listeners.forEach((l) => l(item));
}

const VISIBLE_MS = 3200;

export const ToastHost: React.FC = () => {
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState<ToastItem | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onToast: Listener = (t) => {
      if (timer.current) clearTimeout(timer.current);
      setItem(t);
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() =>
          setItem((cur) => (cur?.id === t.id ? null : cur))
        );
      }, VISIBLE_MS);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [opacity]);

  if (!item) return null;
  const isInfo = item.kind === 'info';
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.wrap, { bottom: insets.bottom + 88, opacity }]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.toast, isInfo && styles.toastInfo]}>
        {isInfo ? (
          <Info size={20} color={tokens.colors.onAccent} />
        ) : (
          <CheckCircle2 size={20} color={tokens.colors.onAccent} />
        )}
        <Text style={styles.text}>{item.message}</Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 520,
    minHeight: tokens.spacing.touchTargetMin,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: tokens.radii.md,
    backgroundColor: tokens.colors.inkPrimary,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  toastInfo: {
    backgroundColor: tokens.colors.info,
  },
  text: {
    flexShrink: 1,
    color: tokens.colors.onAccent,
    fontSize: tokens.type.body,
    fontWeight: '600',
    lineHeight: 21,
  },
});
