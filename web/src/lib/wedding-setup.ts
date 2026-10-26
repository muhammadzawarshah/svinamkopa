import type { WeddingSetup } from './platform-api';

export function isWeddingSetupComplete(setup: WeddingSetup | null | undefined): boolean {
  return !!setup && setup.total > 0 && setup.ready === setup.total;
}
export const setupEditorSections: Record<string, string> = {
  names: 'settings', schedule: 'events', family: 'family', gallery: 'gallery',
  gifts: 'payments', stream: 'settings', travel: 'settings',
};
