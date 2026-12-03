/**
 * Regroupement des points de la carte selon le zoom : deux points dont les
 * positions à l'écran sont à moins de `radiusPx` pixels fusionnent.
 */
export interface GeoGroup<T> {
  lat: number;
  lng: number;
  items: T[];
}

export interface PixelPoint {
  x: number;
  y: number;
}

export interface MergedCluster<T> extends GeoGroup<T> {
  /** Identifiant stable : clés des groupes fusionnés. */
  key: string;
}

/** Groupes de points aux mêmes coordonnées (arrondies à `precision` décimales). */
export function groupByCoordinates<T>(
  items: T[],
  coords: (item: T) => { lat: number; lng: number },
  precision = 4,
): GeoGroup<T>[] {
  const groups = new Map<string, GeoGroup<T>>();
  for (const item of items) {
    const { lat, lng } = coords(item);
    const key = `${lat.toFixed(precision)}_${lng.toFixed(precision)}`;
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { lat, lng, items: [item] });
  }
  return [...groups.values()];
}

/**
 * Fusion gloutonne : les groupes les plus fournis servent d'ancre, les autres
 * rejoignent la première ancre à moins de `radiusPx`. Le centre affiché est la
 * moyenne des positions pondérée par le nombre d'éléments.
 */
export function mergeNearby<T>(
  groups: GeoGroup<T>[],
  project: (lat: number, lng: number) => PixelPoint,
  radiusPx: number,
): MergedCluster<T>[] {
  const sorted = [...groups].sort((a, b) => b.items.length - a.items.length);
  const clusters: { anchor: PixelPoint; members: GeoGroup<T>[] }[] = [];
  for (const group of sorted) {
    const p = project(group.lat, group.lng);
    const target = clusters.find((c) => Math.hypot(c.anchor.x - p.x, c.anchor.y - p.y) <= radiusPx);
    if (target) target.members.push(group);
    else clusters.push({ anchor: p, members: [group] });
  }
  return clusters.map(({ members }) => {
    const total = members.reduce((n, g) => n + g.items.length, 0);
    return {
      lat: members.reduce((s, g) => s + g.lat * g.items.length, 0) / total,
      lng: members.reduce((s, g) => s + g.lng * g.items.length, 0) / total,
      items: members.flatMap((g) => g.items),
      key: members.map((g) => `${g.lat},${g.lng}`).sort().join('|'),
    };
  });
}

/** Précision « exacte » (~1 cm) : seules les photos aux mêmes coordonnées partagent un point. */
export const EXACT_PRECISION = 7;
