'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, GraduationCap, LogIn, LogOut, TriangleAlert } from 'lucide-react';
import CampusHeader from '@/components/CampusHeader';
import type { DescribeSession } from '@/components/horarios/SessionCard';
import { ErrorBlock, LoadingBlock, inputClass } from '@/components/horarios/ui';
import WeekView from '@/components/horarios/WeekView';
import { listClasses, type PublishedSchedule, type SessionWithRoom } from '@/lib/horarios/api';
import { nextSession, WEEKDAYS_LONG } from '@/lib/horarios/time';
import { useApi } from '@/lib/horarios/useApi';
import { authConfigured, getMeroAuth, localAuthInbox, useMeroUser } from '@/lib/minha-grade/auth';
import {
  campusWallTime, findScheduleConflicts, listSubjects, loadClassSessions, loadWeeklySessions,
  meetingsOverlap, resolveSubject, scheduleSessionKey, selectedSessions, subjectId, subjectOf, type Subject,
} from '@/lib/minha-grade/grade';
import { clearDraft, readDraft, updateDraft } from '@/lib/minha-grade/draft';
import { clearAccountGrade, loadAccountGrade, updateSubject } from '@/lib/minha-grade/store';
import { usePublishedSchedule } from '@/lib/minha-grade/usePublishedSchedule';

const buttonClass =
  'inline-flex min-h-10 items-center gap-2 rounded-md border border-borda bg-fundo-principal px-3 text-sm font-semibold transition-colors hover:border-destaque hover:bg-destaque-fraco focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque disabled:opacity-50';
const primaryButton = `${buttonClass} bg-destaque-fraco`;

const minimumPasswordLength = 8;

const accountModes = {
  login: { title: 'Entrar com e-mail', action: 'Entrar' },
  signup: { title: 'Criar conta', action: 'Criar conta' },
  recover: { title: 'Recuperar acesso', action: 'Enviar link para redefinir senha' },
};

function SignIn({ onCancel }: { onCancel: () => void }) {
  const [mode, setMode] = useState<keyof typeof accountModes>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { title, action } = accountModes[mode];

  function changeMode(next: typeof mode) {
    setMode(next);
    setPassword('');
    setMessage('');
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage('');
    setError('');
    try {
      const client = await getMeroAuth();
      const address = email.trim();
      const emailRedirectTo = new URL('/minha-grade', window.location.origin).href;
      if (mode === 'recover') {
        const { error: failure } = await client.auth.resetPasswordForEmail(address, { redirectTo: emailRedirectTo });
        if (failure) throw failure;
        setMessage(localAuthInbox
          ? 'Se a conta existir, o link aparecerá na caixa de e-mail local.'
          : 'Se houver uma conta com esse e-mail, você receberá um link para definir uma senha.');
      } else if (mode === 'signup') {
        const { data, error: failure } = await client.auth.signUp({
          email: address, password, options: { emailRedirectTo },
        });
        if (failure) throw failure;
        if (!data.session) setMessage('Confira seu e-mail para confirmar o cadastro. Se você já tem uma conta, entre ou redefina a senha.');
      } else {
        const { error: failure } = await client.auth.signInWithPassword({ email: address, password });
        if (failure) throw failure;
      }
    } catch (failure) {
      const code = (failure as { code?: string } | null)?.code;
      if (code === 'email_not_confirmed') {
        setError('Confirme seu cadastro pelo e-mail antes de entrar.');
      } else if (code === 'invalid_credentials') {
        setError('E-mail ou senha incorretos.');
      } else if (code === 'user_already_exists' || code === 'email_exists') {
        setError('Já existe uma conta com esse e-mail. Entre ou redefina sua senha.');
      } else if (code === 'weak_password') {
        setError('Escolha uma senha mais forte.');
      } else {
        setError('Não foi possível concluir a solicitação. Tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="mero-surface mero-enter mx-auto flex max-w-xl flex-col items-start gap-3 p-5">
      <div className="mb-1 flex items-center gap-3">
        <span className="mero-icon-tile grid size-9 place-items-center" aria-hidden="true"><LogIn size={18} /></span>
        <h2 className="font-semibold">{title}</h2>
      </div>
      <label htmlFor="mero-grade-email" className="text-sm font-semibold">E-mail</label>
      <input id="mero-grade-email" className={inputClass} type="email" autoComplete={mode === 'recover' ? 'email' : 'username'} required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
      {mode !== 'recover' && (
        <>
          <label htmlFor="mero-grade-password" className="text-sm font-semibold">Senha</label>
          <input id="mero-grade-password" className={inputClass} type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={mode === 'signup' ? minimumPasswordLength : undefined} value={password} onChange={(event) => setPassword(event.target.value)} />
          {mode === 'signup' && <p className="text-sm text-texto-secundario">Use pelo menos {minimumPasswordLength} caracteres.</p>}
        </>
      )}
      <button type="submit" className={primaryButton} disabled={submitting}>{submitting ? 'Aguarde…' : action}</button>
      {message && <p role="status" className="text-sm text-texto-secundario">{message}</p>}
      {mode === 'recover' && localAuthInbox && (
        <p className="text-sm text-texto-secundario">
          No ambiente local, as mensagens ficam na{' '}
          <a href={localAuthInbox} target="_blank" rel="noreferrer" className="font-semibold underline">caixa de e-mail de teste</a>.{' '}
          Abra o link de redefinição no mesmo navegador.
        </p>
      )}
      {error && <p role="alert" className="text-sm">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {mode === 'login' ? (
          <>
            <button type="button" className={buttonClass} disabled={submitting} onClick={() => changeMode('signup')}>Criar conta</button>
            <button type="button" className={buttonClass} disabled={submitting} onClick={() => changeMode('recover')}>Esqueci a senha</button>
          </>
        ) : (
          <button type="button" className={buttonClass} disabled={submitting} onClick={() => changeMode('login')}>Voltar para entrar</button>
        )}
        <button type="button" className={buttonClass} disabled={submitting} onClick={onCancel}>Continuar sem conta</button>
      </div>
    </form>
  );
}

function ResetPassword({ onComplete }: { onComplete: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password') ?? '');
    setSubmitting(true);
    setError('');
    try {
      const client = await getMeroAuth();
      const { error: failure } = await client.auth.updateUser({ password });
      if (failure) {
        setError(failure.code === 'same_password' ? 'Escolha uma senha diferente da anterior.' : 'Não foi possível definir a senha. Tente outra senha ou solicite um novo link.');
        return;
      }
      onComplete();
    } catch {
      setError('Não foi possível definir a senha. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="mero-surface mero-enter mx-auto flex max-w-xl flex-col items-start gap-3 p-5">
      <h2 className="font-semibold">Definir nova senha</h2>
      <label htmlFor="mero-new-password" className="text-sm font-semibold">Nova senha</label>
      <input id="mero-new-password" name="password" className={inputClass} type="password" required minLength={minimumPasswordLength} autoComplete="new-password" />
      <p className="text-sm text-texto-secundario">Use pelo menos {minimumPasswordLength} caracteres.</p>
      <button type="submit" className={primaryButton} disabled={submitting}>{submitting ? 'Salvando…' : 'Salvar nova senha'}</button>
      {error && <p role="alert" className="text-sm">{error}</p>}
    </form>
  );
}

const describePersonalSession: DescribeSession = (session) => {
  const subject = subjectOf(session, '');
  return { title: subject.subject_name, details: subject.subject_details ? [subject.subject_details] : [] };
};

function sessionLabel(session: SessionWithRoom): string {
  const subject = subjectOf(session, '');
  return subject.subject_details ? `${subject.subject_name} (${subject.subject_details})` : subject.subject_name;
}

function PersonalWeek({ week, sessions, hasSubjects }: {
  week: ReturnType<typeof useApi<SessionWithRoom[]>>;
  sessions: SessionWithRoom[];
  hasSubjects: boolean;
}) {
  const [now, setNow] = useState(() => campusWallTime(new Date()));

  useEffect(() => {
    const timer = setInterval(() => setNow(campusWallTime(new Date())), 30_000);
    return () => clearInterval(timer);
  }, []);

  const conflicts = findScheduleConflicts(sessions);

  return (
    <section aria-labelledby="mero-personal-week" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="mero-personal-week" className="mero-section-title mb-0 scroll-mt-20">Grade semanal</h2>
        <a href="#mero-select-subjects" className={buttonClass}>Editar matérias</a>
      </div>
      <div aria-live="polite" className="empty:sr-only">
        {conflicts.length > 0 && (
          <div className="rounded-xl border border-destaque/50 bg-destaque-fraco p-4 text-sm">
            <h3 className="flex items-center gap-2 font-semibold">
              <TriangleAlert size={17} aria-hidden="true" /> {conflicts.length === 1 ? 'Conflito de horário' : 'Conflitos de horário'}
            </h3>
            <ul className="mt-2 space-y-2">
              {conflicts.map(({ first, second, startTime, endTime }) => (
                <li key={JSON.stringify([scheduleSessionKey(first), scheduleSessionKey(second)])}>
                  <span className="block font-medium">{WEEKDAYS_LONG[first.weekday - 1]} · {startTime}–{endTime}</span>
                  <span>{sessionLabel(first)} × {sessionLabel(second)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {!hasSubjects ? (
        <p className="mero-surface p-4 text-sm text-texto-secundario">Escolha suas matérias para montar a grade da semana.</p>
      ) : week.error ? (
        <ErrorBlock error={week.error} onRetry={week.reload} />
      ) : week.loading ? (
        <LoadingBlock slow={week.slow} lines={2} />
      ) : sessions.length === 0 ? (
        <p className="mero-surface p-4 text-sm text-texto-secundario">Nenhum horário encontrado. Confira a turma, o grupo ou o professor nas suas matérias salvas.</p>
      ) : (
        <WeekView sessions={sessions} show="room" now={now} emptyDay="Sem aula neste dia."
          describe={describePersonalSession} initialDay={nextSession(sessions, now)?.session.weekday} />
      )}
    </section>
  );
}

function GradeEditor({ userId, schedule }: { userId?: string; schedule: PublishedSchedule }) {
  const { semester, revision } = schedule;
  const classes = useApi(`classes|${revision}`, () => listClasses(revision));
  const saved = useApi(`grade|${userId ?? 'rascunho'}|${revision}`, async () =>
    userId ? loadAccountGrade(userId, schedule) : readDraft(schedule));
  const [classCode, setClassCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const catalog = useApi(classCode ? `catalogo|${revision}|${classCode}` : null, () => loadClassSessions(classCode, schedule));

  const isSelected = (subject: Subject) =>
    overrides[subjectId(subject)] ?? Boolean(saved.data?.some((entry) => subjectId(entry) === subjectId(subject)));

  async function toggle(subject: Subject, checked: boolean) {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (userId) await updateSubject(userId, schedule, subject, checked);
      else updateDraft(schedule, subject, checked);
      setOverrides((previous) => ({ ...previous, [subjectId(subject)]: checked }));
      saved.reload();
    } catch {
      setError('Não foi possível salvar a matéria. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  async function clearGrade() {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (userId) await clearAccountGrade(userId, schedule);
      else clearDraft(schedule);
      setOverrides(Object.fromEntries((saved.data ?? []).map((subject) => [subjectId(subject), false])));
      setConfirmClear(false);
      setNotice('Grade limpa.');
      saved.reload();
    } catch {
      setError('Não foi possível limpar a grade. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  const subjects = classCode && !catalog.loading && catalog.data && !catalog.error
    ? listSubjects(catalog.data, classCode)
    : null;
  const selected = (saved.data ?? []).filter(isSelected);
  const classCodes = [...new Set(selected.map((subject) => subject.class_code))].sort();
  const week = useApi(classCodes.length ? `semana|${revision}|${JSON.stringify(classCodes)}` : null,
    () => loadWeeklySessions(classCodes, schedule));
  const sessions = !week.loading && week.data ? selectedSessions(week.data, selected) : [];
  const selectedByOffering = new Map<string, Subject>();
  const needsOffering = new Set<string>();
  if (subjects) {
    for (const entry of selected) {
      const matches = resolveSubject(entry, subjects);
      if (matches.length === 1) selectedByOffering.set(subjectId(matches[0]), entry);
      if (matches.length > 1) needsOffering.add(subjectId(entry));
    }
  }

  return (
    <div className="mero-enter space-y-6">
      {saved.data && <PersonalWeek week={week} sessions={sessions} hasSubjects={selected.length > 0} />}
      <div className="mero-workspace">
        <section className="mero-surface min-w-0 space-y-3 p-5" aria-labelledby="mero-select-subjects">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="mero-select-subjects" className="mero-section-title mb-0 scroll-mt-20">Escolher matérias</h2>
            {selected.length > 0 && <a href="#mero-personal-week" className={buttonClass}>Ver semana</a>}
          </div>
          <label htmlFor="mero-grade-class" className="block text-sm font-semibold">Turma</label>
          <select id="mero-grade-class" className={inputClass} value={classCode} onChange={(event) => setClassCode(event.target.value)} disabled={!classes.data || saving}>
            <option value="">Escolha uma turma</option>
            {classes.data?.map((item) => <option value={item.code} key={item.code}>{item.code} · {item.course}</option>)}
          </select>
          {classes.error && <p role="alert">Não foi possível consultar as turmas. <button type="button" onClick={classes.reload} className="underline">Tentar novamente</button></p>}
          {catalog.error && <p role="alert">Não foi possível consultar as matérias. <button type="button" onClick={catalog.reload} className="underline">Tentar novamente</button></p>}
          {saved.error && <p role="alert">Não foi possível sincronizar suas escolhas. <button type="button" onClick={saved.reload} className="underline">Tentar novamente</button></p>}
          {(classes.loading || catalog.loading || saved.loading) && <p role="status" className="text-sm text-texto-secundario">Carregando grade…</p>}
          {subjects?.length === 0 && <p className="text-sm text-texto-secundario">Nenhuma matéria encontrada para esta turma.</p>}
          {Boolean(subjects?.length) && (
            <fieldset disabled={saving || !saved.data || Boolean(saved.error)} className="space-y-2">
              <legend className="mb-2 text-sm font-semibold">Matérias desta turma</legend>
              {subjects?.map(({ subject, meetings, sessions: offeringSessions }) => {
                const savedSubject = selectedByOffering.get(subjectId(subject));
                const candidates = savedSubject ? [] : offeringSessions;
                const clashes = new Set(sessions.filter((entry) => candidates.some((candidate) =>
                  meetingsOverlap(entry, candidate) && scheduleSessionKey(entry) !== scheduleSessionKey(candidate),
                )).map(sessionLabel));
                return (
                  <label key={subjectId(subject)} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-borda px-3 py-2 text-sm transition-colors hover:border-borda-hover has-checked:border-destaque/60 has-checked:bg-destaque-fraco">
                    <input type="checkbox" className="peer sr-only" checked={Boolean(savedSubject) || isSelected(subject)} onChange={(event) => void toggle(savedSubject ?? subject, event.target.checked)} />
                    <span className="grid size-4 shrink-0 place-items-center rounded-xs border border-borda-hover peer-checked:border-destaque peer-checked:bg-destaque peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-destaque [&>svg]:invisible peer-checked:[&>svg]:visible" aria-hidden="true">
                      <Check size={12} className="text-fundo-principal" />
                    </span>
                    <span className="min-w-0 break-words">
                      {subject.subject_name}
                      {subject.subject_details && <small className="block text-texto-secundario">{subject.subject_details}</small>}
                      {meetings.map(({ weekday, startTime, endTime }) => (
                        <small key={`${weekday}-${startTime}-${endTime}`} className="block text-texto-secundario">
                          {WEEKDAYS_LONG[weekday - 1]} · {startTime}–{endTime}
                        </small>
                      ))}
                      {clashes.size > 0 && (
                        <small className="mt-1 flex items-start gap-1 font-semibold text-destaque">
                          <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                          Conflita com {Array.from(clashes).join('; ')}
                        </small>
                      )}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}
          {error && <p role="alert" className="text-sm">{error}</p>}
        </section>

        <section aria-labelledby="mero-saved-subjects" className="mero-surface min-w-0 p-5">
          <h2 id="mero-saved-subjects" className="mero-section-title">{userId ? 'Matérias salvas' : 'Matérias selecionadas'}</h2>
          <p className="mero-campus-label mb-2">Semestre {semester}</p>
          {selected.length > 0 && !confirmClear && (
            <button type="button" className={buttonClass} disabled={saving || Boolean(saved.error)} onClick={() => setConfirmClear(true)}>Limpar grade</button>
          )}
          {confirmClear && (
            <div className="space-y-2 pb-3">
              <p className="text-sm">Remover todas as matérias da grade atual?</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={buttonClass} disabled={saving} onClick={() => setConfirmClear(false)}>Cancelar</button>
                <button type="button" className={primaryButton} disabled={saving} onClick={() => void clearGrade()}>Confirmar limpeza</button>
              </div>
            </div>
          )}
          {notice && <p role="status" className="text-sm text-texto-secundario">{notice}</p>}
          {selected.length > 0 ? (
            <ul className="divide-y divide-borda">
              {selected.map((subject) => (
                <li key={subjectId(subject)} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 break-words">
                    {subject.subject_name} <small className="text-texto-secundario">· {subject.class_code}</small>
                    {subject.subject_details && <small className="block text-texto-secundario">{subject.subject_details}</small>}
                    {needsOffering.has(subjectId(subject)) && <small className="block text-texto-secundario">Seleção antiga. Escolha o grupo ou professor para ativar a rota.</small>}
                  </span>
                  <button type="button" className={buttonClass} disabled={saving || Boolean(saved.error)} onClick={() => void toggle(subject, false)} aria-label={`Remover ${[subject.subject_name, subject.subject_details, subject.class_code].filter(Boolean).join(' · ')}`}>Remover</button>
                </li>
              ))}
            </ul>
          ) : saved.data && <p className="text-sm text-texto-secundario">Selecione as matérias que você pretende cursar neste semestre.</p>}
        </section>
      </div>
      <p className="text-sm text-texto-secundario">Uma nova publicação dos horários inicia uma grade vazia.</p>
    </div>
  );
}

export default function MinhaGrade() {
  const { user, ready, failed, recovering, finishRecovery } = useMeroUser();
  const published = usePublishedSchedule(!recovering);
  const [showSignIn, setShowSignIn] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  async function signOut() {
    setSignOutError(false);
    setShowSignIn(false);
    try {
      const client = await getMeroAuth();
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      setSignOutError(true);
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-340 px-4 pb-14 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
      <CampusHeader
        title="Minha grade"
        variant="schedule"
        eyebrow={
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-texto-principal focus-visible:outline-2 focus-visible:outline-destaque">
            <ArrowLeft size={14} aria-hidden="true" /> Mapa geral
          </Link>
        }
      >
        <p className="max-w-lg text-sm text-texto-secundario sm:text-base">
          Monte sua grade com os horários publicados e veja no mapa a rota da sua aula.
        </p>
      </CampusHeader>

      {user && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-2 text-sm text-texto-secundario"><GraduationCap size={18} aria-hidden="true" /> <span className="break-all">{user.email}</span></p>
          <button type="button" className={buttonClass} onClick={() => void signOut()}><LogOut size={14} aria-hidden="true" /> Sair</button>
        </div>
      )}
      {signOutError && <p role="alert">Não foi possível sair. Tente novamente.</p>}
      {ready && !user && (
        showSignIn && authConfigured && !failed ? (
          <div className="mb-5"><SignIn onCancel={() => setShowSignIn(false)} /></div>
        ) : (
          <div className="mero-surface mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-texto-secundario">
              {authConfigured && !failed
                ? 'Monte sua grade sem conta. Entre para guardar suas escolhas e consultá-las em outros aparelhos.'
                : 'Você pode montar a grade neste navegador. O login está indisponível.'}
            </p>
            {authConfigured && !failed && (
              <button type="button" className={primaryButton} onClick={() => setShowSignIn(true)}>
                <LogIn size={16} aria-hidden="true" /> Entrar para guardar a grade
              </button>
            )}
          </div>
        )
      )}
      {!ready ? (
        <p role="status">Carregando grade…</p>
      ) : recovering ? (
        <ResetPassword onComplete={finishRecovery} />
      ) : published.error ? (
        <p role="alert">Não foi possível consultar os horários publicados. <button type="button" className="underline" onClick={published.reload}>Tentar novamente</button></p>
      ) : published.data ? (
        <GradeEditor key={`${user?.id ?? 'rascunho'}|${published.data.revision}`} userId={user?.id} schedule={published.data} />
      ) : (
        <p role="status">Consultando os horários publicados…</p>
      )}
    </div>
  );
}
