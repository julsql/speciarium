import { EXACT_PRECISION, groupByCoordinates, mergeNearby } from './mapClusters';

type P = { id: number; lat: number; lng: number };
const coords = (p: P) => ({ lat: p.lat, lng: p.lng });
// Projection fictive : 1 degré = `scale` pixels (simule le niveau de zoom).
const projector = (scale: number) => (lat: number, lng: number) => ({ x: lng * scale, y: -lat * scale });

const photos: P[] = [
  { id: 1, lat: 48.0, lng: 2.0 },
  { id: 2, lat: 48.0, lng: 2.0 },
  { id: 3, lat: 48.1, lng: 2.1 },
  { id: 4, lat: -33.9, lng: 18.4 },
];

describe('groupByCoordinates', () => {
  it('regroupe les photos prises au même point', () => {
    const groups = groupByCoordinates(photos, coords);
    expect(groups.map((g) => g.items.map((p) => p.id))).toEqual([[1, 2], [3], [4]]);
  });
});

describe('mergeNearby', () => {
  const groups = groupByCoordinates(photos, coords);

  it('dézoomé : les points proches fusionnent, pas les lointains', () => {
    const clusters = mergeNearby(groups, projector(10), 40);
    expect(clusters).toHaveLength(2);
    expect(clusters[0].items.map((p) => p.id)).toEqual([1, 2, 3]);
  });

  it('zoomé : chaque point reste séparé', () => {
    expect(mergeNearby(groups, projector(10_000), 40)).toHaveLength(3);
  });

  it('centre pondéré par le nombre de photos et clé stable', () => {
    const [merged] = mergeNearby(groups, projector(10), 40);
    expect(merged.lat).toBeCloseTo((48 * 2 + 48.1) / 3);
    expect(merged.key).toBe(mergeNearby([...groups].reverse(), projector(10), 40)[0].key);
  });
});

describe('Tout étendre (précision exacte)', () => {
  it('un point par coordonnée exacte : seules les photos au même endroit sont groupées', () => {
    const pts = [
      { lat: 45.1234567, lng: 5.1 },
      { lat: 45.1234567, lng: 5.1 },
      { lat: 45.1234568, lng: 5.1 }, // ~1 cm plus loin : point à part
      { lat: 45.12346, lng: 5.1 },
    ];
    const groups = groupByCoordinates(pts, (p) => p, EXACT_PRECISION);
    expect(groups.map((g) => g.items.length)).toEqual([2, 1, 1]);
  });
});
