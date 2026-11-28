import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const defaultApiUrl = import.meta.env.DEV
  ? 'http://localhost:5000/api'
  : 'https://peervo.onrender.com/api';

const API = axios.create({
  baseURL: configuredApiUrl || defaultApiUrl,
  withCredentials: true,
  headers: { 'X-Peervo-Request': '1' },
});

export default API;
