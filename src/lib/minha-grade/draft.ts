import { subjectId, type Subject } from './grade';

const draftsInMemory = new Map<string, Subject[]>();
const keyFor = (semester: string) => `mero-grade-draft:${semester}`;
const fields: (keyof Subject)[] = ['class_code', 'subject_key', 'subject_name', 'offering_key', 'subject_details'];

function isSubject(value: unknown): value is Subject {
  return typeof value === 'object' && value !== null &&
    fields.every((field) => typeof (value as Partial<Subject>)[field] === 'string');
}

export function readDraft(semester: string): Subject[] {
  const inMemory = draftsInMemory.get(semester);
  if (inMemory) return inMemory;
  try {
    const raw = localStorage.getItem(keyFor(semester));
    const entries: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(entries) ? entries.filter(isSubject) : [];
  } catch {
    return [];
  }
}

function writeDraft(semester: string, subjects: Subject[]) {
  try {
    if (subjects.length > 0) localStorage.setItem(keyFor(semester), JSON.stringify(subjects));
    else localStorage.removeItem(keyFor(semester));
    draftsInMemory.delete(semester);
  } catch {
    draftsInMemory.set(semester, subjects);
  }
}

export function updateDraft(semester: string, subject: Subject, enabled: boolean) {
  const id = subjectId(subject);
  const subjects = readDraft(semester).filter((entry) => subjectId(entry) !== id);
  if (enabled) subjects.push(subject);
  writeDraft(semester, subjects);
}

export function removeImportedDraft(semester: string, imported: Subject[]) {
  const ids = new Set(imported.map(subjectId));
  writeDraft(semester, readDraft(semester).filter((subject) => !ids.has(subjectId(subject))));
}
