import { apiClient } from './client';

export interface BookmarkItem {
  id: string;
  itemType: string;
  item_type: string;
  itemId: string;
  item_id: string;
  title: string;
  url?: string;
  tags: string[];
  notes?: string;
  status: string;
  createdAt: string;
}

export const bookmarksApi = {
  listBookmarks: async (itemType?: string): Promise<BookmarkItem[]> => {
    const q = itemType ? `?item_type=${encodeURIComponent(itemType)}` : '';
    return apiClient(`/bookmarks${q}`);
  },

  createBookmark: async (data: {
    item_type: string;
    item_id: string;
    title: string;
    url?: string;
    tags?: string[];
    notes?: string;
  }) => {
    return apiClient('/bookmarks', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  deleteBookmark: async (id: string) => {
    return apiClient(`/bookmarks/${id}`, {
      method: 'DELETE',
    });
  },
};
