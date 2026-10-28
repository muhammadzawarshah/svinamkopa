export const STAFF_JOB_ROLES = [
  { value: 'wedding_planner', label: 'Wedding planner' },
  { value: 'wedding_decorator', label: 'Wedding decorator' },
  { value: 'bridal_assistance', label: 'Bridal assistance' },
  { value: 'ceremony_coordinator', label: 'Ceremony coordinator' },
  { value: 'wedding_photographer', label: 'Wedding photographer' },
  { value: 'other', label: 'Other' },
] as const;

export type PresetStaffJobRole = (typeof STAFF_JOB_ROLES)[number]['value'];
export type StaffJobRole = PresetStaffJobRole | (string & {});

export function isPresetStaffJobRole(value?: string | null): boolean {
  if (!value) return false;
  return STAFF_JOB_ROLES.some(role => role.value !== 'other' && role.value === value);
}

export function staffJobRoleLabel(value?: string | null): string {
  const found = STAFF_JOB_ROLES.find(role => role.value === value);
  if (found) return found.label;
  const trimmed = value?.trim();
  return trimmed ? trimmed : 'Other';
}
