import type { ChatMessageDto, ConversationDto } from '@healthcare-system/shared';
import { MessageType } from '@healthcare-system/shared';
import { apiClient, type ApiResponse } from '../../lib/api-client';
import { USE_MOCK_CHAT } from '../../lib/mock-flags';
import * as mockChat from './chat.mock';

export type ChatImageContentType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ChatImageUploadUrlDto {
  objectKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
  contentType: string;
}

export interface CallConfigDto {
  iceServers: RTCIceServer[];
  ringTimeoutSec: number;
}

export type CallSignalKind =
  | 'RING'
  | 'ACCEPT'
  | 'DECLINE'
  | 'BUSY'
  | 'OFFER'
  | 'ANSWER'
  | 'ICE_CANDIDATE'
  | 'HANGUP';

export interface CallSignalEvent {
  type: 'CALL_SIGNAL';
  conversationId: string;
  callId: string;
  kind: CallSignalKind;
  fromRole?: 'PATIENT' | 'NURSE';
  payload?: unknown;
  at?: string;
}

export interface CallErrorEvent {
  type: 'CALL_ERROR';
  callId?: string;
  code: string;
  message: string;
}

/**
 * Lấy toàn bộ thông tin hội thoại và lịch sử tin nhắn của ca trực (FR-CHAT-01)
 */
export async function getConversation(
  bookingId: string
): Promise<ApiResponse<ConversationDto>> {
  if (USE_MOCK_CHAT) {
    try {
      const data = await mockChat.mockGetConversation(bookingId);
      return { success: true, data };
    } catch (err: any) {
      return {
        success: false,
        data: null as any,
        error: {
          code: err.code || 'UNKNOWN_ERROR',
          message: err.message || 'Lỗi tải cuộc trò chuyện',
        },
      };
    }
  }

  return apiClient<ConversationDto>(`/bookings/${bookingId}/conversation`);
}

/**
 * Gửi tin nhắn mới trong ca trực
 */
export async function sendMessage(
  bookingId: string,
  content: string
): Promise<ApiResponse<ChatMessageDto>> {
  if (USE_MOCK_CHAT) {
    try {
      const data = await mockChat.mockSendMessage(bookingId, content);
      return { success: true, data };
    } catch (err: any) {
      return {
        success: false,
        data: null as any,
        error: {
          code: err.code || 'UNKNOWN_ERROR',
          message: err.message || 'Lỗi gửi tin nhắn',
        },
      };
    }
  }

  return apiClient<ChatMessageDto>(`/bookings/${bookingId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}

/**
 * Xin presigned URL upload ảnh chat và gửi tin nhắn IMAGE
 */
export async function sendImageMessage(
  bookingId: string,
  file: File
): Promise<ApiResponse<ChatMessageDto>> {
  const allowedTypes: ChatImageContentType[] = ['image/jpeg', 'image/png', 'image/webp'];
  const contentType: ChatImageContentType = allowedTypes.includes(file.type as ChatImageContentType)
    ? (file.type as ChatImageContentType)
    : 'image/jpeg';

  if (USE_MOCK_CHAT) {
    const previewUrl = URL.createObjectURL(file);
    const mockMsg: ChatMessageDto = {
      id: `mock-img-${Date.now()}`,
      conversationId: `conv-${bookingId}`,
      senderRole: 'NURSE',
      type: MessageType.IMAGE,
      content: '[Ảnh đính kèm]',
      imageUrl: previewUrl,
      createdAt: new Date().toISOString(),
    };
    return { success: true, data: mockMsg };
  }

  const urlRes = await apiClient<ChatImageUploadUrlDto>(
    `/bookings/${bookingId}/messages/image-upload-url`,
    {
      method: 'POST',
      body: JSON.stringify({ contentType }),
    }
  );
  if (!urlRes.success || !urlRes.data) {
    return urlRes as unknown as ApiResponse<ChatMessageDto>;
  }

  const uploadRes = await fetch(urlRes.data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
  });
  if (!uploadRes.ok) {
    return {
      success: false,
      data: null as unknown as ChatMessageDto,
      error: {
        code: 'UPLOAD_FAILED',
        message: 'Không thể tải ảnh lên máy chủ lưu trữ. Vui lòng thử lại.',
      },
    };
  }

  return apiClient<ChatMessageDto>(`/bookings/${bookingId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ type: 'IMAGE', imageKey: urlRes.data.objectKey }),
  });
}

/**
 * Lấy cấu hình ICE servers & ring timeout cho cuộc gọi WebRTC trong ca
 */
export async function getCallConfig(
  bookingId: string
): Promise<ApiResponse<CallConfigDto>> {
  if (USE_MOCK_CHAT) {
    return {
      success: true,
      data: {
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        ringTimeoutSec: 30,
      },
    };
  }
  return apiClient<CallConfigDto>(`/bookings/${bookingId}/call-config`);
}

/**
 * Ghi nhận log cuộc gọi thoại sau khi kết thúc
 */
export async function logChatCall(
  bookingId: string,
  payload: { durationSec: number; outcome: 'COMPLETED' | 'MISSED' | 'DECLINED' }
): Promise<ApiResponse<ChatMessageDto>> {
  if (USE_MOCK_CHAT) {
    return {
      success: true,
      data: {
        id: `mock-call-${Date.now()}`,
        conversationId: `conv-${bookingId}`,
        senderRole: 'NURSE',
        type: MessageType.VOICE_CALL_LOG,
        content: payload.outcome,
        createdAt: new Date().toISOString(),
      },
    };
  }
  return apiClient<ChatMessageDto>(`/bookings/${bookingId}/calls`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Đánh dấu đã đọc tin nhắn
 */
export async function markRead(
  conversationId: string,
  lastMessageId: string
): Promise<ApiResponse<{ success: boolean }>> {
  if (USE_MOCK_CHAT) {
    await mockChat.mockMarkRead(conversationId, lastMessageId);
    return { success: true, data: { success: true } };
  }

  return apiClient<{ success: boolean }>(`/conversations/${conversationId}/read`, {
    method: 'POST',
    body: JSON.stringify({ lastMessageId }),
  });
}

export interface ConversationSocketHandlers {
  onMessage?: (msg: ChatMessageDto) => void;
  onCallSignal?: (signal: CallSignalEvent) => void;
  onCallError?: (err: CallErrorEvent) => void;
}

export interface ConversationSocketHandle {
  sendSignal: (payload: { callId: string; kind: CallSignalKind; payload?: unknown }) => boolean;
  close: () => void;
}

/**
 * Kết nối WebSocket /ws/chat cho cả tin nhắn mới và WebRTC CALL_SIGNAL.
 */
export function connectConversationSocket(
  conversationId: string,
  handlers: ConversationSocketHandlers
): ConversationSocketHandle {
  if (USE_MOCK_CHAT) {
    const unsub = handlers.onMessage
      ? mockChat.subscribeToMockConversation(conversationId, handlers.onMessage)
      : () => {};
    return {
      sendSignal: () => false,
      close: unsub,
    };
  }

  // Trình duyệt không đặt được header Authorization cho WebSocket: server đọc JWT từ ?access_token=.
  const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${
    window.location.host
  }/ws/chat?conversationId=${conversationId}&access_token=${encodeURIComponent(localStorage.getItem('access_token') ?? '')}`;

  let ws: WebSocket | null = null;
  try {
    ws = new WebSocket(wsUrl);
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data?.type === 'NEW_MESSAGE' && data.message) {
          handlers.onMessage?.(data.message);
        } else if (data?.type === 'CALL_SIGNAL') {
          handlers.onCallSignal?.(data as CallSignalEvent);
        } else if (data?.type === 'CALL_ERROR') {
          handlers.onCallError?.(data as CallErrorEvent);
        }
      } catch {
        // parse error
      }
    };
  } catch {
    // ws connect error
  }

  return {
    sendSignal: ({ callId, kind, payload }) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      ws.send(
        JSON.stringify({
          type: 'CALL_SIGNAL',
          callId,
          kind,
          ...(payload !== undefined ? { payload } : {}),
        })
      );
      return true;
    },
    close: () => {
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    },
  };
}

/**
 * Đăng ký nhận tin nhắn mới theo thời gian thực (WebSocket hoặc Mock subscriber)
 */
export function subscribeConversation(
  conversationId: string,
  onMessage: (msg: ChatMessageDto) => void
): () => void {
  const handle = connectConversationSocket(conversationId, { onMessage });
  return handle.close;
}
