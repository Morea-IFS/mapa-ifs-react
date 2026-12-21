'use client';

import { useEffect, useState } from 'react';
import { getPeriods, type SessionWithRoom } from '@/lib/horarios/api';
import { loadWeeklySessions, nextCampusSession, selectedSessions } from './grade';
import { readSubjects } from './store';

export function useUpcoming(userId: string | undefined) {
  const [result, setResult] = useState<{ userId: string; sessions: SessionWithRoom[]; failed: boolean } | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    async function load(id: string) {
      try {
        const { semester } = await getPeriods();
        const subjects = await readSubjects(id, semester);
        const classes = [...new Set(subjects.map((subject) => subject.class_code))];
        if (cancelled) return;
        const sessions = await loadWeeklySessions(classes, semester);
        if (!cancelled) setResult({ userId: id, sessions: selectedSessions(sessions, subjects), failed: false });
      } catch {
        if (!cancelled) setResult({ userId: id, sessions: [], failed: true });
      }
    }
    void load(userId);
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [userId]);

  const current = result?.userId === userId ? result : null;
  return {
    lesson: current ? nextCampusSession(current.sessions, now) : null,
    failed: current?.failed ?? false,
  };
}
