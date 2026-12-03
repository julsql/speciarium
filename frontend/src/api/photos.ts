import { api } from './client';
import type { Paginated, PhotoDto } from '../types/api';

export interface PhotoQuery {
  search?: string;
  latin_name?: string;
  french_name?: string;
  details?: string;
  start_date?: string;
  end_date?: string;
  kingdom?: string;
  phylum?: string;
  class_field?: string;
  order_field?: string;
  family?: string;
  continent?: string;
  country?: string;
  region?: string;
  /** Année, ou EMPTY_FILTER pour « non renseignée ». */
  year?: number | string;
  species_id?: number;
  upload_action_id?: string;
  page?: number;
  per_page?: number;
  /** Toute la liste, sans pagination. */
  all?: boolean;
}

export const Photos = {
  list: (q: PhotoQuery = {}) => api.getCached<Paginated<PhotoDto>>('/api/photos', q),
  peekList: (q: PhotoQuery = {}) => api.peek<Paginated<PhotoDto>>('/api/photos', q),
  /** Clés `chemin:sha256` de la collection (lues avant toute suppression). */
  hashes: (collectionId: number) =>
    api.get<{ keys: string[] }>('/api/photos/hash', { collection_id: collectionId }),
  /** Épingle une photo : vignette de son espèce dans le tableau. */
  pin: (id: number) => api.put(`/api/photos/${id}/pin`),
  unpin: (id: number) => api.del(`/api/photos/${id}/pin`),
};
