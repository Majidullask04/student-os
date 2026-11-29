import { apiClient } from './client';
import { Resource } from '../types';

export const resourcesApi = {
  listResources: async (category?: string, difficulty?: string): Promise<Resource[]> => {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (difficulty) params.append('difficulty', difficulty);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiClient(`/resources${qs}`);
  },

  searchLive: async (query: string, numResults: number = 10) => {
    return apiClient(`/resources/live-search?q=${encodeURIComponent(query)}&num_results=${numResults}`);
  },

  scrapeLive: async (url: string) => {
    return apiClient('/resources/live-scrape', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  },

  toggleBookmark: async (resourceId: string) => {
    return apiClient('/resources/bookmark', {
      method: 'POST',
      body: JSON.stringify({ resource_id: resourceId }),
    });
  },

  uploadDocument: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient('/resources/upload', {
      method: 'POST',
      body: formData,
    });
  },
};
