'use client';
import { useEffect, useState } from 'react';
import { platformApi } from '@/lib/platform-api';
import { cacheWorkspaceColors, readCachedWorkspaceColors, themeCacheKey, validWorkspaceColors, WORKSPACE_THEME_EVENT, type WorkspaceColors } from '@/lib/workspace-theme';

/** Theme state is tagged with the authenticated account. A role/account switch
 * can never reuse the previous organizer's colors, even before fetch settles. */
export function useWorkspaceTheme(userId: string | null) {
  const [state, setState] = useState<{ userId: string; colors: WorkspaceColors | null } | null>(null);
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    let revision = 0;
    const update = (colors: WorkspaceColors | null) => setState({ userId, colors });
    const preview = (event: Event) => {
      const detail = (event as CustomEvent<{ userId: string; colors: unknown }>).detail;
      if (detail?.userId !== userId || (detail.colors !== null && !validWorkspaceColors(detail.colors))) return;
      revision++; update(detail.colors as WorkspaceColors | null);
    };
    const storage = (event: StorageEvent) => { if (event.key === themeCacheKey(userId)) { revision++; update(readCachedWorkspaceColors(userId)); } };
    update(readCachedWorkspaceColors(userId));
    window.addEventListener(WORKSPACE_THEME_EVENT, preview); window.addEventListener('storage', storage);
    const snapshot = revision;
    platformApi.workspaceTheme(controller.signal).then(result => {
      if (!controller.signal.aborted && revision === snapshot) { update(result.colors); cacheWorkspaceColors(userId, result.colors); }
    }).catch(() => { /* The appearance page explains fetch errors; keep any saved local colors here. */ });
    return () => { controller.abort(); window.removeEventListener(WORKSPACE_THEME_EVENT, preview); window.removeEventListener('storage', storage); };
  }, [userId]);
  return state?.userId === userId ? state.colors : null;
}
