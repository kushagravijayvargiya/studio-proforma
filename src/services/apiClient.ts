const BASE_URL = '/api';

export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  const headers: HeadersInit = {
    ...options.headers,
  };

  // Only set Content-Type if it's not already set (e.g., for FormData)
  if (!headers['Content-Type'] && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'An error occurred' }));
    throw new Error(errorData.error || `Request failed with status ${response.status}`);
  }

  return response.json();
};
