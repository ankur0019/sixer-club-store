import axios from "axios";

export const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

const client = axios.create({ baseURL: API });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("le_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default client;

// WebSocket URL from backend URL (https -> wss, http -> ws)
export const WS_URL = BACKEND_URL.replace(/^http/, "ws");
