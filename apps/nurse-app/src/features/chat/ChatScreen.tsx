import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, Mic, MicOff, Phone, PhoneOff, ShieldCheck } from 'lucide-react-native';
import { setActiveChatTarget } from '../../lib/push';
import type { ActiveStackParamList } from '../../navigation/types';
import { tokens } from '../../styles/tokens';
import type { CallErrorEvent, CallSignalEvent } from './chat.api';
import { CHAT_LABELS } from './chat-labels';
import { Composer } from './components/Composer';
import { MessageBubble } from './components/MessageBubble';
import { useConversation, type OptimisticChatMessage } from './useConversation';
import { useVoiceCall } from './useVoiceCall';

type ChatNavProps = Partial<NativeStackScreenProps<ActiveStackParamList, 'Chat'>>;

export interface ChatScreenProps extends ChatNavProps {
  bookingId?: string;
  bookingCode?: string;
  onBack?: () => void;
}

export const ChatScreen: React.FC<ChatScreenProps> = ({
  route,
  navigation,
  bookingId: propBookingId,
  bookingCode: propBookingCode,
  onBack,
}) => {
  const bookingId = route?.params?.bookingId || propBookingId || '';
  const bookingCode = route?.params?.bookingCode || propBookingCode;

  const signalHandlerRef = useRef<(s: CallSignalEvent) => void>(() => {});
  const callErrorHandlerRef = useRef<(e: CallErrorEvent) => void>(() => {});

  const {
    conversation,
    invertedMessages,
    loading,
    error,
    send,
    sendImage,
    sendCallSignal,
    retry,
    reload,
  } = useConversation(bookingId, true, {
    onCallSignal: (s) => signalHandlerRef.current(s),
    onCallError: (e) => callErrorHandlerRef.current(e),
  });

  const voiceCall = useVoiceCall({
    bookingId,
    sendSignal: sendCallSignal,
    onCallLogged: () => {
      void reload();
    },
  });
  signalHandlerRef.current = voiceCall.handleSignal;
  callErrorHandlerRef.current = voiceCall.handleCallError;

  // Suppress NEW_MESSAGE push notifications while viewing this exact conversation
  useEffect(() => {
    if (!bookingId && !conversation?.id) return;
    setActiveChatTarget({
      bookingId: bookingId || undefined,
      conversationId: conversation?.id,
    });
    return () => {
      setActiveChatTarget(null);
    };
  }, [bookingId, conversation?.id]);

  const handleGoBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    navigation?.goBack();
  };

  const counterpartName =
    conversation?.counterpartName || CHAT_LABELS.screenTitleFallback;
  const counterpartPhone =
    conversation?.counterpartPhoneMasked || CHAT_LABELS.maskedPhoneFallback;
  const isOpen = conversation?.isOpen ?? false;
  const displayBookingCode = conversation?.bookingCode || bookingCode;

  const renderMessage = ({ item }: { item: OptimisticChatMessage }) => (
    <MessageBubble message={item} onRetry={retry} />
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
      >
        {/* Header: Back + Counterpart Name + Masked Phone (No direct call button) */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={handleGoBack}
            accessibilityRole="button"
            accessibilityLabel={CHAT_LABELS.backAccessibility}
          >
            <ArrowLeft size={22} color={tokens.colors.inkPrimary} />
          </TouchableOpacity>

          <View style={styles.headerMeta}>
            <View style={styles.titleRow}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {counterpartName}
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  isOpen ? styles.statusBadgeOpen : styles.statusBadgeClosed,
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    isOpen ? styles.statusTextOpen : styles.statusTextClosed,
                  ]}
                >
                  {isOpen ? CHAT_LABELS.statusOpen : CHAT_LABELS.statusClosed}
                </Text>
              </View>
            </View>
            <Text style={styles.headerSub} numberOfLines={1}>
              {displayBookingCode ? `${displayBookingCode} · ` : ''}
              {counterpartPhone}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.callHeaderBtn, !isOpen && styles.callHeaderBtnDisabled]}
            disabled={!isOpen}
            onPress={() => void voiceCall.startCall()}
            accessibilityRole="button"
            accessibilityLabel="Gọi thoại ẩn danh"
          >
            <Phone size={19} color={isOpen ? tokens.colors.brandJade : tokens.colors.inkMuted} />
          </TouchableOpacity>
        </View>

        {/* Active / Incoming Voice Call Banner */}
        {voiceCall.state !== 'idle' && (
          <View
            style={[
              styles.callBanner,
              voiceCall.state === 'error' && styles.callBannerError,
            ]}
          >
            <View style={styles.callBannerMeta}>
              <Text style={styles.callBannerTitle}>
                {voiceCall.state === 'calling'
                  ? 'Đang gọi thoại ẩn danh...'
                  : voiceCall.state === 'ringing'
                    ? 'Cuộc gọi đến từ gia đình...'
                    : voiceCall.state === 'connecting'
                      ? 'Đang kết nối âm thanh...'
                      : voiceCall.state === 'connected'
                        ? `Đang trò chuyện · ${String(Math.floor(voiceCall.durationSec / 60)).padStart(2, '0')}:${String(voiceCall.durationSec % 60).padStart(2, '0')}`
                        : 'Chưa thể thực hiện cuộc gọi'}
              </Text>
              {voiceCall.errorMessage ? (
                <Text style={styles.callBannerSub}>{voiceCall.errorMessage}</Text>
              ) : null}
            </View>

            <View style={styles.callBannerActions}>
              {voiceCall.state === 'ringing' && (
                <>
                  <TouchableOpacity
                    style={styles.callAcceptBtn}
                    onPress={() => void voiceCall.acceptCall()}
                    accessibilityRole="button"
                    accessibilityLabel="Nhận cuộc gọi"
                  >
                    <Phone size={16} color={tokens.colors.onAccent} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.callHangupBtn}
                    onPress={voiceCall.declineCall}
                    accessibilityRole="button"
                    accessibilityLabel="Từ chối cuộc gọi"
                  >
                    <PhoneOff size={16} color={tokens.colors.onAccent} />
                  </TouchableOpacity>
                </>
              )}

              {(voiceCall.state === 'calling' ||
                voiceCall.state === 'connecting' ||
                voiceCall.state === 'connected') && (
                <>
                  <TouchableOpacity
                    style={styles.callMuteBtn}
                    onPress={voiceCall.toggleMute}
                    accessibilityRole="button"
                    accessibilityLabel={voiceCall.isMuted ? 'Bật micro' : 'Tắt micro'}
                  >
                    {voiceCall.isMuted ? (
                      <MicOff size={16} color={tokens.colors.inkPrimary} />
                    ) : (
                      <Mic size={16} color={tokens.colors.inkPrimary} />
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.callHangupBtn}
                    onPress={voiceCall.endCall}
                    accessibilityRole="button"
                    accessibilityLabel="Kết thúc cuộc gọi"
                  >
                    <PhoneOff size={16} color={tokens.colors.onAccent} />
                  </TouchableOpacity>
                </>
              )}

              {voiceCall.state === 'error' && (
                <TouchableOpacity
                  style={styles.callMuteBtn}
                  onPress={voiceCall.clearError}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng thông báo gọi"
                >
                  <Text style={styles.callDismissText}>Đóng</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Security Notice */}
        <View style={styles.securityNotice}>
          <ShieldCheck
            size={16}
            color={tokens.colors.brandJadeDark}
            style={styles.securityIcon}
          />
          <Text style={styles.securityText}>
            <Text style={styles.securityTitle}>{CHAT_LABELS.securityNoticeTitle} </Text>
            {CHAT_LABELS.securityNoticeBody}
          </Text>
        </View>

        {/* Messages List (Inverted FlatList) */}
        <View style={styles.listWrap}>
          {loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={tokens.colors.brandJade} />
              <Text style={styles.centerText}>{CHAT_LABELS.loadingHistory}</Text>
            </View>
          ) : error ? (
            <View style={styles.centerState}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity style={styles.reloadBtn} onPress={() => void reload()}>
                <Text style={styles.reloadBtnText}>{CHAT_LABELS.retryButton}</Text>
              </TouchableOpacity>
            </View>
          ) : invertedMessages.length === 0 ? (
            <View style={styles.centerState}>
              <Text style={styles.centerText}>{CHAT_LABELS.emptyHistory}</Text>
            </View>
          ) : (
            <FlatList
              data={invertedMessages}
              inverted
              keyExtractor={(item) => item.id}
              renderItem={renderMessage}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
            />
          )}
        </View>

        {/* Composer */}
        <Composer isOpen={isOpen} onSend={send} onSendImage={sendImage} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.colors.paper,
  },
  flex: {
    flex: 1,
    backgroundColor: tokens.colors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: tokens.colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 8,
  },
  backBtn: {
    width: tokens.spacing.touchTargetMin,
    height: tokens.spacing.touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radii.sm,
  },
  headerMeta: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: tokens.type.bodyLg,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  headerSub: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: tokens.radii.pill,
  },
  statusBadgeOpen: {
    backgroundColor: tokens.colors.brandJadeSoft,
  },
  statusBadgeClosed: {
    backgroundColor: tokens.colors.subtle,
  },
  statusText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
  },
  statusTextOpen: {
    color: tokens.colors.brandJadeDark,
  },
  statusTextClosed: {
    color: tokens.colors.inkMuted,
  },
  securityNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: tokens.colors.brandJadeSoft,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  securityIcon: {
    marginTop: 2,
  },
  securityText: {
    flex: 1,
    fontSize: tokens.type.caption,
    lineHeight: 18,
    color: tokens.colors.inkPrimary,
  },
  securityTitle: {
    fontWeight: '700',
    color: tokens.colors.brandJadeDark,
  },
  listWrap: {
    flex: 1,
  },
  listContent: {
    paddingVertical: 12,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 10,
  },
  centerText: {
    fontSize: tokens.type.body,
    color: tokens.colors.inkSecondary,
    textAlign: 'center',
  },
  errorText: {
    fontSize: tokens.type.body,
    color: tokens.colors.alertCrimson,
    textAlign: 'center',
    fontWeight: '600',
  },
  reloadBtn: {
    minHeight: tokens.spacing.touchTargetMin,
    paddingHorizontal: 20,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reloadBtnText: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.paper,
  },
  callHeaderBtn: {
    width: tokens.spacing.touchTargetMin,
    height: tokens.spacing.touchTargetMin,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.brandJadeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callHeaderBtnDisabled: {
    backgroundColor: tokens.colors.subtle,
    opacity: 0.6,
  },
  callBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: tokens.colors.brandJadeSoft,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.borderHairline,
  },
  callBannerError: {
    backgroundColor: tokens.colors.alertCrimsonSoft,
  },
  callBannerMeta: {
    flex: 1,
    gap: 2,
  },
  callBannerTitle: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  callBannerSub: {
    fontSize: tokens.type.caption,
    color: tokens.colors.alertCrimson,
  },
  callBannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  callAcceptBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callMuteBtn: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callHangupBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: tokens.colors.alertCrimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callDismissText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
});
