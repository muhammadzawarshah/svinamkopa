export const STAFF_JOB_ROLES = [
  { value: 'wedding_planner', label: 'Wedding planner' },
  { value: 'wedding_decorator', label: 'Wedding decorator' },
  { value: 'bridal_assistance', label: 'Bridal assistance' },
  { value: 'ceremony_coordinator', label: 'Ceremony coordinator' },
  { value: 'wedding_photographer', label: 'Wedding photographer' },
  { value: 'other', label: 'Other' },
] as const;

export type StaffJobRole = (typeof STAFF_JOB_ROLES)[number]['value'];
export function staffJobRoleLabel(value?: string | null): string {
  return STAFF_JOB_ROLES.find(role => role.value === value)?.label ?? 'Other';
}
