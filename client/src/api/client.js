import axios from 'axios';

const api = axios.create({
  // Local dev falls back to localhost. A production build falls back to the deployed API,
  // so the live site works even if the VITE_ variables are not set on the host.
  baseURL:
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD
      ? 'https://luckydraw-inky-omega.vercel.app/api'
      : 'http://localhost:5000/api'),
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ld_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Pull a readable message out of any axios error. */
export function getError(err) {
  return err?.response?.data?.message || err?.message || 'Something went wrong';
}

export default api;
