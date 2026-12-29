import { api } from './client';
import type { ExamCatalogue, ExamConfig } from '../examConfig';

export const examConfigApi = {
  async catalogue(): Promise<ExamCatalogue> {
    return (await api.get('/exam-config')).data;
  },
  async exam(examId: string): Promise<ExamConfig> {
    return (await api.get(`/exam-config/${encodeURIComponent(examId)}`)).data;
  },
};
