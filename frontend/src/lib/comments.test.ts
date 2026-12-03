import { photoComments } from './comments';

describe('photoComments', () => {
  it('sans vides ni doublons, dans l’ordre des photos', () => {
    expect(photoComments([
      { details: 'mâle chanteur' }, { details: '' }, { details: '  mâle chanteur ' }, { details: null }, { details: 'au nid' },
    ])).toEqual(['mâle chanteur', 'au nid']);
  });
});
