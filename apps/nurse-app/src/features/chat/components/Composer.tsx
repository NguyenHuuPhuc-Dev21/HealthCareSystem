import React, { useState } from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image as ImageIcon, Lock, Send } from 'lucide-react-native';
import {
  launchCamera,
  launchImageLibrary,
  type ImagePickerResponse,
} from 'react-native-image-picker';
import { detectOffPlatformContact } from '@healthcare-system/shared';
import { tokens } from '../../../styles/tokens';
import type { ChatImageInput } from '../chat.api';
import { CHAT_CONFIG, CHAT_LABELS } from '../chat-labels';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface ComposerProps {
  isOpen: boolean;
  closedReason?: string;
  onSend: (content: string) => Promise<boolean> | boolean | void;
  onSendImage?: (file: ChatImageInput) => Promise<boolean> | boolean | void;
}

export const Composer: React.FC<ComposerProps> = ({
  isOpen,
  closedReason,
  onSend,
  onSendImage,
}) => {
  const [text, setText] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);

  if (!isOpen) {
    return (
      <View style={styles.lockedContainer}>
        <View style={styles.lockedHeader}>
          <Lock size={16} color={tokens.colors.inkSecondary} />
          <Text style={styles.lockedTitle}>{CHAT_LABELS.composerLockedTitle}</Text>
        </View>
        <Text style={styles.lockedReason}>
          {closedReason || CHAT_LABELS.composerLockedReason}
        </Text>
      </View>
    );
  }

  const trimmed = text.trim();
  const canSend = trimmed.length > 0;

  const commitSend = (content: string) => {
    setText('');
    void onSend(content);
  };

  const handlePressSend = () => {
    if (!canSend) return;

    const scan = detectOffPlatformContact(trimmed);
    if (scan.hasOffPlatformContact) {
      Alert.alert(
        CHAT_LABELS.offPlatformDialogTitle,
        CHAT_LABELS.offPlatformDialogMessage,
        [
          {
            text: CHAT_LABELS.offPlatformDialogCancel,
            style: 'cancel',
          },
          {
            text: CHAT_LABELS.offPlatformDialogConfirm,
            onPress: () => commitSend(trimmed),
          },
        ]
      );
      return;
    }

    commitSend(trimmed);
  };

  const handlePickerResult = (res: ImagePickerResponse) => {
    if (res.didCancel || !res.assets?.length) return;
    const asset = res.assets[0];
    if (!asset?.uri) return;

    setImageError(null);
    if (asset.type && !ALLOWED_IMAGE_TYPES.includes(asset.type)) {
      setImageError(CHAT_LABELS.imagePickErrorType);
      return;
    }
    if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
      setImageError(CHAT_LABELS.imagePickErrorSize);
      return;
    }

    void onSendImage?.({
      uri: asset.uri,
      type: asset.type,
      fileSize: asset.fileSize,
    });
  };

  const handlePressAttachImage = () => {
    if (!onSendImage) return;
    setImageError(null);
    Alert.alert(CHAT_LABELS.imagePickTitle, undefined, [
      {
        text: CHAT_LABELS.imagePickCamera,
        onPress: () => {
          void launchCamera({ mediaType: 'photo', quality: 0.8 }).then(
            handlePickerResult
          );
        },
      },
      {
        text: CHAT_LABELS.imagePickLibrary,
        onPress: () => {
          void launchImageLibrary({
            mediaType: 'photo',
            selectionLimit: 1,
            quality: 0.8,
          }).then(handlePickerResult);
        },
      },
      {
        text: CHAT_LABELS.imagePickCancel,
        style: 'cancel',
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {imageError ? (
        <Text style={styles.imageErrorText} accessibilityRole="alert">
          {imageError}
        </Text>
      ) : null}
      <View style={styles.inputRow}>
        {onSendImage ? (
          <TouchableOpacity
            style={styles.attachBtn}
            onPress={handlePressAttachImage}
            accessibilityRole="button"
            accessibilityLabel={CHAT_LABELS.imageAttachAccessibility}
          >
            <ImageIcon size={20} color={tokens.colors.inkSecondary} />
          </TouchableOpacity>
        ) : null}
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={CHAT_LABELS.composerPlaceholder}
          placeholderTextColor={tokens.colors.inkMuted}
          multiline
          maxLength={CHAT_CONFIG.MAX_MESSAGE_LENGTH}
          textAlignVertical="center"
          accessibilityLabel={CHAT_LABELS.composerPlaceholder}
        />
        <TouchableOpacity
          style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
          onPress={handlePressSend}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel={CHAT_LABELS.composerSendAccessibility}
        >
          <Send
            size={20}
            color={canSend ? tokens.colors.paper : tokens.colors.inkMuted}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: tokens.colors.paper,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.borderHairline,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  input: {
    flex: 1,
    minHeight: tokens.spacing.touchTargetMin,
    maxHeight: 120,
    backgroundColor: tokens.colors.canvas,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    borderRadius: tokens.radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: tokens.type.bodyLg,
    lineHeight: 22,
    color: tokens.colors.inkPrimary,
  },
  sendBtn: {
    minWidth: tokens.spacing.touchTargetMin,
    minHeight: tokens.spacing.touchTargetMin,
    borderRadius: tokens.radii.md,
    backgroundColor: tokens.colors.brandJade,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  sendBtnDisabled: {
    backgroundColor: tokens.colors.subtle,
  },
  attachBtn: {
    minWidth: tokens.spacing.touchTargetMin,
    minHeight: tokens.spacing.touchTargetMin,
    borderRadius: tokens.radii.md,
    backgroundColor: tokens.colors.canvas,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  imageErrorText: {
    fontSize: tokens.type.caption,
    color: tokens.colors.alertCrimson,
    marginBottom: 6,
    fontWeight: '600',
  },
  lockedContainer: {
    backgroundColor: tokens.colors.subtle,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.borderHairline,
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  lockedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  lockedTitle: {
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  lockedReason: {
    fontSize: tokens.type.caption,
    lineHeight: 19,
    color: tokens.colors.inkSecondary,
    textAlign: 'center',
  },
});
