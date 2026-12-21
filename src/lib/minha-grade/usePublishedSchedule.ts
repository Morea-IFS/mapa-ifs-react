'use client';

import { useEffect } from 'react';
import { getPublishedSchedule } from '@/lib/horarios/api';
import { useApi } from '@/lib/horarios/useApi';

export function usePublishedSchedule(enabled: boolean) {
  const result = useApi(enabled ? 'horarios-publicados' : null, getPublishedSchedule);
  const { reload } = result;
  useEffect(() => {
    if (!enabled) return;
    function refresh() {
      if (document.visibilityState === 'visible') reload();
    }
    const timer = setInterval(refresh, 5 * 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, reload]);
  return result;
}
