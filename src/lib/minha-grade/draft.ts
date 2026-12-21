import type { PublishedSchedule } from '@/lib/horarios/api';
import { subjectId, type Subject } from './grade';

const draftsInMemory = new Map<string, Subject[]>();
const keyFor = ({ semester, revision }: PublishedSchedule) => `mero-grade-draft:${semester}:${revision}`;
const fields: (keyof Subject)[] = ['class_code', 'subject_key', 'subject_name', 'offering_key', 'subject_details'];

function isSubject(value: unknown): value is Subject {
  return typeof value === 'object' && value !== null &&
    fields.every((field) => typeof (value as Partial<Subject>)[field] === 'string');
}

export function readDraft(schedule: PublishedSchedule): Subject[] {
  const inMemory = draftsInMemory.get(keyFor(schedule));
  if (inMemory) return inMemory;
  try {
    const raw = localStorage.getItem(keyFor(schedule));
    const entries: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(entries) ? entries.filter(isSubject) : [];
  } catch {
    return [];
  }
}

function writeDraft(schedule: PublishedSchedule, subjects: Subject[]) {
  try {
    if (subjects.length > 0) localStorage.setItem(keyFor(schedule), JSON.stringify(subjects));
    else localStorage.removeItem(keyFor(schedule));
    draftsInMemory.delete(keyFor(schedule));
  } catch {
    draftsInMemory.set(keyFor(schedule), subjects);
  }
}

export function updateDraft(schedule: PublishedSchedule, subject: Subject, enabled: boolean) {
  const id = subjectId(subject);
  const subjects = readDraft(schedule).filter((entry) => subjectId(entry) !== id);
  if (enabled) subjects.push(subject);
  writeDraft(schedule, subjects);
}

export function removeImportedDraft(schedule: PublishedSchedule, imported: Subject[]) {
  const ids = new Set(imported.map(subjectId));
  writeDraft(schedule, readDraft(schedule).filter((subject) => !ids.has(subjectId(subject))));
}

export function clearDraft(schedule: PublishedSchedule) {
  writeDraft(schedule, []);
}
