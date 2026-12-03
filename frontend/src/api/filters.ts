import { api } from './client';

export interface FilterQuery {
  field: 'continent' | 'country' | 'region' | 'year' | 'kingdom' | 'phylum' | 'class' | 'order' | 'family';
  continent?: string;
  country?: string;
  region?: string;
  year?: number | string;
  kingdom?: string;
  phylum?: string;
  class?: string;
  order?: string;
}

export const Filters = {
  options: (q: FilterQuery) =>
    api.get<{ options: string[]; hasEmpty?: boolean }>('/api/filter-options', q),
};
