import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('civicshield_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !window.location.pathname.startsWith('/login')) {
      const hadToken = Boolean(localStorage.getItem('civicshield_token'));
      if (hadToken) {
        localStorage.removeItem('civicshield_token');
        localStorage.removeItem('civicshield_user');
      }
    }
    return Promise.reject(err);
  }
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: { message?: string; details?: Array<{ message: string }> } } | undefined;
    if (data?.error?.details?.length) {
      return data.error.details.map((d) => d.message).join(' • ');
    }
    if (data?.error?.message) return data.error.message;
  }
  return (err as Error)?.message || fallback;
}
