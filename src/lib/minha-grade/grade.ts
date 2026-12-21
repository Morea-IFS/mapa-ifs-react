import { searchSessions, type PublishedSchedule, type Session, type SessionWithRoom } from '@/lib/horarios/api';
import { cardText } from '@/lib/horarios/text';
import { nextSession } from '@/lib/horarios/time';
import { normalizeSearchText } from '@/lib/roomSearch';

export interface Subject {
  class_code: string;
  subject_key: string;
  subject_name: string;
  offering_key: string;
  subject_details: string;
}

export interface SubjectOption {
  subject: Subject;
  legacyKeys: Set<string>;
  meetings: Meeting[];
  sessions: SessionWithRoom[];
}

function subjectTitleKey(title: string): string {
  return normalizeSearchText(title).replace(/^lab /, 'laboratorio ');
}

export function subjectOf(session: Session, classCode: string): Subject {
  const { title, details } = cardText(session.lines, session.classCodes);
  const lines = session.lines.map((line) => line.trim()).filter(Boolean);
  const classIndex = lines.findIndex((line) => session.classCodes.some(
    (code) => normalizeSearchText(code) === normalizeSearchText(line),
  ));
  // Quando o título quebra em duas linhas, ambas vêm antes da turma no PDF.
  const name = (classIndex > 0 ? lines.slice(0, classIndex).join(' ') : title)
    .replace(/^lab\.\s+/i, 'Laboratório ');
  const description = (classIndex > 0 ? lines.slice(classIndex + 1) : details).join(' ');
  const group = /^(?:grupo\s*|g\s*)(\d+)\s*[-–:]?\s*(.*)$/i.exec(description);
  const label = group ? [`Grupo ${group[1]}`, group[2]].filter(Boolean).join(' · ') : description;
  return {
    class_code: classCode,
    subject_name: name,
    subject_key: subjectTitleKey(name),
    offering_key: `detalhes:${normalizeSearchText(label)}`,
    subject_details: label,
  };
}

export function subjectId(subject: Subject): string {
  return JSON.stringify([subject.class_code, subject.subject_key, subject.offering_key]);
}

export async function loadClassSessions(classCode: string, schedule: PublishedSchedule): Promise<SessionWithRoom[]> {
  const rows: SessionWithRoom[] = [];
  for (let page = 1; ; page += 1) {
    const result = await searchSessions({ classCode, page, pageSize: 100 }, schedule.revision);
    if (result.semester !== schedule.semester) throw new Error('Grade atualizada. Recarregue a página.');
    rows.push(...result.data.filter((session) => session.kind === 'CLASS'));
    if (page >= result.meta.totalPages) return rows;
  }
}

export function scheduleSessionKey(session: SessionWithRoom): string {
  const { room, weekday, startTime, endTime, classCodes, lines } = session;
  return JSON.stringify([room.id, weekday, startTime, endTime, [...classCodes].sort(), lines]);
}

export async function loadWeeklySessions(classCodes: string[], schedule: PublishedSchedule): Promise<SessionWithRoom[]> {
  const sessions = new Map<string, SessionWithRoom>();
  for (const code of classCodes) {
    for (const session of await loadClassSessions(code, schedule)) {
      sessions.set(scheduleSessionKey(session), session);
    }
  }
  return [...sessions.values()];
}

export function listSubjects(sessions: SessionWithRoom[], classCode: string): SubjectOption[] {
  const subjects = new Map<string, SubjectOption>();
  for (const session of sessions) {
    if (!session.classCodes.includes(classCode)) continue;
    const subject = subjectOf(session, classCode);
    if (!subject.subject_key) continue;
    const id = subjectId(subject);
    const option = subjects.get(id) ?? { subject, legacyKeys: new Set<string>(), meetings: [], sessions: [] };
    option.sessions.push(session);
    const { weekday, startTime, endTime } = session;
    if (!option.meetings.some((meeting) =>
      meeting.weekday === weekday && meeting.startTime === startTime && meeting.endTime === endTime,
    )) {
      option.meetings.push({ weekday, startTime, endTime });
    }
    option.legacyKeys.add(subjectTitleKey(cardText(session.lines, session.classCodes).title));
    subjects.set(id, option);
  }
  for (const option of subjects.values()) {
    option.meetings.sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime));
  }
  return [...subjects.values()].sort((a, b) =>
    a.subject.subject_name.localeCompare(b.subject.subject_name, 'pt-BR') ||
    a.subject.subject_details.localeCompare(b.subject.subject_details, 'pt-BR', { numeric: true }),
  );
}

export function resolveSubject(subject: Subject, options: SubjectOption[]): Subject[] {
  if (subject.offering_key) {
    return options.filter((option) => subjectId(option.subject) === subjectId(subject)).map((option) => option.subject);
  }
  const key = subjectTitleKey(subject.subject_key);
  const titles = new Set(options.filter((option) => option.subject.class_code === subject.class_code &&
    (option.subject.subject_key === key || option.legacyKeys.has(key))).map((option) => option.subject.subject_key));
  return options.filter((option) => option.subject.class_code === subject.class_code && titles.has(option.subject.subject_key))
    .map((option) => option.subject);
}

export function selectedSessions(sessions: SessionWithRoom[], subjects: Subject[]): SessionWithRoom[] {
  const byClass = new Map([...new Set(subjects.map((subject) => subject.class_code))]
    .map((code) => [code, listSubjects(sessions, code)]));
  const chosen = new Set<string>();
  for (const subject of subjects) {
    const matches = resolveSubject(subject, byClass.get(subject.class_code) ?? []);
    if (matches.length === 1) chosen.add(subjectId(matches[0]));
  }
  return sessions.filter((session) => session.classCodes.some(
    (code) => chosen.has(subjectId(subjectOf(session, code))),
  ));
}

type Meeting = Pick<Session, 'weekday' | 'startTime' | 'endTime'>;

export function meetingsOverlap(a: Meeting, b: Meeting): boolean {
  return a.weekday === b.weekday && a.startTime < b.endTime && b.startTime < a.endTime;
}

export function findScheduleConflicts(sessions: SessionWithRoom[]) {
  const ordered = [...sessions].sort((a, b) =>
    a.weekday - b.weekday || a.startTime.localeCompare(b.startTime),
  );
  return ordered.flatMap((first, i) => ordered.slice(i + 1).filter((second) => meetingsOverlap(first, second))
    .map((second) => ({
      first, second,
      startTime: second.startTime,
      endTime: first.endTime < second.endTime ? first.endTime : second.endTime,
    })));
}

const campusTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Fortaleza',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function campusWallTime(instant: Date): Date {
  const parts = Object.fromEntries(campusTime.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

export function nextCampusSession(sessions: SessionWithRoom[], instant: Date) {
  const wallTime = campusWallTime(instant);
  const upcoming = nextSession(sessions, wallTime);
  if (!upcoming) return null;
  const { session, status } = upcoming;
  const ambiguousRoom = sessions.some((other) =>
    other.room.id !== session.room.id &&
    other.weekday === session.weekday &&
    (status === 'now'
      ? nextSession([other], wallTime)?.status === 'now'
      : other.startTime === session.startTime),
  );
  return { ...upcoming, ambiguousRoom };
}
