import { useEffect, useState } from 'react';
import { Retrospective, type SeasonDto } from '../api/retrospective';

let cache: Promise<SeasonDto> | null = null;

/** Saison de la rétrospective (1er déc. → 1er janv.), chargée une seule fois. */
export function useRetrospectiveSeason(): SeasonDto | null {
  const [season, setSeason] = useState<SeasonDto | null>(null);
  useEffect(() => {
    cache ??= Retrospective.season().catch((e) => {
      cache = null;
      throw e;
    });
    let alive = true;
    cache.then((s) => alive && setSeason(s)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return season;
}
