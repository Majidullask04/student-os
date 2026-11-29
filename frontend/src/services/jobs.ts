import { apiClient } from './client';
import { Job } from '../types';

export const jobsApi = {
  listJobs: async (): Promise<Job[]> => {
    return apiClient('/jobs');
  },

  analyzeJobFit: async (jobId: string) => {
    return apiClient('/jobs/analyze', {
      method: 'POST',
      body: JSON.stringify({ jobId, job_id: jobId }),
    });
  },

  parseJD: async (data: { job_description: string; target_role?: string; role_title?: string; company?: string }) => {
    return apiClient('/jobs/parse-jd-and-adapt', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  tailorResume: async (data: { job_id?: string; job_description?: string }) => {
    return apiClient('/jobs/tailor', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  interviewPrep: async (data: { job_id?: string; job_title?: string; topics?: string[] }) => {
    return apiClient('/jobs/interview-prep', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  listApplications: async () => {
    return apiClient('/jobs/applications');
  },

  createApplication: async (data: { job_id: string; status?: string; notes?: string }) => {
    return apiClient('/jobs/applications', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateApplication: async (appId: string, data: { status?: string; notes?: string }) => {
    return apiClient(`/jobs/applications/${appId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  deleteApplication: async (appId: string) => {
    return apiClient(`/jobs/applications/${appId}`, {
      method: 'DELETE',
    });
  },
};
