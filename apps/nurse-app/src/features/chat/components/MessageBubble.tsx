import React, { useState } from 'react';
import {
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertTriangle, Lock, Phone, RefreshCw, X } from 'lucide-react-native';
import { MessageType } from '@healthcare-system/shared';
import { tokens } from '../../../styles/tokens';
import { CHAT_LABELS } from '../chat-labels';
import type { OptimisticChatMessage } from '../useConversation';

export interface MessageBubbleProps {
  message: OptimisticChatMessage;
  onRetry?: (messageId: string) => void;
}

function formatMessageTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  onRetry,
}) => {
  const [previewOpen, setPreviewOpen] = useState(false);

  const isSystem =
    message.senderRole === 'SYSTEM' ||
    message.type === MessageType.SYSTEM_ALERT;

  if (isSystem) {
    return (
      <View style={styles.systemWrap}>
        <View style={styles.systemPill}>
          <Lock
            size={13}
            color={tokens.colors.inkSecondary}
            style={styles.systemIcon}
          />
          <Text style={styles.systemText}>{message.content}</Text>
        </View>
      </View>
    );
  }

  const isMe = message.senderRole === 'NURSE';
  const timeText = formatMessageTime(message.createdAt);

  let deliveryLabel = '';
  if (isMe) {
    if (message.status === 'sending') {
      deliveryLabel = ` · ${CHAT_LABELS.statusSending}`;
    } else if (message.status === 'sent') {
      deliveryLabel = message.readAt
        ? ` · ${CHAT_LABELS.statusRead}`
        : ` · ${CHAT_LABELS.statusSent}`;
    }
  }

  return (
    <View style={[styles.row, isMe ? styles.rowMe : styles.rowThem]}>
      <View
        style={[
          styles.bubble,
          isMe ? styles.bubbleMe : styles.bubbleThem,
          message.flagged ? styles.bubbleFlagged : null,
          message.status === 'error' ? styles.bubbleError : null,
        ]}
      >
        {message.type === MessageType.IMAGE && message.imageUrl ? (
          <>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setPreviewOpen(true)}
              accessibilityRole="imagebutton"
              accessibilityLabel={CHAT_LABELS.imageBubbleAccessibility}
            >
              <Image
                source={{ uri: message.imageUrl }}
                style={styles.imageAttachment}
                resizeMode="cover"
              />
            </TouchableOpacity>
            <Modal
              visible={previewOpen}
              transparent
              animationType="fade"
              onRequestClose={() => setPreviewOpen(false)}
            >
              <View style={styles.previewBackdrop}>
                <TouchableOpacity
                  style={styles.previewCloseBtn}
                  onPress={() => setPreviewOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel={CHAT_LABELS.imageClosePreview}
                >
                  <X size={24} color={tokens.colors.onAccent} />
                </TouchableOpacity>
                <Image
                  source={{ uri: message.imageUrl }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
              </View>
            </Modal>
          </>
        ) : message.type === MessageType.VOICE_CALL_LOG ? (
          <View style={styles.voiceCallRow}>
            <Phone
              size={14}
              color={isMe ? tokens.colors.paper : tokens.colors.inkPrimary}
            />
            <Text style={[styles.content, isMe ? styles.contentMe : styles.contentThem]}>
              {CHAT_LABELS.voiceCallLabel}:{' '}
              {message.content === 'COMPLETED'
                ? CHAT_LABELS.voiceCallCompleted
                : message.content === 'DECLINED'
                ? CHAT_LABELS.voiceCallDeclined
                : CHAT_LABELS.voiceCallMissed}
            </Text>
          </View>
        ) : (
          <Text style={[styles.content, isMe ? styles.contentMe : styles.contentThem]}>
            {message.content}
          </Text>
        )}

        {message.flagged ? (
          <View style={styles.flaggedBanner}>
            <AlertTriangle
              size={14}
              color={tokens.colors.accentOchre}
              style={styles.flaggedIcon}
            />
            <Text style={styles.flaggedText}>{CHAT_LABELS.flaggedWarning}</Text>
          </View>
        ) : null}

        <Text style={[styles.timeText, isMe ? styles.timeMe : styles.timeThem]}>
          {timeText}
          {deliveryLabel}
        </Text>
      </View>

      {isMe && message.status === 'error' ? (
        <View style={styles.errorRow}>
          <Text style={styles.errorLabel}>
            {message.errorMessage || CHAT_LABELS.errorSendFailedLabel}
          </Text>
          {onRetry ? (
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => onRetry(message.id)}
              accessibilityRole="button"
              accessibilityLabel={CHAT_LABELS.retryButton}
            >
              <RefreshCw size={14} color={tokens.colors.alertCrimson} />
              <Text style={styles.retryBtnText}>{CHAT_LABELS.retryButton}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  systemWrap: {
    alignItems: 'center',
    marginVertical: 8,
    paddingHorizontal: 16,
  },
  systemPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: tokens.colors.subtle,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: tokens.radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '92%',
  },
  systemIcon: {
    marginRight: 6,
  },
  systemText: {
    flexShrink: 1,
    fontSize: tokens.type.caption,
    lineHeight: 19,
    color: tokens.colors.inkSecondary,
    textAlign: 'center',
  },
  row: {
    marginVertical: 5,
    paddingHorizontal: 14,
  },
  rowMe: {
    alignItems: 'flex-end',
  },
  rowThem: {
    alignItems: 'flex-start',
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: tokens.radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleMe: {
    backgroundColor: tokens.colors.brandJade,
    borderBottomRightRadius: 4,
  },
  bubbleThem: {
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderBottomLeftRadius: 4,
  },
  bubbleFlagged: {
    borderWidth: 2,
    borderColor: tokens.colors.accentOchre,
  },
  bubbleError: {
    borderWidth: 1.5,
    borderColor: tokens.colors.alertCrimson,
  },
  content: {
    fontSize: tokens.type.bodyLg,
    lineHeight: 23,
  },
  contentMe: {
    color: tokens.colors.paper,
  },
  contentThem: {
    color: tokens.colors.inkPrimary,
  },
  imageAttachment: {
    width: 220,
    height: 220,
    borderRadius: tokens.radii.sm,
    backgroundColor: tokens.colors.subtle,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: tokens.colors.inkPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  previewCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: tokens.spacing.touchTargetMin,
    height: tokens.spacing.touchTargetMin,
    borderRadius: tokens.radii.pill,
    backgroundColor: tokens.colors.brandJadeDark,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  previewImage: {
    width: '100%',
    height: '80%',
  },
  voiceCallRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  flaggedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: tokens.colors.accentOchreSoft,
    borderRadius: tokens.radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginTop: 8,
  },
  flaggedIcon: {
    marginRight: 6,
    marginTop: 2,
  },
  flaggedText: {
    flex: 1,
    fontSize: tokens.type.caption,
    lineHeight: 17,
    fontWeight: '600',
    color: tokens.colors.accentOchre,
  },
  timeText: {
    fontSize: tokens.type.caption,
    marginTop: 5,
  },
  timeMe: {
    color: tokens.colors.brandJadeSoft,
    textAlign: 'right',
  },
  timeThem: {
    color: tokens.colors.inkMuted,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 8,
  },
  errorLabel: {
    fontSize: tokens.type.caption,
    color: tokens.colors.alertCrimson,
    fontWeight: '600',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: tokens.colors.alertCrimsonSoft,
    borderWidth: 1,
    borderColor: tokens.colors.alertCrimson,
    borderRadius: tokens.radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 34,
  },
  retryBtnText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.alertCrimson,
  },
});
