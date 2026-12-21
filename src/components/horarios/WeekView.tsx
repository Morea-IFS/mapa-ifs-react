'use client';

import { useId, useState } from 'react';
import { defaultWeekday, WEEKDAYS_LONG, WEEKDAYS_SHORT, toMinutes, weekdayOf } from '@/lib/horarios/time';
import SessionCard, { type CardSession, type DescribeSession } from './SessionCard';

/**
 * A semana de aulas em abas ou em cinco colunas, conforme a largura disponível.
 */
export default function WeekView({
  sessions, show, now, emptyDay, describe, initialDay,
}: { sessions: CardSession[]; show: 'classes' | 'room'; now: Date; emptyDay: string; describe?: DescribeSession; initialDay?: number }) {
  const id = useId();
  const [day, setDay] = useState(() => initialDay ?? defaultWeekday(now));
  const today = weekdayOf(now);
  const byDay = (d: number) => sessions.filter((s) => s.weekday === d).sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

  return (
    <div className="mero-week">
      <div role="tablist" aria-label="Dia da semana" className="mero-week-tabs mero-tab-list mb-3 grid grid-cols-5 gap-1">
        {WEEKDAYS_SHORT.map((label, i) => {
          const d = i + 1;
          const n = byDay(d).length;
          return (
            <button
              key={label}
              role="tab"
              id={`${id}-tab-${d}`}
              aria-selected={day === d}
              aria-controls={`${id}-panel-${d}`}
              type="button"
              onClick={() => setDay(d)}
              className="mero-tab-button flex min-h-14 flex-col items-center justify-center text-sm font-semibold"
            >
              <span>{label}</span>
              <span className="text-[11px] font-normal">{today === d ? 'hoje' : `${n} ${n === 1 ? 'aula' : 'aulas'}`}</span>
            </button>
          );
        })}
      </div>

      <div className="mero-week-days grid gap-3">
        {WEEKDAYS_LONG.map((name, i) => {
          const d = i + 1;
          const list = byDay(d);
          return (
            <section
              key={name}
              role="tabpanel"
              id={`${id}-panel-${d}`}
              aria-labelledby={`${id}-tab-${d}`}
              data-selected={day === d}
              className="mero-week-day min-w-0"
            >
              <h3 className="mero-week-day-title mb-2">
                <span className="mero-room-code px-2 py-1.5" aria-current={today === d ? 'date' : undefined}>
                  {name}{today === d ? ' (hoje)' : ''}
                </span>
              </h3>
              {list.length === 0 ? (
                <p className="rounded-md border border-dashed border-borda p-4 text-sm text-texto-secundario">{emptyDay}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {list.map((s, k) => (
                    <SessionCard key={`${s.startTime}-${s.room?.id ?? ''}-${k}`} session={s} show={show} now={now} describe={describe} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
