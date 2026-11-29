import { supabase } from '../lib/supabase';

const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');

let cachedToken: string | null = null;

// Keep token synced with Supabase Auth
supabase.auth.onAuthStateChange((_event, session) => {
  cachedToken = session?.access_token ?? null;
});

export async function getAuthHeader(): Promise<Record<string, string>> {
  if (!cachedToken) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        cachedToken = session.access_token;
      }
    } catch {
      // Ignore
    }
  }

  // Also check localStorage fallback if stored by login
  if (!cachedToken) {
    cachedToken = localStorage.getItem('student_os_auth_token');
  }

  return cachedToken ? { Authorization: `Bearer ${cachedToken}` } : {};
}

export function setAuthToken(token: string | null) {
  cachedToken = token;
  if (token) {
    localStorage.setItem('student_os_auth_token', token);
  } else {
    localStorage.removeItem('student_os_auth_token');
  }
}

export async function apiClient<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  // Ensure we use /api/v1 prefix if not already present
  let url = `${BASE_URL}${cleanEndpoint}`;
  if (!cleanEndpoint.startsWith('/api/') && !cleanEndpoint.startsWith('/health')) {
    url = `${BASE_URL}/api/v1${cleanEndpoint}`;
  }

  const authHeader = await getAuthHeader();
  const headers: Record<string, string> = {
    ...authHeader,
    ...(options.headers as Record<string, string> || {}),
  };

  // Only set Content-Type if not FormData (browser sets boundary for FormData)
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorDetail = `HTTP ${response.status} ${response.statusText}`;
    try {
      const errorJson = await response.json();
      errorDetail = errorJson.detail || errorJson.message || errorDetail;
    } catch {
      // Keep default error text
    }
    throw new Error(errorDetail);
  }

  // Handle empty or 204 No Content
  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}
