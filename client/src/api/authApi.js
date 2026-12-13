import apiClient from './apiClient';

export async function loginUser({ email, password }) {
  const response = await apiClient.post('/auth/login', { email, password });
  return response.data.data;
}

export async function registerUser({ name, email, password }) {
  const response = await apiClient.post('/auth/register', { name, email, password });
  return response.data.data;
}

export async function fetchCurrentUser({ signal } = {}) {
  const response = await apiClient.get('/auth/me', { signal });
  return response.data.data;
}
