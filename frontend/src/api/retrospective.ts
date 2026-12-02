import { api } from './client';

export interface RetrospectiveDto {
  year: number;
  username: string;
  totalPhotos: number;
  longestStreak: number;
  currentStreak: number;
  topLocations: { locationName: string; count: number }[];
  topClasses: { className: string; count: number }[];
  topCommonUser: { username: string; commonSpeciesCount: number; commonCountriesCount: number } | null;
  photosPerMonth: { month: number; count: number }[];
  shareToken: string | null;
}

export interface SeasonDto {
  inSeason: boolean;
  year: number;
}

export const Retrospective = {
  season: () => api.get<SeasonDto>('/api/retrospective/season'),
  mine: () => api.get<RetrospectiveDto>('/api/retrospective'),
  shared: (token: string) =>
    api.get<RetrospectiveDto>(`/api/retrospective/shared/${encodeURIComponent(token)}`),
  regenerate: () => api.post<{ shareToken: string }>('/api/retrospective/regenerate'),
};

/** Chemin public d'une rétrospective partagée (compatible avec les liens Django). */
export function sharedPath(token: string): string {
  return `/profile/retrospective/${token}`;
}
