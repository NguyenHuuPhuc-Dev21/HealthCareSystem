import { apiClient, type ApiResponse } from '../../lib/api-client';
import { USE_MOCK_CHAT } from '../../lib/mock-flags';

/**
 * GET /api/v1/conversations — danh sách cuộc trò chuyện của điều dưỡng theo từng ca trực.
 * Contract: docs/api/chat.api.md
 */
export interface ConversationSummary {
  conversationId: string;
  bookingId: string;
  bookingCode: string;
  serviceName: string;
  patientName: string;
  /** Người nhà / khách đặt ca. */
  counterpartName: string;
  executionStatus: string;
  /** Còn nhắn được (ca đã xác nhận / đang thực hiện). */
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
  if (USE_MOCK_CHAT) {
    return {
      success: true,
      data: {
        items: [],
        unreadTotal: 0,
      },
    };
  }
  return apiClient<ConversationsListResponse>('/conversations');
}
