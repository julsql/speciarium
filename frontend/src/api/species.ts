import { api } from './client';
import type { ComparisonResult, Paginated, PhotoDto, SpeciesRowDto } from '../types/api';

export interface SpeciesQuery {
  collection_id?: number;
  search?: string;
  latin_name?: string;
  french_name?: string;
  kingdom?: string;
  phylum?: string;
  class_field?: string;
  order_field?: string;
  family?: string;
  /** Année, ou EMPTY_FILTER pour « non renseignée ». */
  year?: number | string;
  start_date?: string;
  end_date?: string;
  continent?: string;
  country?: string;
  region?: string;
  details?: string;
  latitude?: number;
  longitude?: number;
  sort?: string;
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
  /** Toute la liste, sans pagination. */
  all?: boolean;
  /** Renvoie la page contenant cette espèce. */
  focus_id?: number;
}

export const Species = {
  list: (q: SpeciesQuery = {}) => api.getCached<Paginated<SpeciesRowDto>>('/api/species', q),
  peekList: (q: SpeciesQuery = {}) => api.peek<Paginated<SpeciesRowDto>>('/api/species', q),
  get: (id: number) => api.get<SpeciesRowDto>(`/api/species/${id}`),
  photos: (id: number) => api.get<PhotoDto[]>(`/api/species/${id}/photos`),
  grouped: (
    by: string,
    compareWith: number[] = [],
    q: Omit<SpeciesQuery, 'sort' | 'direction' | 'page' | 'per_page'> = {},
    /** `photos` : les lignes comptent les photos (Mes photos) au lieu des espèces. */
    count?: 'photos',
  ) => api.getCached<ComparisonResult>('/api/species/grouped', groupedParams(by, compareWith, q, count)),
  peekGrouped: (
    by: string,
    compareWith: number[] = [],
    q: Omit<SpeciesQuery, 'sort' | 'direction' | 'page' | 'per_page'> = {},
    count?: 'photos',
  ) => api.peek<ComparisonResult>('/api/species/grouped', groupedParams(by, compareWith, q, count)),
};

function groupedParams(by: string, compareWith: number[], q: object, count?: 'photos') {
  return {
    by,
    compare_with: compareWith.length > 0 ? compareWith.join(',') : undefined,
    count,
    ...q,
  };
}
