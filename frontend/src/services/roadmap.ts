import { apiClient } from './client';
import { Roadmap } from '../types';

export const roadmapApi = {
  getActiveRoadmap: async (): Promise<Roadmap> => {
    return apiClient('/roadmap/active');
  },

  listRoadmaps: async (): Promise<any[]> => {
    return apiClient('/roadmaps');
  },

  getRoadmapById: async (id: string): Promise<Roadmap> => {
    return apiClient(`/roadmaps/${id}`);
  },

  activateRoadmap: async (id: string) => {
    return apiClient(`/roadmaps/${id}/activate`, {
      method: 'PATCH',
    });
  },

  deleteRoadmap: async (id: string) => {
    return apiClient(`/roadmaps/${id}`, {
      method: 'DELETE',
    });
  },

  updateTaskProgress: async (taskId: string, completed: boolean) => {
    return apiClient(`/roadmap/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ taskId, task_id: taskId, completed }),
    });
  },

  fromDocument: async (formData: FormData) => {
    return apiClient('/roadmap/from-document', {
      method: 'POST',
      body: formData,
    });
  },

  getJobStatus: async (jobId: string) => {
    return apiClient(`/roadmap/jobs/${jobId}`);
  },

  extractPrompt: async (data: { title?: string; raw_text?: string; source_url?: string }) => {
    return apiClient('/roadmap/extract-prompt', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  importJson: async (data: {
    title: string;
    target_role?: string;
    weekly_hours?: number;
    modules: any[];
  }): Promise<Roadmap> => {
    return apiClient('/roadmap/import-json', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
