import axios from 'axios';
import { TOKEN_STORAGE_KEY } from '../utils/authHelpers';

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/register'];

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

function isPublicAuthRequest(url = '') {
  const normalized = String(url).split('?')[0];
  return PUBLIC_AUTH_PATHS.some(
    (path) => normalized === path || normalized.endsWith(path),
  );
}

export function normalizeApiError(error) {
  if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return {
      status: 0,
      message: 'Request canceled.',
      fieldErrors: {},
      isNetworkError: false,
      isCanceled: true,
    };
  }

  if (!error?.response) {
    return {
      status: 0,
      message: 'Unable to reach the FixVault server. Check your connection and try again.',
      fieldErrors: {},
      isNetworkError: true,
      isCanceled: false,
    };
  }

  const { status, data } = error.response;
  const fieldErrors = {};

  if (Array.isArray(data?.errors)) {
    for (const item of data.errors) {
      if (item?.field && item?.message && !fieldErrors[item.field]) {
        fieldErrors[item.field] = item.message;
      }
    }
  }

  const fallbackMessages = {
    400: 'Please check the submitted fields and try again.',
    401: 'Your session is invalid or has expired. Please sign in again.',
    403: 'You do not have permission to perform this action.',
    404: 'The requested resource was not found.',
    500: 'An unexpected server error occurred. Please try again later.',
  };

  return {
    status,
    message: data?.message || fallbackMessages[status] || 'Request failed.',
    fieldErrors,
    isNetworkError: false,
    isCanceled: false,
  };
}

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (isPublicAuthRequest(config.url)) {
    return config;
  }

  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
    config._requestToken = token;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
      return Promise.reject(normalizeApiError(error));
    }

    const status = error?.response?.status;
    const requestUrl = error?.config?.url;
    const requestToken = error?.config?._requestToken;

    if (
      status === 401 &&
      !isPublicAuthRequest(requestUrl) &&
      requestToken &&
      requestToken === localStorage.getItem(TOKEN_STORAGE_KEY) &&
      typeof unauthorizedHandler === 'function'
    ) {
      unauthorizedHandler(requestToken);
    }

    return Promise.reject(normalizeApiError(error));
  },
);

export default apiClient;
