import { api } from './client';
import type { UploadHistoryDto } from '../types/api';

export const Profile = {
  /** Colonnes visibles du tableau des espèces (écarts aux défauts), enregistrées en base. */
  updateSpeciesColumns: (columns: Record<string, boolean>) =>
    api.put<Record<string, boolean>>('/api/profile/species-columns', columns),
  uploads: () => api.get<UploadHistoryDto[]>('/api/profile/uploads'),
  updateUsername: (username: string) =>
    api.patch<{ username: string }>('/api/profile/username', { username }),
  updateEmail: (email: string) =>
    api.patch<{ email: string }>('/api/profile/email', { email }),
  updatePassword: (oldPassword: string, newPassword: string) =>
    api.patch<void>('/api/profile/password', { oldPassword, newPassword }),
  deleteAccount: (password: string) =>
    api.post<void>('/api/profile/delete', { password }),
};
