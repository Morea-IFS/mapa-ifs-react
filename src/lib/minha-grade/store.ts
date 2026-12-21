import { getMeroAuth } from './auth';
import { readDraft, removeImportedDraft } from './draft';
import type { Subject } from './grade';

const table = 'mero_subjects';

export async function readSubjects(userId: string, semester: string): Promise<Subject[]> {
  const client = await getMeroAuth();
  const { data, error } = await client.from(table)
    .select('class_code, subject_key, subject_name, offering_key, subject_details')
    .eq('user_id', userId)
    .eq('semester', semester)
    .order('subject_name');
  if (error) throw error;
  return data ?? [];
}

export async function loadAccountGrade(userId: string, semester: string): Promise<Subject[]> {
  const draft = readDraft(semester);
  if (draft.length > 0) {
    const client = await getMeroAuth();
    const rows = draft.map((subject) => ({
      user_id: userId,
      semester,
      class_code: subject.class_code,
      subject_key: subject.subject_key,
      subject_name: subject.subject_name,
      offering_key: subject.offering_key,
      subject_details: subject.subject_details,
    }));
    const { error } = await client.from(table).upsert(rows, { ignoreDuplicates: true });
    if (error) throw error;
    removeImportedDraft(semester, draft);
  }
  return readSubjects(userId, semester);
}

export async function updateSubject(userId: string, semester: string, subject: Subject, enabled: boolean) {
  const client = await getMeroAuth();
  const rows = client.from(table);
  const { error } = enabled
    ? await rows.upsert({ user_id: userId, semester, ...subject }, { ignoreDuplicates: true })
    : await rows.delete().match({ user_id: userId, semester, class_code: subject.class_code, subject_key: subject.subject_key, offering_key: subject.offering_key });
  if (error) throw error;
}
