import { fitWithin, sha256Hex } from './image';

describe('fitWithin', () => {
  it('ramène le plus grand côté à 1000 px en gardant le ratio', () => {
    expect(fitWithin(4000, 3000, 1000)).toEqual({ width: 1000, height: 750 });
    expect(fitWithin(3000, 4000, 1000)).toEqual({ width: 750, height: 1000 });
  });
  it('ne agrandit pas les petites images', () => {
    expect(fitWithin(800, 600, 1000)).toEqual({ width: 800, height: 600 });
  });
});

describe('sha256Hex', () => {
  it('calcule le hash hexadécimal', async () => {
    const buf = new TextEncoder().encode('abc').buffer as ArrayBuffer;
    expect(await sha256Hex(buf)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
