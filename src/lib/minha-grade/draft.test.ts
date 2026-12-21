import type { PublishedSchedule } from '@/lib/horarios/api';
import { clearDraft, readDraft, updateDraft } from './draft';
import type { Subject } from './grade';

const subject: Subject = {
  class_code: '5º BSI-N',
  subject_key: 'laboratorio de redes',
  subject_name: 'Laboratório de Redes',
  offering_key: 'detalhes:grupo 2',
  subject_details: 'Grupo 2',
};

const previous: PublishedSchedule = {
  semester: '2026.2',
  revision: `${'a'.repeat(64)}:1797894000000`,
  activatedAt: '2026-12-21T23:00:00.000Z',
};
const current = { ...previous, revision: `${'b'.repeat(64)}:1797897600000` };

beforeEach(() => localStorage.clear());

it('começa vazia com um PDF novo no mesmo semestre', () => {
  updateDraft(previous, subject, true);
  expect(readDraft(previous)).toEqual([subject]);
  expect(readDraft(current)).toEqual([]);
});

it('limpa apenas a grade da publicação selecionada', () => {
  updateDraft(previous, subject, true);
  updateDraft(current, subject, true);
  clearDraft(previous);
  expect(readDraft(previous)).toEqual([]);
  expect(readDraft(current)).toEqual([subject]);
});
