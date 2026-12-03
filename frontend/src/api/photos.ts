import { api } from './client';
import type { Paginated, PhotoDto } from '../types/api';

export interface PhotoQuery {
  kingdom?: string;
  class_field?: string;
  order_field?: string;
  family?: string;
  continent?: string;
  country?: string;
  region?: string;
  year?: number;
  species_id?: number;
  upload_action_id?: string;
  page?: number;
  per_page?: number;
  /** Toute la liste, sans pagination. */
  all?: boolean;
}

export const Photos = {
  list: (q: PhotoQuery = {}) => api.get<Paginated<PhotoDto>>('/api/photos', q),
  /** Clés `chemin:sha256` de la collection (lues avant toute suppression). */
  hashes: (collectionId: number) =>
    api.get<{ keys: string[] }>('/api/photos/hash', { collection_id: collectionId }),
};
