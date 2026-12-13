import apiClient from './apiClient';

export async function fetchFixes({ signal } = {}) {
  const response = await apiClient.get('/fixes', { signal });
  return response.data.data.fixes;
}

export async function searchFixes(query, { signal } = {}) {
  const response = await apiClient.get('/fixes/search', {
    params: { q: query },
    signal,
  });
  return response.data.data.fixes;
}

export async function fetchFixById(id, { signal } = {}) {
  const response = await apiClient.get(`/fixes/${id}`, { signal });
  return response.data.data.fix;
}

export async function createFix(payload) {
  const response = await apiClient.post('/fixes', payload);
  return response.data.data.fix;
}

export async function updateFix(id, payload) {
  const response = await apiClient.put(`/fixes/${id}`, payload);
  return response.data.data.fix;
}

export async function deleteFix(id) {
  const response = await apiClient.delete(`/fixes/${id}`);
  return response.data.data;
}

export async function toggleFixUpvote(id) {
  const response = await apiClient.post(`/fixes/${id}/upvote`);
  return response.data.data;
}

export async function fetchFixComments(id, { signal } = {}) {
  const response = await apiClient.get(`/fixes/${id}/comments`, { signal });
  return response.data.data.comments;
}

export async function createFixComment(id, { text }) {
  const response = await apiClient.post(`/fixes/${id}/comments`, { text });
  return response.data.data.comment;
}
