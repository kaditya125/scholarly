import { api } from './client';
import { Notebook, DocumentSource, LearningAsset, KGNode, KGEdge } from '../../types';

export const notebooksApi = {
  async getNotebooks(): Promise<Notebook[]> {
    const response = await api.get('/notebooks');
    return response.data;
  },

  async createNotebook(title: string, color: string): Promise<Notebook> {
    const response = await api.post('/notebooks', { title, color });
    return response.data;
  },

  async deleteNotebook(notebookId: string): Promise<void> {
    await api.delete(`/notebooks/${notebookId}`);
  },

  async getSources(notebookId: string): Promise<DocumentSource[]> {
    const response = await api.get(`/notebooks/${notebookId}/sources`);
    return response.data;
  },

  async uploadSource(notebookId: string, file: File, onUploadProgress?: (progressEvent: any) => void, signal?: AbortSignal): Promise<DocumentSource> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/notebooks/${notebookId}/sources`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      },
      onUploadProgress,
      signal
    });
    return response.data;
  },

  /** Saves a source's original file to the device. */
  async downloadSource(notebookId: string, sourceId: string, filename: string): Promise<void> {
    const response = await api.get(`/notebooks/${notebookId}/sources/${sourceId}/file`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Some browsers start reading the blob only after the click returns.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },

  async deleteSource(notebookId: string, sourceId: string): Promise<void> {
    await api.delete(`/notebooks/${notebookId}/sources/${sourceId}`);
  },

  async getAssets(notebookId: string): Promise<LearningAsset[]> {
    const response = await api.get(`/notebooks/${notebookId}/assets`);
    return response.data;
  },

  async getGraph(notebookId: string): Promise<{ nodes: KGNode[], edges: KGEdge[] }> {
    const response = await api.get(`/notebooks/${notebookId}/graph`);
    return response.data;
  }
};
