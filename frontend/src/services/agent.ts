import { apiClient } from './client';
import { ChatMessage } from '../types';

export const agentApi = {
  chat: async (message: string, mode: string = 'auto', conversationId?: string) => {
    return apiClient('/agent/chat', {
      method: 'POST',
      body: JSON.stringify({ message, mode, conversation_id: conversationId }),
    });
  },

  listConversations: async (): Promise<
    Array<{ id: string; title: string; updatedAt: string }>
  > => {
    return apiClient('/agent/conversations');
  },

  createConversation: async (): Promise<{
    id: string;
    title: string;
    updatedAt: string;
  }> => {
    return apiClient('/agent/conversations', { method: 'POST' });
  },

  getMessages: async (conversationId: string): Promise<ChatMessage[]> => {
    return apiClient(`/agent/conversations/${conversationId}/messages`);
  },

  analyzeProfile: async (data: { goal?: string; skills?: string[]; timeCommitmentHours?: number }) => {
    return apiClient('/agent/analyze', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
