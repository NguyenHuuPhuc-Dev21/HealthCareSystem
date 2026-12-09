import {
  MessageType,
  type ChatMessageDto,
  type ConversationDto,
} from '@healthcare-system/shared';
import { apiClient, getAuthToken, type ApiResponse } from '../../lib/api-client';
import { env } from '../../lib/env';
import { putFileToPresignedUrl } from '../../lib/upload';
import { CHAT_CONFIG, CHAT_LABELS } from './chat-labels';
import * as mockChat from './chat.mock';

export type ChatImageContentType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ChatImageUploadUrlDto {
  objectKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
  contentType: string;
}

export interface ChatImageInput {
  uri: string;
  type?: string;
  fileSize?: number;
}

export interface CallConfigDto {
  iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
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

export interface ConversationSocketHandlers {
  onCallSignal?: (signal: CallSignalEvent) => void;
  onCallError?: (err: CallErrorEvent) => void;
}

const ALLOWED_IMAGE_TYPES: readonly ChatImageContentType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export interface ConversationSummary {
  conversationId: string;
  bookingId: string;
  bookingCode: string;
  serviceName: string;
  patientName: string;
  counterpartName: string;
  executionStatus: string;
  isOpen: boolean;
  startTime: string;
  endTime: string;
  lastMessage: {
    type: string;
    preview: string;
    fromMe: boolean;
    createdAt: string;
  } | null;
  unreadCount: number;
}

export interface ConversationsListResponse {
  items: ConversationSummary[];
  unreadTotal: number;
}

export async function getConversations(): Promise<ApiResponse<ConversationsListResponse>> {
  if (env.useMockChat) {
    return { success: true, data: { items: [], unreadTotal: 0 } };
  }
  return apiClient<ConversationsListResponse>('/conversations');
}

export async function getConversation(
  bookingId: string
): Promise<ApiResponse<ConversationDto>> {
  if (env.useMockChat) {
    try {
      const data = await mockChat.mockGetConversation(bookingId);
      return { success: true, data };
    } catch (err: any) {
      return {
        success: false,
        data: null as unknown as ConversationDto,
        error: {
          code: err?.code || 'UNKNOWN_ERROR',
          message: err?.message || CHAT_LABELS.errorLoadFallback,
        },
      };
    }
  }

  return apiClient<ConversationDto>(`/bookings/${bookingId}/conversation`);
}

export async function sendMessage(
  bookingId: string,
  content: string
): Promise<ApiResponse<ChatMessageDto>> {
  if (env.useMockChat) {
    try {
      const data = await mockChat.mockSendMessage(bookingId, content);
      return { success: true, data };
    } catch (err: any) {
      return {
        success: false,
        data: null as unknown as ChatMessageDto,
        error: {
          code: err?.code || 'UNKNOWN_ERROR',
          message: err?.message || CHAT_LABELS.errorSendFallback,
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
 * Xin presigned URL upload ảnh chat và gửi tin nhắn IMAGE (khớp nurse-web).
 */
export async function sendImageMessage(
  bookingId: string,
  file: ChatImageInput
): Promise<ApiResponse<ChatMessageDto>> {
  const contentType: ChatImageContentType = ALLOWED_IMAGE_TYPES.includes(
    file.type as ChatImageContentType
  )
    ? (file.type as ChatImageContentType)
    : 'image/jpeg';

  if (env.useMockChat) {
    const mockMsg: ChatMessageDto = {
      id: `mock-img-${Date.now()}`,
      conversationId: `conv-${bookingId}`,
      senderRole: 'NURSE',
      type: MessageType.IMAGE,
      content: CHAT_LABELS.imagePlaceholderContent,
      imageUrl: file.uri,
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

  const uploaded = await putFileToPresignedUrl(
    urlRes.data.uploadUrl,
    file.uri,
    contentType,
    false
  );
  if (!uploaded) {
    return {
      success: false,
      data: null as unknown as ChatMessageDto,
      error: {
        code: 'UPLOAD_FAILED',
        message: CHAT_LABELS.imageUploadFailed,
      },
    };
  }

  return apiClient<ChatMessageDto>(`/bookings/${bookingId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ type: 'IMAGE', imageKey: urlRes.data.objectKey }),
  });
}

export async function markRead(
  conversationId: string,
  lastMessageId: string
): Promise<ApiResponse<{ success: boolean }>> {
  if (env.useMockChat) {
    await mockChat.mockMarkRead(conversationId, lastMessageId);
    return { success: true, data: { success: true } };
  }

  return apiClient<{ success: boolean }>(`/conversations/${conversationId}/read`, {
    method: 'POST',
    body: JSON.stringify({ lastMessageId }),
  });
}

export async function getCallConfig(
  bookingId: string,
): Promise<ApiResponse<CallConfigDto>> {
  if (env.useMockChat) {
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

export async function logChatCall(
  bookingId: string,
  payload: { durationSec: number; outcome: 'COMPLETED' | 'MISSED' | 'DECLINED' },
): Promise<ApiResponse<ChatMessageDto>> {
  if (env.useMockChat) {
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
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

const activeSignalSenders = new Map<
  string,
  (payload: { callId: string; kind: CallSignalKind; payload?: unknown }) => boolean
>();

export function sendConversationCallSignal(
  conversationId: string,
  payload: { callId: string; kind: CallSignalKind; payload?: unknown },
): boolean {
  const fn = activeSignalSenders.get(conversationId);
  return fn ? fn(payload) : false;
}

export function subscribeConversation(
  conversationId: string,
  onMessage: (msg: ChatMessageDto) => void,
  handlers?: ConversationSocketHandlers,
): () => void {
  if (env.useMockChat) {
    return mockChat.subscribeToMockConversation(conversationId, onMessage);
  }

  let ws: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let closedIntentionally = false;
  let reconnectAttempts = 0;

  const sendSignal = (payload: {
    callId: string;
    kind: CallSignalKind;
    payload?: unknown;
  }): boolean => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify({ type: 'CALL_SIGNAL', ...payload }));
      return true;
    } catch {
      return false;
    }
  };
  activeSignalSenders.set(conversationId, sendSignal);

  const stopHeartbeat = () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const startHeartbeat = () => {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'PING', timestamp: new Date().toISOString() }));
        } catch {
          // Ignore heartbeat error
        }
      }
    }, CHAT_CONFIG.WS_HEARTBEAT_INTERVAL_MS);
  };

  const connect = async () => {
    if (closedIntentionally) return;
    try {
      const token = await getAuthToken();
      const baseWsUrl = env.apiBaseUrl.replace(/^http/, 'ws');
      const channel = encodeURIComponent(`conversation:${conversationId}`);
      const wsUrl = `${baseWsUrl}/ws/chat?channel=${channel}&conversationId=${encodeURIComponent(
        conversationId
      )}&token=${encodeURIComponent(token || '')}`;

      const socket = new WebSocket(wsUrl);
      ws = socket;

      socket.onopen = () => {
        reconnectAttempts = 0;
        startHeartbeat();
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string);
          if (data?.type === 'CALL_SIGNAL') {
            handlers?.onCallSignal?.(data as CallSignalEvent);
            return;
          }
          if (data?.type === 'CALL_ERROR') {
            handlers?.onCallError?.(data as CallErrorEvent);
            return;
          }
          const msg: ChatMessageDto | undefined =
            data?.type === 'NEW_MESSAGE'
              ? data.message || data.payload
              : data?.id && data?.conversationId
              ? data
              : undefined;
          if (msg) {
            onMessage(msg);
          }
        } catch {
          // Ignore malformed WS payload
        }
      };

      socket.onerror = () => {
        // Handled by onclose
      };

      socket.onclose = () => {
        stopHeartbeat();
        if (
          !closedIntentionally &&
          reconnectAttempts < CHAT_CONFIG.WS_MAX_RECONNECT_ATTEMPTS
        ) {
          const delay = Math.min(
            CHAT_CONFIG.WS_RECONNECT_BASE_MS * Math.pow(2, reconnectAttempts),
            CHAT_CONFIG.WS_RECONNECT_MAX_MS
          );
          reconnectAttempts += 1;
          reconnectTimer = setTimeout(() => {
            void connect();
          }, delay);
        }
      };
    } catch {
      // Ignore connection setup error
    }
  };

  void connect();

  return () => {
    closedIntentionally = true;
    activeSignalSenders.delete(conversationId);
    stopHeartbeat();
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.close();
      } catch {
        // Ignore close error
      }
      ws = null;
    }
  };
}

export function connectConversationSocket(
  conversationId: string,
  handlers: {
    onMessage?: (msg: ChatMessageDto) => void;
    onCallSignal?: (signal: CallSignalEvent) => void;
    onCallError?: (err: CallErrorEvent) => void;
  },
): {
  sendSignal: (payload: { callId: string; kind: CallSignalKind; payload?: unknown }) => boolean;
  close: () => void;
} {
  const close = subscribeConversation(
    conversationId,
    (msg) => handlers.onMessage?.(msg),
    {
      onCallSignal: handlers.onCallSignal,
      onCallError: handlers.onCallError,
    },
  );
  return {
    sendSignal: (payload) => sendConversationCallSignal(conversationId, payload),
    close,
  };
}
