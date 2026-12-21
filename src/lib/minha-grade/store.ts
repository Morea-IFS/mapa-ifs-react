import type { PublishedSchedule } from '@/lib/horarios/api';
import { getMeroAuth } from './auth';
import { readDraft, removeImportedDraft } from './draft';
import { subjectId, type Subject } from './grade';

const table = 'mero_subjects';

function currentPublication({ revision, activatedAt }: PublishedSchedule): string {
  // A grade anterior à migração só vale para uma publicação que já estava ativa.
  return `schedule_revision.eq.${revision},and(schedule_revision.eq.legacy,revision_recorded_at.gte.${activatedAt})`;
}

function subjectRow(userId: string, schedule: PublishedSchedule, subject: Subject) {
  return {
    user_id: userId,
    semester: schedule.semester,
    schedule_revision: schedule.revision,
    class_code: subject.class_code,
    subject_key: subject.subject_key,
    subject_name: subject.subject_name,
    offering_key: subject.offering_key,
    subject_details: subject.subject_details,
  };
}

export async function readSubjects(userId: string, schedule: PublishedSchedule): Promise<Subject[]> {
  const client = await getMeroAuth();
  const { data, error } = await client.from(table)
    .select('class_code, subject_key, subject_name, offering_key, subject_details')
    .eq('user_id', userId)
    .eq('semester', schedule.semester)
    .or(currentPublication(schedule))
    .order('subject_name');
  if (error) throw error;
  return [...new Map((data ?? []).map((subject) => [subjectId(subject), subject])).values()];
}

export async function loadAccountGrade(userId: string, schedule: PublishedSchedule): Promise<Subject[]> {
  const draft = readDraft(schedule);
  if (draft.length > 0) {
    const client = await getMeroAuth();
    const rows = draft.map((subject) => subjectRow(userId, schedule, subject));
    const { error } = await client.from(table).upsert(rows, { ignoreDuplicates: true });
    if (error) throw error;
    removeImportedDraft(schedule, draft);
  }
  return readSubjects(userId, schedule);
}

export async function updateSubject(userId: string, schedule: PublishedSchedule, subject: Subject, enabled: boolean) {
  const client = await getMeroAuth();
  const rows = client.from(table);
  const { error } = enabled
    ? await rows.upsert(subjectRow(userId, schedule, subject), { ignoreDuplicates: true })
    : await rows.delete().match({
        user_id: userId, semester: schedule.semester, class_code: subject.class_code,
        subject_key: subject.subject_key, offering_key: subject.offering_key,
      }).or(currentPublication(schedule));
  if (error) throw error;
}

export async function clearAccountGrade(userId: string, schedule: PublishedSchedule) {
  const client = await getMeroAuth();
  const { error } = await client.from(table).delete()
    .eq('user_id', userId).eq('semester', schedule.semester).or(currentPublication(schedule));
  if (error) throw error;
}
