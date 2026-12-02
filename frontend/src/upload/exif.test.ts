const parse = vi.hoisted(() => vi.fn());
vi.mock('exifr', async (importOriginal) => {
  const actual = (await importOriginal<{ default: { parse: (...a: unknown[]) => unknown } }>()).default;
  parse.mockImplementation((...a: unknown[]) => actual.parse(...a));
  return { default: { ...actual, parse } };
});

import { pickDate, readExif, toExifDateString, toExifInfo } from './exif';

describe('toExifDateString', () => {
  it('formate une Date (heure locale) au format EXIF', () => {
    expect(toExifDateString(new Date(2023, 4, 7, 8, 9, 10))).toBe('2023:05:07 08:09:10');
  });
  it('accepte les chaînes EXIF ou ISO', () => {
    expect(toExifDateString('2021:12:31 23:59:58')).toBe('2021:12:31 23:59:58');
    expect(toExifDateString('2021-12-31T23:59:58')).toBe('2021:12:31 23:59:58');
  });
  it('rejette les valeurs vides ou invalides', () => {
    expect(toExifDateString('0000:00:00 00:00:00')).toBeNull();
    expect(toExifDateString(new Date('x'))).toBeNull();
    expect(toExifDateString(undefined)).toBeNull();
  });
});

describe('pickDate', () => {
  it('préfère DateTimeOriginal, puis CreateDate/Digitized, puis ModifyDate', () => {
    expect(pickDate({ ModifyDate: '2020:01:01 00:00:00', DateTimeOriginal: '2019:01:01 00:00:00' }))
      .toBe('2019:01:01 00:00:00');
    expect(pickDate({ ModifyDate: '2020:01:01 00:00:00', CreateDate: '2018:01:01 00:00:00' }))
      .toBe('2018:01:01 00:00:00');
    expect(pickDate({ DateTimeDigitized: '2017:01:01 00:00:00', DateTime: '2020:01:01 00:00:00' }))
      .toBe('2017:01:01 00:00:00');
    expect(pickDate({ DateTime: '2016:01:01 00:00:00' })).toBe('2016:01:01 00:00:00');
    expect(pickDate({})).toBeNull();
  });
});

describe('toExifInfo', () => {
  it('reprend latitude/longitude calculées par exifr', () => {
    expect(toExifInfo({ latitude: 48.1, longitude: -1.6 })).toEqual({ datetime: null, latitude: 48.1, longitude: -1.6 });
  });
  it('ignore un GPS incomplet ou nul', () => {
    expect(toExifInfo({ latitude: 48.1 }).latitude).toBeNull();
    expect(toExifInfo({ latitude: 0, longitude: 0 }).latitude).toBeNull();
    expect(toExifInfo(undefined)).toEqual({ datetime: null, latitude: null, longitude: null });
  });
});

describe('readExif', () => {

  it('renvoie des nulls sur un fichier sans EXIF', async () => {
    const info = await readExif(new Uint8Array([1, 2, 3, 4]).buffer);
    expect(info).toEqual({ datetime: null, latitude: null, longitude: null });
  });

  it('utilise exifr et normalise sa sortie', async () => {
    parse.mockResolvedValueOnce({
      DateTimeOriginal: new Date(2024, 0, 2, 3, 4, 5), latitude: 45.5, longitude: 4.8,
    });
    await expect(readExif(new ArrayBuffer(8))).resolves.toEqual({
      datetime: '2024:01:02 03:04:05', latitude: 45.5, longitude: 4.8,
    });
  });

  it('ne lève jamais', async () => {
    parse.mockRejectedValueOnce(new Error('corrompu'));
    await expect(readExif(new ArrayBuffer(8))).resolves.toEqual({ datetime: null, latitude: null, longitude: null });
  });
});
