export interface ExifInfo {
  /** Format EXIF brut `YYYY:MM:DD HH:MM:SS`, attendu par le serveur. */
  datetime: string | null;
  latitude: number | null;
  longitude: number | null;
}

const EMPTY: ExifInfo = { datetime: null, latitude: null, longitude: null };
const DATE_TAGS = [
  'DateTimeOriginal',
  'CreateDate', 'DateTimeDigitized',
  'ModifyDate', 'DateTime',
] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** Convertit une date EXIF (Date « locale » d'exifr ou chaîne) au format EXIF brut. */
export function toExifDateString(v: unknown): string | null {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return `${v.getFullYear()}:${pad(v.getMonth() + 1)}:${pad(v.getDate())} `
      + `${pad(v.getHours())}:${pad(v.getMinutes())}:${pad(v.getSeconds())}`;
  }
  if (typeof v === 'string') {
    const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(v.trim());
    if (m && m[1] !== '0000') return `${m[1]}:${m[2]}:${m[3]} ${m[4]}:${m[5]}:${m[6]}`;
  }
  return null;
}

/** Premier tag de date présent selon l'ordre de priorité (Original → Digitized → DateTime). */
export function pickDate(tags: Record<string, unknown>): string | null {
  for (const tag of DATE_TAGS) {
    const d = toExifDateString(tags[tag]);
    if (d) return d;
  }
  return null;
}

function finite(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Normalise la sortie d'exifr (`latitude`/`longitude` calculés). */
export function toExifInfo(tags: Record<string, unknown> | null | undefined): ExifInfo {
  if (!tags) return EMPTY;
  const latitude = finite(tags.latitude);
  const longitude = finite(tags.longitude);
  const hasGps = latitude != null && longitude != null && !(latitude === 0 && longitude === 0);
  return {
    datetime: pickDate(tags),
    latitude: hasGps ? latitude : null,
    longitude: hasGps ? longitude : null,
  };
}

/** Lit date + GPS (jpeg/png/webp/heic…). Ne lève jamais : renvoie des nulls. */
export async function readExif(source: ArrayBuffer | Blob): Promise<ExifInfo> {
  try {
    // Chargé à la demande : hors du bundle principal.
    const { default: exifr } = await import('exifr');
    const tags = await exifr.parse(source, {
      tiff: true, exif: true, gps: true,
      ifd1: false, interop: false, xmp: false, icc: false, iptc: false, jfif: false, ihdr: false,
      pick: [...DATE_TAGS, 'GPSLatitude', 'GPSLatitudeRef', 'GPSLongitude', 'GPSLongitudeRef'],
    });
    return toExifInfo(tags);
  } catch {
    return EMPTY;
  }
}
