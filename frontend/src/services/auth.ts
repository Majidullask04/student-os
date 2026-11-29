import { apiClient, setAuthToken } from './client';
import { Profile } from '../types';

export const authApi = {
  getProfile: async (): Promise<Profile> => {
    return apiClient('/profiles/me');
  },

  updateProfile: async (data: Partial<Profile>): Promise<Profile> => {
    return apiClient('/profiles/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  completeOnboarding: async (data: any): Promise<Profile> => {
    return apiClient('/profiles/onboarding', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getSkills: async () => {
    return apiClient('/profiles/skills');
  },

  addSkill: async (name: string, category: string = 'General', proficiency: number = 50) => {
    return apiClient('/profiles/skills', {
      method: 'POST',
      body: JSON.stringify({ name, category, proficiency }),
    });
  },

  deleteSkill: async (skillId: string) => {
    return apiClient(`/profiles/skills/${skillId}`, {
      method: 'DELETE',
    });
  },

  login: async (emailOrObj: string | { email: string; password: string }, password?: string) => {
    const email = typeof emailOrObj === 'object' ? emailOrObj.email : emailOrObj;
    const pwd = typeof emailOrObj === 'object' ? emailOrObj.password : (password || '');
    const res = await apiClient('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password: pwd }),
    });
    if (res.token) {
      setAuthToken(res.token);
    }
    return res;
  },

  signup: async (emailOrObj: string | { email: string; password: string; name?: string }, password?: string, name?: string) => {
    const email = typeof emailOrObj === 'object' ? emailOrObj.email : emailOrObj;
    const pwd = typeof emailOrObj === 'object' ? emailOrObj.password : (password || '');
    const fullName = typeof emailOrObj === 'object' ? emailOrObj.name : name;
    const res = await apiClient('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password: pwd, name: fullName }),
    });
    if (res.token) {
      setAuthToken(res.token);
    }
    return res;
  },

  logout: async () => {
    try {
      await apiClient('/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },
};
