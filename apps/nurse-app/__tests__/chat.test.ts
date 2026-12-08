import React from 'react';
import { Alert, Image, TextInput, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import notifee from '@notifee/react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import {
  detectOffPlatformContact,
  MessageType,
} from '@healthcare-system/shared';
import * as chatApi from '../src/features/chat/chat.api';
import { resetChatMockState } from '../src/features/chat/chat.mock';
import { CHAT_LABELS } from '../src/features/chat/chat-labels';
import {
  sortMessagesForInvertedList,
  type OptimisticChatMessage,
} from '../src/features/chat/useConversation';
import { ChatScreen } from '../src/features/chat/ChatScreen';
import { Composer } from '../src/features/chat/components/Composer';
import { MessageBubble } from '../src/features/chat/components/MessageBubble';
import { ShiftBriefingScreen } from '../src/features/shift-briefing/ShiftBriefingScreen';
import {
  handleChatNotificationNavigation,
  handleIncomingRemoteMessage,
  setActiveChatTarget,
} from '../src/lib/push';

function collectText(node: renderer.ReactTestInstance): string {
  return node
    .findAllByType('Text' as any)
    .map((t) =>
      t.children
        .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : ''))
        .join('')
    )
    .join(' | ');
}

describe('A16 — Chat với khách (nurse-app)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetChatMockState();
    setActiveChatTarget(null);
  });

  describe('1. contact-detector.ts', () => {
    it('detects 10-digit, spaced, and dotted Vietnamese phone numbers', () => {
      expect(detectOffPlatformContact('Số của tôi 0905123456').hasOffPlatformContact).toBe(true);
      expect(detectOffPlatformContact('zalo 0905 123 456').hasOffPlatformContact).toBe(true);
      expect(detectOffPlatformContact('Gọi 0905.123.456 nhé').hasOffPlatformContact).toBe(true);
    });

    it('detects social links (zalo.me, facebook.com) and off-platform payment keywords', () => {
      const zalo = detectOffPlatformContact('Nhắn qua zalo.me/0905123456');
      expect(zalo.hasOffPlatformContact).toBe(true);
      expect(zalo.reasons).toContain('EXTERNAL_LINK');

      const zaloBare = detectOffPlatformContact('Tìm zalo.me của mình nhé');
      expect(zaloBare.hasOffPlatformContact).toBe(true);
      expect(zaloBare.reasons).toContain('EXTERNAL_LINK');

      const fb = detectOffPlatformContact('Kết bạn facebook.com/carenest.nurse');
      expect(fb.hasOffPlatformContact).toBe(true);
      expect(fb.reasons).toContain('EXTERNAL_LINK');

      const pay = detectOffPlatformContact('Anh chuyển khoản riêng cho em nhé');
      expect(pay.hasOffPlatformContact).toBe(true);
      expect(pay.reasons).toContain('OFF_PLATFORM_PAYMENT');
    });

    it('allows clean clinical coordination messages without flagging', () => {
      const clean = detectOffPlatformContact(
        'Tôi đã tới trước cổng, nhờ gia đình mở cửa giúp ạ.'
      );
      expect(clean.hasOffPlatformContact).toBe(false);
      expect(clean.reasons).toHaveLength(0);
    });
  });

  describe('2. Message ordering for inverted FlatList', () => {
    it('places newest message at index 0 and oldest at the end', () => {
      const msgs: OptimisticChatMessage[] = [
        {
          id: 'm1',
          conversationId: 'c1',
          senderRole: 'SYSTEM',
          type: MessageType.SYSTEM_ALERT,
          content: 'Mở kênh chat',
          createdAt: '2026-11-26T08:00:00.000Z',
          status: 'sent',
        },
        {
          id: 'm2',
          conversationId: 'c1',
          senderRole: 'NURSE',
          type: MessageType.TEXT,
          content: 'Tin thứ hai',
          createdAt: '2026-11-26T08:05:00.000Z',
          status: 'sent',
        },
        {
          id: 'm3',
          conversationId: 'c1',
          senderRole: 'PATIENT',
          type: MessageType.TEXT,
          content: 'Tin mới nhất',
          createdAt: '2026-11-26T08:10:00.000Z',
          status: 'sent',
        },
      ];

      const inverted = sortMessagesForInvertedList(msgs);
      expect(inverted.map((m) => m.id)).toEqual(['m3', 'm2', 'm1']);
    });
  });

  describe('3. Composer warning dialog & locked state', () => {
    it('prompts confirmation when off-platform contact is detected and sends only on confirm', () => {
      const alertSpy = jest.spyOn(Alert, 'alert');
      const onSend = jest.fn();

      let tree!: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          React.createElement(Composer, { isOpen: true, onSend })
        );
      });

      const input = tree.root.findByType(TextInput);
      act(() => {
        input.props.onChangeText('zalo 0905 123 456');
      });

      const sendBtn = tree.root.findByType(TouchableOpacity);
      act(() => {
        sendBtn.props.onPress();
      });

      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy.mock.calls[0][1]).toBe(CHAT_LABELS.offPlatformDialogMessage);
      expect(onSend).not.toHaveBeenCalled();

      const buttons = alertSpy.mock.calls[0][2] as Array<{ text?: string; onPress?: () => void }>;
      const confirmBtn = buttons.find((b) => b.text === CHAT_LABELS.offPlatformDialogConfirm);
      expect(confirmBtn).toBeDefined();

      act(() => {
        confirmBtn?.onPress?.();
      });

      expect(onSend).toHaveBeenCalledWith('zalo 0905 123 456');
    });

    it('locks composer and shows reason when isOpen is false', () => {
      let tree!: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          React.createElement(Composer, { isOpen: false, onSend: jest.fn() })
        );
      });

      const text = collectText(tree.root);
      expect(text).toContain(CHAT_LABELS.composerLockedTitle);
      expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    });
  });

  describe('4. MessageBubble flagged & retry behavior', () => {
    it('renders flagged warning and retry button for failed messages', () => {
      const onRetry = jest.fn();
      const failedFlaggedMsg: OptimisticChatMessage = {
        id: 'temp-123',
        conversationId: 'conv-job-1',
        senderRole: 'NURSE',
        type: MessageType.TEXT,
        content: 'Gọi 0905123456',
        flagged: true,
        createdAt: '2026-11-26T08:15:00.000Z',
        status: 'error',
        errorMessage: 'Lỗi mạng khi gửi',
      };

      let tree!: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          React.createElement(MessageBubble, { message: failedFlaggedMsg, onRetry })
        );
      });

      const text = collectText(tree.root);
      expect(text).toContain(CHAT_LABELS.flaggedWarning);
      expect(text).toContain(CHAT_LABELS.retryButton);

      const retryBtn = tree.root.findByProps({
        accessibilityLabel: CHAT_LABELS.retryButton,
      });
      act(() => {
        retryBtn.props.onPress();
      });
      expect(onRetry).toHaveBeenCalledWith('temp-123');
    });
  });

  describe('5. ChatScreen optimistic send & retry integration', () => {
    it('loads conversation, shows masked phone, and retries a failed message', async () => {
      const sendSpy = jest
        .spyOn(chatApi, 'sendMessage')
        .mockResolvedValueOnce({
          success: false,
          data: null as any,
          error: { code: 'NETWORK_ERROR', message: 'Mất kết nối' },
        })
        .mockResolvedValueOnce({
          success: true,
          data: {
            id: 'msg-sent-99',
            conversationId: 'conv-job-1',
            senderRole: 'NURSE',
            type: MessageType.TEXT,
            content: 'Tôi đang tới',
            flagged: false,
            createdAt: new Date().toISOString(),
            readAt: null,
          },
        });

      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(
          React.createElement(ChatScreen, { bookingId: 'job-1' })
        );
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 300));
      });

      const initialText = collectText(tree.root);
      expect(initialText).toContain('0905 ••• 688');

      const input = tree.root.findByType(TextInput);
      act(() => {
        input.props.onChangeText('Tôi đang tới');
      });

      const sendBtn = tree.root.findByProps({
        accessibilityLabel: CHAT_LABELS.composerSendAccessibility,
      });
      await act(async () => {
        sendBtn.props.onPress();
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 150));
      });

      expect(collectText(tree.root)).toContain(CHAT_LABELS.retryButton);

      const retryBtn = tree.root.findByProps({
        accessibilityLabel: CHAT_LABELS.retryButton,
      });
      await act(async () => {
        retryBtn.props.onPress();
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 150));
      });

      expect(sendSpy).toHaveBeenCalledTimes(2);
      expect(collectText(tree.root)).toContain(CHAT_LABELS.statusSent);
      act(() => {
        tree.unmount();
      });
      sendSpy.mockRestore();
    });
  });

  describe('6. Push notification NEW_MESSAGE handling & ShiftBriefing button', () => {
    it('suppresses push when viewing the same chat and displays push otherwise', async () => {
      setActiveChatTarget({ bookingId: 'job-1', conversationId: 'conv-job-1' });
      await handleIncomingRemoteMessage(
        {
          messageId: 'push-1',
          data: {
            type: 'NEW_MESSAGE',
            bookingId: 'job-1',
            conversationId: 'conv-job-1',
            preview: 'Xin chào',
          },
        } as any,
        true
      );
      expect(notifee.displayNotification).not.toHaveBeenCalled();

      setActiveChatTarget(null);
      await handleIncomingRemoteMessage(
        {
          messageId: 'push-2',
          data: {
            type: 'NEW_MESSAGE',
            bookingId: 'job-1',
            conversationId: 'conv-job-1',
            preview: 'Gia đình đã mở cửa',
          },
        } as any,
        false
      );
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      const navigate = jest.fn();
      const handled = handleChatNotificationNavigation(
        { type: 'NEW_MESSAGE', bookingId: 'job-1' },
        navigate
      );
      expect(handled).toBe(true);
      expect(navigate).toHaveBeenCalledWith('Chat', { bookingId: 'job-1' });
    });

    it('renders Nhắn tin button with unread badge on ShiftBriefingScreen', () => {
      const onOpenChat = jest.fn();
      let tree!: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          React.createElement(ShiftBriefingScreen, {
            bookingId: 'job-1',
            bookingCode: 'BK-20261102-001',
            serviceName: 'Chăm sóc vết loét',
            timeRange: '08:00 - 12:00',
            patientName: 'Bà Nguyễn Thị Mai',
            patientAge: 78,
            patientAddress: '123 Lê Lợi, Q1',
            mobilityNote: 'Hỗ trợ một phần',
            allergies: 'Không',
            isInvasive: false,
            unreadChatCount: 3,
            onOpenChat,
            onProceedToCheckIn: jest.fn(),
            onBack: jest.fn(),
          })
        );
      });

      const text = collectText(tree.root);
      expect(text).toContain(CHAT_LABELS.chatActionButton);
      expect(text).toContain('3');

      const chatBtn = tree.root.findByProps({
        accessibilityLabel: CHAT_LABELS.chatActionButton,
      });
      act(() => {
        chatBtn.props.onPress();
      });
      expect(onOpenChat).toHaveBeenCalledTimes(1);
    });
  });

  describe('7. Chat image upload & WS echo deduplication', () => {
    it('renders image bubble when message type is IMAGE with imageUrl', () => {
      const imgMsg: OptimisticChatMessage = {
        id: 'msg-img-1',
        conversationId: 'conv-job-1',
        senderRole: 'NURSE',
        type: MessageType.IMAGE,
        content: '[Ảnh đính kèm]',
        imageUrl: 'https://cdn.example.com/chat/photo.jpg',
        createdAt: '2026-11-26T08:20:00.000Z',
        status: 'sent',
      };

      let tree!: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          React.createElement(MessageBubble, { message: imgMsg })
        );
      });

      const images = tree.root.findAllByType(Image);
      expect(images.length).toBeGreaterThanOrEqual(1);
      expect(images[0].props.source).toEqual({ uri: 'https://cdn.example.com/chat/photo.jpg' });
    });

    it('attaches image from library in Composer and validates mime type / size', async () => {
      const onSendImage = jest.fn();
      const alertSpy = jest.spyOn(Alert, 'alert');
      const libMock = launchImageLibrary as jest.Mock;
      libMock.mockResolvedValueOnce({
        assets: [
          {
            uri: 'file:///tmp/wound.jpg',
            type: 'image/jpeg',
            fileSize: 1024 * 500,
          },
        ],
      });

      let tree!: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(
          React.createElement(Composer, {
            isOpen: true,
            onSend: jest.fn(),
            onSendImage,
          })
        );
      });

      const attachBtn = tree.root.findByProps({
        accessibilityLabel: CHAT_LABELS.imageAttachAccessibility,
      });
      act(() => {
        attachBtn.props.onPress();
      });

      expect(alertSpy).toHaveBeenCalledTimes(1);
      const buttons = alertSpy.mock.calls[0][2] as Array<{ text?: string; onPress?: () => void }>;
      const libBtn = buttons.find((b) => b.text === CHAT_LABELS.imagePickLibrary);
      expect(libBtn).toBeDefined();

      await act(async () => {
        libBtn?.onPress?.();
        await Promise.resolve();
      });

      expect(onSendImage).toHaveBeenCalledWith({
        uri: 'file:///tmp/wound.jpg',
        type: 'image/jpeg',
        fileSize: 1024 * 500,
      });
    });

    it('deduplicates image message when WS echo arrives before HTTP response resolves', async () => {
      let wsCallback: ((msg: any) => void) | null = null;
      const subSpy = jest
        .spyOn(chatApi, 'subscribeConversation')
        .mockImplementation((_convId, onMessage) => {
          wsCallback = onMessage;
          return () => {
            wsCallback = null;
          };
        });

      let resolveSendImage!: (val: any) => void;
      const sendImgSpy = jest
        .spyOn(chatApi, 'sendImageMessage')
        .mockImplementation(
          () =>
            new Promise((resolve) => {
              resolveSendImage = resolve;
            })
        );

      const alertSpy = jest.spyOn(Alert, 'alert');
      (launchImageLibrary as jest.Mock).mockResolvedValueOnce({
        assets: [
          {
            uri: 'file:///tmp/local-preview.jpg',
            type: 'image/jpeg',
            fileSize: 50000,
          },
        ],
      });

      let tree!: renderer.ReactTestRenderer;
      try {
        await act(async () => {
          tree = renderer.create(
            React.createElement(ChatScreen, { bookingId: 'job-1' })
          );
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 250));
        });

        // Trigger image attach via Composer
        const attachBtn = tree.root.findByProps({
          accessibilityLabel: CHAT_LABELS.imageAttachAccessibility,
        });
        act(() => {
          attachBtn.props.onPress();
        });
        const buttons = alertSpy.mock.calls[0][2] as Array<{ text?: string; onPress?: () => void }>;
        const libBtn = buttons.find((b) => b.text === CHAT_LABELS.imagePickLibrary);
        await act(async () => {
          libBtn?.onPress?.();
          await Promise.resolve();
        });

        const serverMsg = {
          id: 'server-img-42',
          conversationId: 'conv-job-1',
          senderRole: 'NURSE' as const,
          type: MessageType.IMAGE,
          content: 'https://s3.example.com/signed.jpg',
          imageUrl: 'https://s3.example.com/signed.jpg',
          createdAt: new Date().toISOString(),
          readAt: null,
        };

        // 1. WS echo arrives BEFORE HTTP response finishes
        act(() => {
          wsCallback?.(serverMsg);
        });

        // 2. HTTP response finishes afterwards
        await act(async () => {
          resolveSendImage({ success: true, data: serverMsg });
          await Promise.resolve();
        });

        // Image bubble for server-img-42 must appear exactly ONCE (not duplicated)
        const imageBubbles = tree.root.findAllByType(MessageBubble).filter(
          (node) => node.props.message?.type === MessageType.IMAGE
        );
        expect(imageBubbles).toHaveLength(1);
        expect(imageBubbles[0].props.message.id).toBe('server-img-42');
      } finally {
        if (tree) {
          act(() => {
            tree.unmount();
          });
        }
        subSpy.mockRestore();
        sendImgSpy.mockRestore();
      }
    });
  });
});
