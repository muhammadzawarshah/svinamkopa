'use client';

import { useEffect, useState } from 'react';
import { platformApi } from '@/lib/platform-api';
import type { BusinessReport, DashboardKind } from '@/lib/business-dashboard';

type Filters = Parameters<typeof platformApi.businessDashboard>[1];
type Loaded = { key: string; report: BusinessReport | null; error: string };

/**
 * Loads one business dashboard report and keeps it in step with the filters.
 *
 * Every answer is stored with the request it belongs to, so "loading" is simply
 * "the latest answer is for an older request". Nothing has to be reset by hand
 * inside the effect, and a slow answer for old filters can never replace a newer one.
 * The selected day belongs to a report too: new filters clear it automatically.
 */
export function useBusinessReport(kind: DashboardKind, filters: Filters, refresh: number) {
  const key = `${kind}|${JSON.stringify(filters)}|${refresh}`;
  const [loaded, setLoaded] = useState<Loaded>({ key: '', report: null, error: '' });
  const [picked, setPicked] = useState<{ key: string; day: string | null }>({ key: '', day: null });

  useEffect(() => {
    const controller = new AbortController();
    platformApi.businessDashboard(kind, filters, controller.signal)
      .then(report => { if (!controller.signal.aborted) setLoaded({ key, report, error: '' }); })
      .catch(error => { if (!controller.signal.aborted) setLoaded({ key, report: null, error: error instanceof Error ? error.message : 'Could not load dashboard.' }); });
    return () => controller.abort();
  }, [key, kind, filters]);

  const current = loaded.key === key;
  return {
    report: current ? loaded.report : null,
    error: current ? loaded.error : '',
    loading: !current,
    day: picked.key === key ? picked.day : null,
    setDay: (day: string | null) => setPicked({ key, day }),
  };
}
