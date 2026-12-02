import { chunk, diffKeys, isSupportedImage, photoKey, selectFiles } from './plan';

const f = (path: string) => ({ name: path.split('/').pop()!, webkitRelativePath: path });

describe('selectFiles', () => {
  it('garde les images Pays/[Région/]Nom et retire le dossier racine', () => {
    const { candidates, rootCount } = selectFiles([
      f('Racine/France/Erithacus rubecula 1.jpg'),
      f('Racine/France/Bretagne/Parus major 2.JPEG'),
    ]);
    expect(candidates.map((c) => c.filepath)).toEqual([
      'France/Erithacus rubecula 1.jpg',
      'France/Bretagne/Parus major 2.JPEG',
    ]);
    expect(rootCount).toBe(0);
  });

  it('ignore et compte les images à la racine', () => {
    const { candidates, rootCount } = selectFiles([f('Racine/a.jpg'), f('Racine/b.png'), f('Racine/France/c.jpg')]);
    expect(candidates).toHaveLength(1);
    expect(rootCount).toBe(2);
  });

  it('ignore les fichiers cachés et les extensions non supportées sans les compter', () => {
    const { candidates, rootCount } = selectFiles([
      f('Racine/France/.DS_Store'), f('Racine/France/._x.jpg'), f('Racine/France/notes.txt'),
      f('Racine/.hidden.jpg'), f('Racine/France/x.heic'),
    ]);
    expect(candidates).toEqual([]);
    expect(rootCount).toBe(0);
  });

  it('normalise les chemins en NFC', () => {
    const nfd = 'Racine/Réunion/Ile.jpg';
    const { candidates } = selectFiles([f(nfd)]);
    expect(candidates[0].filepath).toBe('Réunion/Ile.jpg');
  });
});

describe('isSupportedImage', () => {
  it.each(['a.jpg', 'a.JPG', 'a.jpeg', 'a.png', 'a.gif', 'a.bmp', 'a.webp'])('accepte %s', (n) => {
    expect(isSupportedImage(n)).toBe(true);
  });
  it.each(['a.tif', 'jpg', '.a.jpg', 'a.jpg.txt'])('refuse %s', (n) => {
    expect(isSupportedImage(n)).toBe(false);
  });
});

describe('diffKeys', () => {
  const c = (filepath: string, hash: string) => ({ file: f(`R/${filepath}`), filepath, hash });

  it('calcule ajouts, modifications (contenu déjà connu, renommage) et suppressions', () => {
    const remote = ['France/a 1.jpg:h1', 'France/b 2.jpg:h2', 'France/old 3.jpg:h3', 'France/gone 4.jpg:h4'];
    const local = [
      c('France/a 1.jpg', 'h1'), // inchangé
      c('France/b 2.jpg', 'h2bis'), // contenu modifié → nouveau hash inconnu = ajout + suppression
      c('France/new 3.jpg', 'h3'), // renommage = modifié
      c('France/c 5.jpg', 'h5'), // nouveau
    ];
    const d = diffKeys(remote, local);
    expect(d.toUpload.map((x) => x.filepath)).toEqual(['France/b 2.jpg', 'France/new 3.jpg', 'France/c 5.jpg']);
    expect(d.toDelete).toEqual(['France/b 2.jpg:h2', 'France/old 3.jpg:h3', 'France/gone 4.jpg:h4']);
    expect(d.summary).toEqual({ added: 2, changed: 1, removed: 2 });
  });

  it('compare les clés après normalisation NFC', () => {
    const d = diffKeys(['Réunion/x.jpg:h'], [c('Réunion/x.jpg', 'h')]);
    expect(d.toUpload).toEqual([]);
    expect(d.toDelete).toEqual([]);
  });

  it('garde les champs supplémentaires des éléments', () => {
    const d = diffKeys([], [{ ...c('F/x.jpg', 'h'), exif: 42 }]);
    expect(d.toUpload[0].exif).toBe(42);
  });
});

describe('photoKey / chunk', () => {
  it('construit la clé chemin:hash', () => {
    expect(photoKey('France/a.jpg', 'abc')).toBe('France/a.jpg:abc');
  });
  it('découpe en lots de 25 par défaut', () => {
    const lots = chunk(Array.from({ length: 60 }, (_, i) => i));
    expect(lots.map((l) => l.length)).toEqual([25, 25, 10]);
    expect(chunk([])).toEqual([]);
  });
});
