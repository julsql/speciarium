/** Commentaires des photos d'une espèce, sans doublons ni vides, dans l'ordre des photos. */
export function photoComments(photos: { details?: string | null }[]): string[] {
  return [...new Set(photos.map((p) => (p.details ?? '').trim()).filter(Boolean))];
}

