import { apiClient } from '../../lib/api-client';

/**
 * GET /api/v1/conversations — các cuộc trò chuyện của khách với điều dưỡng (mỗi ca đã có điều dưỡng nhận là một
 * cuộc trò chuyện, mã = mã ca). Backend chat (BE-2), docs/api/chat.api.md.
 */
export interface ConversationSummary {
  conversationId: string;
  bookingId: string;
  bookingCode: string;
  serviceName: string;
  patientName: string;
  /** Điều dưỡng của ca. */
  counterpartName: string;
  executionStatus: string;
  /** Còn nhắn được (ca đã xác nhận / đang làm). */
  isOpen: boolean;
  startTime: string;
  endTime: string;
  lastMessage: { type: string; preview: string; fromMe: boolean; createdAt: string } | null;
  unreadCount: number;
}

export function getConversations() {
  return apiClient<{ items: ConversationSummary[]; unreadTotal: number }>('/conversations');
}
