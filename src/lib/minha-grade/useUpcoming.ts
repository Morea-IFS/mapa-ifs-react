'use client';

import { useEffect, useState } from 'react';
import type { SessionWithRoom } from '@/lib/horarios/api';
import { loadWeeklySessions, nextCampusSession, selectedSessions } from './grade';
import { readSubjects } from './store';
import { usePublishedSchedule } from './usePublishedSchedule';

export function useUpcoming(userId: string | undefined) {
  const published = usePublishedSchedule(Boolean(userId));
  const { semester, revision, activatedAt } = published.data ?? {};
  const [result, setResult] = useState<{ key: string; sessions: SessionWithRoom[]; failed: boolean } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const key = userId && revision ? `${userId}|${revision}` : null;

  useEffect(() => {
    if (!userId || !semester || !revision || !activatedAt || !key) return;
    let cancelled = false;
    const schedule = { semester, revision, activatedAt };
    void (async () => {
      try {
        const subjects = await readSubjects(userId, schedule);
        const classes = [...new Set(subjects.map((subject) => subject.class_code))];
        if (cancelled) return;
        const sessions = await loadWeeklySessions(classes, schedule);
        if (!cancelled) setResult({ key, sessions: selectedSessions(sessions, subjects), failed: false });
      } catch {
        if (!cancelled) setResult({ key, sessions: [], failed: true });
      }
    })();
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [userId, key, semester, revision, activatedAt]);

  const current = result?.key === key ? result : null;
  return {
    lesson: current ? nextCampusSession(current.sessions, now) : null,
    failed: Boolean(published.error || current?.failed),
  };
}
