import axios from 'axios';

const API = axios.create({
  // Use the frontend origin in both environments. Vite proxies /api locally,
  // and Vercel rewrites it to Render in production, keeping auth cookies first-party.
  baseURL: '/api',
  withCredentials: true,
  headers: { 'X-Peervo-Request': '1' },
});

export default API;
