import { apiClient } from './client';
import { Creator } from '../types';

export const creatorsApi = {
  listCreators: async (): Promise<Creator[]> => {
    return apiClient('/creators');
  },

  getCreator: async (id: string): Promise<Creator> => {
    return apiClient(`/creators/${id}`);
  },

  toggleFollow: async (creatorId: string) => {
    return apiClient(`/creators/${creatorId}/follow`, {
      method: 'POST',
    });
  },
};
