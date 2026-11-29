import { apiClient } from './client';
import { Project } from '../types';

export const projectsApi = {
  listProjects: async (): Promise<Project[]> => {
    return apiClient('/projects');
  },

  getProject: async (id: string): Promise<Project> => {
    return apiClient(`/projects/${id}`);
  },

  createProject: async (data: Partial<Project>) => {
    return apiClient('/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateProject: async (id: string, data: Partial<Project>) => {
    return apiClient(`/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  deleteProject: async (id: string) => {
    return apiClient(`/projects/${id}`, {
      method: 'DELETE',
    });
  },

  generateProject: async (data: { role?: string; skills?: string[]; difficulty?: string; topic?: string }) => {
    return apiClient('/projects/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  toggleMilestone: async (projectId: string, milestoneId: string, isCompleted: boolean) => {
    return apiClient(`/projects/${projectId}/milestones/${milestoneId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_completed: isCompleted }),
    });
  },
};
