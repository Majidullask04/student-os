import { apiClient } from './client';

export interface AIProvider {
  id: string;
  provider: 'openrouter' | 'gemini' | 'groq' | 'openai' | 'ollama';
  key_last4: string;
  base_url?: string;
  default_model: string;
  is_active: boolean;
  last_verified_at?: string;
  created_at: string;
}

export interface ApiTokenInfo {
  id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  last_used_at?: string;
  created_at: string;
}

export const providersApi = {
  listProviders: async (): Promise<AIProvider[]> => {
    return apiClient('/providers');
  },

  saveBYOK: async (data: {
    provider: string;
    api_key?: string;
    base_url?: string;
    default_model?: string;
  }) => {
    return apiClient('/providers/byok', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  testConnection: async (data: {
    provider: string;
    api_key?: string;
    base_url?: string;
    model?: string;
  }) => {
    return apiClient('/providers/test', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  activateProvider: async (providerId: string) => {
    return apiClient(`/providers/${providerId}/activate`, {
      method: 'POST',
    });
  },

  deleteProvider: async (providerId: string) => {
    return apiClient(`/providers/${providerId}`, {
      method: 'DELETE',
    });
  },

  startOpenRouterOAuth: async () => {
    return apiClient('/providers/openrouter/start');
  },

  completeOpenRouterOAuth: async (code: string) => {
    return apiClient('/providers/openrouter/callback', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  listTokens: async (): Promise<ApiTokenInfo[]> => {
    return apiClient('/providers/tokens');
  },

  createToken: async (name: string = 'Laptop Agent', scopes: string[] = ['read', 'write']) => {
    return apiClient('/providers/tokens', {
      method: 'POST',
      body: JSON.stringify({ name, scopes }),
    });
  },

  revokeToken: async (tokenId: string) => {
    return apiClient(`/providers/tokens/${tokenId}`, {
      method: 'DELETE',
    });
  },
};
