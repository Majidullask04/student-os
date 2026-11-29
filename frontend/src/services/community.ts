import { apiClient } from './client';
import { CommunityPost } from '../types';

export const communityApi = {
  listPosts: async (category?: string): Promise<CommunityPost[]> => {
    const q = category ? `?category=${encodeURIComponent(category)}` : '';
    return apiClient(`/community/posts${q}`);
  },

  createPost: async (titleOrObj: string | { title: string; content?: string; body?: string; category?: string }, content?: string, category?: string) => {
    if (typeof titleOrObj === 'object') {
      return apiClient('/community/posts', {
        method: 'POST',
        body: JSON.stringify({
          title: titleOrObj.title,
          content: titleOrObj.content || titleOrObj.body || '',
          category: titleOrObj.category,
        }),
      });
    }
    return apiClient('/community/posts', {
      method: 'POST',
      body: JSON.stringify({
        title: titleOrObj,
        content: content || '',
        category: category,
      }),
    });
  },

  getPost: async (id: string) => {
    return apiClient(`/community/posts/${id}`);
  },

  addReply: async (postId: string, content: string) => {
    return apiClient(`/community/posts/${postId}/replies`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  toggleVote: async (postId: string) => {
    return apiClient(`/community/posts/${postId}/vote`, {
      method: 'POST',
    });
  },
};
