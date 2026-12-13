import apiClient from './apiClient';

export async function fetchStats({ signal } = {}) {
  const response = await apiClient.get('/stats', { signal });
  return response.data.data;
}
