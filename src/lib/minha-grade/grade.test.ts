import type { SessionWithRoom } from '@/lib/horarios/api';
import { findScheduleConflicts, listSubjects, nextCampusSession, selectedSessions } from './grade';

const monday = {
  weekday: 1,
  startPeriod: '1',
  endPeriod: '1',
  startTime: '08:00',
  endTime: '08:50',
  kind: 'CLASS',
  classCodes: ['1º BSI'],
  lines: ['1º BSI', 'Lógica de Programação', 'Docente'],
  room: { id: 'b07', name: 'SALA 01-BL02-S' },
} satisfies SessionWithRoom;

describe('Minha grade', () => {
  it('agrupa aulas da mesma matéria e faz a seleção pela turma, além do título', () => {
    const subjects = listSubjects([monday, { ...monday, weekday: 3 }], '1º BSI').map(({ subject }) => subject);
    const otherClass = { ...monday, classCodes: ['2º BSI'], lines: ['Lógica de Programação'] };
    expect(subjects).toEqual([{
      class_code: '1º BSI', subject_key: 'logica de programacao', subject_name: 'Lógica de Programação',
      offering_key: 'detalhes:docente', subject_details: 'Docente',
    }]);
    expect(selectedSessions([monday, otherClass], subjects)).toEqual([monday]);
    expect(selectedSessions([monday, otherClass], [{ ...subjects[0], offering_key: '', subject_details: '' }])).toEqual([monday]);
  });

  it('distingue professores e grupos mesmo com abreviação ou quebra de linha no título', () => {
    const classCode = '5º BSI-N';
    const wilhelm = { ...monday, classCodes: [classCode], lines: ['Lab. de Redes de Computadores', classCode, 'Wilhelm'] };
    const douglas = {
      ...monday, weekday: 5, classCodes: [classCode],
      lines: ['Laboratório de Redes de', 'Computadores', classCode, 'Grupo 2 Douglas Leite Leal'],
      room: { id: 'lab02', name: 'LAB. INFORMÁTICA 02-COINF-S' },
    };
    const sameTeacher = { ...douglas, lines: ['Lab. de Redes de Computadores', classCode, 'G1 Douglas Leite Leal'] };
    const sessions = [wilhelm, douglas, sameTeacher];
    const options = listSubjects(sessions, classCode).map(({ subject }) => subject);
    expect(options.map((option) => [option.subject_name, option.subject_details])).toEqual([
      ['Laboratório de Redes de Computadores', 'Grupo 1 · Douglas Leite Leal'],
      ['Laboratório de Redes de Computadores', 'Grupo 2 · Douglas Leite Leal'],
      ['Laboratório de Redes de Computadores', 'Wilhelm'],
    ]);
    expect(selectedSessions(sessions, [options[1]])).toEqual([douglas]);
    expect(selectedSessions(sessions, [options[2]])).toEqual([wilhelm]);
    const legacy = { ...options[1], subject_key: 'laboratorio de redes de', offering_key: '', subject_details: '' };
    expect(selectedSessions(sessions, [legacy])).toEqual([]);
    expect(selectedSessions(sessions, [legacy, options[1]])).toEqual([douglas]);
  });

  it('lista todos os horários de uma opção em ordem e sem repetir o mesmo intervalo', () => {
    const friday = { ...monday, weekday: 5, startTime: '13:00', endTime: '13:50' };
    const [option] = listSubjects([friday, monday, friday], '1º BSI');
    expect(option.meetings).toEqual([
      { weekday: 1, startTime: '08:00', endTime: '08:50' },
      { weekday: 5, startTime: '13:00', endTime: '13:50' },
    ]);
  });

  it('mostra o intervalo de conflito e ignora aulas consecutivas ou em dias diferentes', () => {
    const overlapping = { ...monday, startTime: '08:30', endTime: '09:00', lines: ['Outra matéria'] };
    const consecutive = { ...monday, startTime: '09:00', endTime: '09:50' };
    const tuesday = { ...monday, weekday: 2 };
    expect(findScheduleConflicts([consecutive, overlapping, tuesday, monday])).toEqual([
      { first: monday, second: overlapping, startTime: '08:30', endTime: '08:50' },
    ]);
  });

  it('prioriza aula em andamento no fuso do campus e avança uma semana quando necessário', () => {
    expect(nextCampusSession([monday], new Date('2026-12-21T11:20:00Z'))).toMatchObject({ status: 'now', daysAhead: 0 });
    expect(nextCampusSession([monday], new Date('2026-12-21T11:50:00Z'))).toMatchObject({ status: 'next', daysAhead: 7 });
  });

  it('detecta rotas ambíguas para aulas simultâneas em salas diferentes', () => {
    const otherRoom = { ...monday, room: { id: 'b08', name: 'SALA 02-BL02-S' } };
    expect(nextCampusSession([monday, otherRoom], new Date('2026-12-21T10:59:00Z'))?.ambiguousRoom).toBe(true);
    expect(nextCampusSession([monday, monday], new Date('2026-12-21T10:59:00Z'))?.ambiguousRoom).toBe(false);
  });
});
