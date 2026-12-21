'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Building2, DoorOpen, GraduationCap, Search } from 'lucide-react';
import CampusHeader from '@/components/CampusHeader';
import { getPeriods } from '@/lib/horarios/api';
import { useApi } from '@/lib/horarios/useApi';
import { parseState, STORAGE_KEY, toSearch, toStored, type View, type ViewState } from '@/lib/horarios/viewState';
import { ErrorBlock, LoadingBlock } from './ui';
import FreeRoomsView from './FreeRoomsView';
import RoomView from './RoomView';
import ClassView from './ClassView';
import SearchView from './SearchView';

const TABS: { id: View; label: string; icon: React.ElementType }[] = [
  { id: 'livres', label: 'Salas livres', icon: DoorOpen },
  { id: 'sala', label: 'Por sala', icon: Building2 },
  { id: 'turma', label: 'Por turma', icon: GraduationCap },
  { id: 'busca', label: 'Buscar aula', icon: Search },
];

function readInitial(searchStr?: string): ViewState {
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(STORAGE_KEY); } catch { /* armazenamento bloqueado */ }
  const search = searchStr !== undefined ? searchStr : (typeof window !== 'undefined' ? window.location.search : '');
  return parseState(search, saved);
}

export default function HorariosApp() {
  const searchParams = useSearchParams();
  const searchStr = searchParams ? (searchParams.toString() ? `?${searchParams.toString()}` : '') : (typeof window !== 'undefined' ? window.location.search : '');

  const [prevSearchStr, setPrevSearchStr] = useState(searchStr);
  const [state, setState] = useState<ViewState>(() => readInitial(searchStr));
  const [visited, setVisited] = useState<View[]>(() => [readInitial(searchStr).view]);
  const [now, setNow] = useState(() => new Date());
  const periods = useApi('periods', getPeriods);

  // Sincroniza com parâmetros de busca da URL quando navega pelo Next.js (padrão de ajuste de estado no render)
  if (searchStr !== prevSearchStr) {
    setPrevSearchStr(searchStr);
    if (searchParams && (searchParams.has('aba') || searchParams.has('sala') || searchParams.has('turma') || searchParams.has('q'))) {
      let saved: string | null = null;
      try { saved = window.localStorage.getItem(STORAGE_KEY); } catch { /* ignora */ }
      const parsed = parseState(searchStr, saved);
      setState(parsed);
      if (!visited.includes(parsed.view)) {
        setVisited((v) => (v.includes(parsed.view) ? v : [...v, parsed.view]));
      }
    }
  }

  // guarda a escolha no aparelho e na URL (para poder compartilhar o link)
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, toStored(state)); } catch { /* ignora */ }
    window.history.replaceState(null, '', `${window.location.pathname}${toSearch(state)}`);
  }, [state]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const go = useCallback((view: View, patch: Partial<ViewState> = {}) => {
    setState((s) => ({ ...s, ...patch, view }));
    setVisited((v) => (v.includes(view) ? v : [...v, view]));
  }, []);
  const setSala = useCallback((sala: string) => go('sala', { sala }), [go]);
  const setTurma = useCallback((turma: string) => go('turma', { turma }), [go]);
  const setQ = useCallback((q: string) => setState((s) => (s.q === q ? s : { ...s, q })), []);

  const panel = (id: View, children: React.ReactNode) =>
    visited.includes(id) && (
      <div key={id} role="tabpanel" id={`painel-${id}`} aria-labelledby={`aba-${id}`} hidden={state.view !== id} className="mero-tab-panel">
        {children}
      </div>
    );

  return (
    <div className="mx-auto min-h-screen max-w-340 px-4 pb-14 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
      <CampusHeader
        title="Horários"
        eyebrow={periods.data ? `Semestre ${periods.data.semester}` : 'IFS · Campus Lagarto'}
        variant="schedule"
      >
        <p className="max-w-lg text-sm leading-relaxed text-texto-secundario sm:text-base">
          Consulte salas livres, horários de turmas e locais de aula.
        </p>
        {periods.data && <p className="mt-2 text-xs text-texto-secundario">Previsão pela grade regular</p>}
      </CampusHeader>

      <div role="tablist" aria-label="Como você quer consultar" className="mero-tab-list mero-enter mb-5 grid grid-cols-2 gap-1.5 md:grid-cols-4">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            id={`aba-${id}`}
            aria-selected={state.view === id}
            aria-controls={`painel-${id}`}
            type="button"
            onClick={() => go(id)}
            className="mero-tab-button flex min-h-12 items-center justify-center gap-2 px-2 text-sm font-semibold"
          >
            <Icon size={18} aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {periods.error ? (
        <div className="mx-auto max-w-xl"><ErrorBlock error={periods.error} onRetry={periods.reload} /></div>
      ) : !periods.data ? (
        <div className="mx-auto max-w-xl"><LoadingBlock slow={periods.slow} lines={3} /></div>
      ) : (
        <>
          {panel('livres', <FreeRoomsView periods={periods.data.data} now={now} onOpenRoom={setSala} />)}
          {panel('sala', <RoomView roomName={state.sala} now={now} onChange={setSala} />)}
          {panel('turma', <ClassView turma={state.turma} now={now} onChange={setTurma} />)}
          {panel('busca', <SearchView initialQuery={state.q} now={now} onQueryChange={setQ} />)}
        </>
      )}
    </div>
  );
}
