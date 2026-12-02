import { shareOrCopy } from './share';

const data = { title: 't', text: 'x', url: 'https://ex.test/r/abc' };

function fakeNav(over: Partial<Navigator>): Navigator {
  return over as Navigator;
}

describe('shareOrCopy', () => {
  it('utilise le partage natif quand il est disponible', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    expect(await shareOrCopy(data, fakeNav({ share }))).toBe('shared');
    expect(share).toHaveBeenCalledWith(data);
  });

  it('annulation silencieuse', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error(), { name: 'AbortError' }));
    expect(await shareOrCopy(data, fakeNav({ share }))).toBe('aborted');
  });

  it('copie le lien sans Web Share API', async () => {
    vi.stubGlobal('isSecureContext', true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    const nav = fakeNav({ clipboard: { writeText } as unknown as Clipboard });
    expect(await shareOrCopy(data, nav)).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(data.url);
    vi.unstubAllGlobals();
  });

  it('se rabat sur la copie si le partage échoue', async () => {
    vi.stubGlobal('isSecureContext', true);
    const share = vi.fn().mockRejectedValue(new Error('boom'));
    const writeText = vi.fn().mockResolvedValue(undefined);
    const nav = fakeNav({ share, clipboard: { writeText } as unknown as Clipboard });
    expect(await shareOrCopy(data, nav)).toBe('copied');
    vi.unstubAllGlobals();
  });

  it('échec si aucune copie possible', async () => {
    vi.stubGlobal('isSecureContext', false);
    document.execCommand = vi.fn().mockReturnValue(false);
    expect(await shareOrCopy(data, fakeNav({}))).toBe('failed');
    vi.unstubAllGlobals();
  });
});
