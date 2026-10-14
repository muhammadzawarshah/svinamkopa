// Family members are grouped into the groom's side, the bride's side, and an
// optional "couple" highlight. The admin picks one of these labels per member;
// the public page splits the list using `classifyFamilySide`.

export const FAMILY_SIDES = ["Groom's Family", "Bride's Family", 'Couple', 'Pets'] as const;

export type FamilySideGroup = 'couple' | 'pet' | 'groom' | 'bride' | 'other';

/** Maps a free-text `side` value to a group, tolerant of older/custom labels. */
export function classifyFamilySide(side: string, groomName: string, brideName: string): FamilySideGroup {
  const s = (side ?? '').toLowerCase();
  const groom = groomName.trim().toLowerCase();
  const bride = brideName.trim().toLowerCase();

  if (s.includes('couple')) return 'couple';
  if (s.includes('pet')) return 'pet';
  if (s.includes('groom') || (groom && s.includes(groom))) return 'groom';
  if (s.includes('bride') || (bride && s.includes(bride))) return 'bride';
  return 'other';
}
