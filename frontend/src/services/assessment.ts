import { apiClient } from './client';

export const assessmentApi = {
  generateAssessment: async (topic: string, difficulty: string = 'Intermediate') => {
    return apiClient('/assessment/generate', {
      method: 'POST',
      body: JSON.stringify({ topic, difficulty }),
    });
  },

  submitAssessment: async (data: { assessment_id?: string; topic: string; answers: Record<string, any> }) => {
    return apiClient('/assessment/submit', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getHistory: async () => {
    return apiClient('/assessment/history');
  },
};
