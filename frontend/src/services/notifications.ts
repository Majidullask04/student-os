import { apiClient } from './client';

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body?: string;
  actionUrl?: string;
  action_url?: string;
  read: boolean;
  isRead: boolean;
  createdAt: string;
}

export const notificationsApi = {
  listNotifications: async (): Promise<NotificationItem[]> => {
    return apiClient('/notifications');
  },

  markRead: async (id: string) => {
    return apiClient(`/notifications/${id}/read`, {
      method: 'PATCH',
    });
  },

  markAllRead: async () => {
    return apiClient('/notifications/read-all', {
      method: 'POST',
    });
  },
};
