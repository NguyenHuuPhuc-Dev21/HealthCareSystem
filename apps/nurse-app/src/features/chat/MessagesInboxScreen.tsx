import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ArrowLeft, MessageSquare } from 'lucide-react-native';
import { tokens } from '../../styles/tokens';
import { usePreferences } from '../../lib/PreferencesContext';
import { getConversations, type ConversationSummary } from './chat.api';

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Hộp thư Tin nhắn điều dưỡng (GET /api/v1/conversations).
 */
export const MessagesInboxScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { largeFont } = usePreferences();
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError(null);
    const res = await getConversations();
    if (res.success && res.data) {
      setItems(res.data.items);
    } else {
      setError(res.error?.message || 'Không tải được danh sách tin nhắn.');
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load]),
  );

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={22} color={tokens.colors.inkPrimary} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={[styles.title, largeFont && styles.titleLarge]}>Tin nhắn</Text>
          <Text style={[styles.subtitle, largeFont && styles.subtitleLarge]}>
            Trao đổi ẩn danh với gia đình theo từng ca trực
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={tokens.colors.brandJade} />
          <Text style={styles.muted}>Đang tải tin nhắn...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => void load(false)}>
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.bookingId}
          contentContainerStyle={items.length === 0 ? styles.emptyContainer : styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={tokens.colors.brandJade}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <MessageSquare size={32} color={tokens.colors.inkMuted} />
              <Text style={styles.emptyTitle}>Chưa có cuộc trò chuyện nào</Text>
              <Text style={styles.muted}>
                Cuộc trò chuyện sẽ tự động mở khi bạn nhận ca trực mới.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, item.unreadCount > 0 && styles.cardUnread]}
              activeOpacity={0.75}
              onPress={() =>
                navigation.navigate('Chat', {
                  bookingId: item.bookingId,
                  bookingCode: item.bookingCode,
                })
              }
            >
              <View style={styles.cardTop}>
                <Text style={styles.counterpart} numberOfLines={1}>
                  {item.counterpartName}
                </Text>
                {item.lastMessage && (
                  <Text style={styles.timeText}>{formatShortTime(item.lastMessage.createdAt)}</Text>
                )}
              </View>
              <Text style={styles.metaText} numberOfLines={1}>
                {item.bookingCode} · {item.serviceName} · {item.patientName}
                {!item.isOpen ? ' · Đã đóng' : ''}
              </Text>
              <View style={styles.cardBottom}>
                <Text style={styles.previewText} numberOfLines={1}>
                  {item.lastMessage
                    ? `${item.lastMessage.fromMe ? 'Bạn: ' : ''}${item.lastMessage.preview}`
                    : 'Chưa có tin nhắn — chạm để bắt đầu'}
                </Text>
                {item.unreadCount > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {item.unreadCount > 99 ? '99+' : item.unreadCount}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: tokens.colors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: tokens.colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  backBtn: {
    width: 44,
    height: 44,
    marginLeft: -8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: tokens.type.title,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  titleLarge: {
    fontSize: tokens.type.headline,
  },
  subtitle: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
  },
  subtitleLarge: {
    fontSize: tokens.type.body,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  muted: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    textAlign: 'center',
  },
  errorText: {
    fontSize: tokens.type.body,
    color: tokens.colors.alertCrimson,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: tokens.colors.brandJade,
  },
  retryBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.onAccent,
  },
  listContent: {
    padding: 16,
    gap: 10,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  emptyBox: {
    alignItems: 'center',
    gap: 8,
    padding: 24,
    borderRadius: 14,
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  emptyTitle: {
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  card: {
    backgroundColor: tokens.colors.paper,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    gap: 4,
  },
  cardUnread: {
    borderColor: tokens.colors.brandJade,
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  counterpart: {
    flex: 1,
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  timeText: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkMuted,
  },
  metaText: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  previewText: {
    flex: 1,
    fontSize: tokens.type.body,
    color: tokens.colors.inkMuted,
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: tokens.colors.alertCrimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: tokens.type.micro,
    fontWeight: '800',
    color: tokens.colors.onAccent,
  },
});
