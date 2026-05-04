import { apiClient } from './apiClient';

export const fuelixApi = {
  // Chat Completions
  createChatCompletion: (data: any) => apiClient('/fuelix/v1/chat/completions', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  // Assistants
  listAssistants: (params?: any) => apiClient(`/fuelix/v1/assistants?${new URLSearchParams(params).toString()}`),
  createAssistant: (data: any) => apiClient('/fuelix/v1/assistants', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  getAssistant: (id: string) => apiClient(`/fuelix/v1/assistants/${id}`),
  updateAssistant: (id: string, data: any) => apiClient(`/fuelix/v1/assistants/${id}`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  deleteAssistant: (id: string) => apiClient(`/fuelix/v1/assistants/${id}`, {
    method: 'DELETE',
  }),

  // Files
  uploadFile: (data: FormData) => apiClient('/fuelix/v1/files', {
    method: 'POST',
    body: data,
    headers: { 'Content-Type': 'multipart/form-data' }, // Note: fetch might need boundary for FormData
  }),
  listFiles: () => apiClient('/fuelix/v1/files'),
  getFile: (id: string) => apiClient(`/fuelix/v1/files/${id}`),
  deleteFile: (id: string) => apiClient(`/fuelix/v1/files/${id}`, {
    method: 'DELETE',
  }),

  // Vector Stores
  createVectorStore: (data: any) => apiClient('/fuelix/v1/vector_stores', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  listVectorStores: () => apiClient('/fuelix/v1/vector_stores'),
  getVectorStore: (id: string) => apiClient(`/fuelix/v1/vector_stores/${id}`),
  updateVectorStore: (id: string, data: any) => apiClient(`/fuelix/v1/vector_stores/${id}`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  deleteVectorStore: (id: string) => apiClient(`/fuelix/v1/vector_stores/${id}`, {
    method: 'DELETE',
  }),
  
  // Threads
  getThread: (threadId: string) => apiClient(`/fuelix/v1/threads/${threadId}`),
  listMessages: (threadId: string) => apiClient(`/fuelix/v1/threads/${threadId}/messages`),
  listRuns: (threadId: string) => apiClient(`/fuelix/v1/threads/${threadId}/runs`),
};
