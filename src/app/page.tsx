'use client';

import { Suspense, useState, useCallback, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { blocos } from '@/data/blocos';
import Link from 'next/link';
import { ArrowRight, CalendarClock, GraduationCap, Navigation } from 'lucide-react';
import CampusHeader from '@/components/CampusHeader';
import FloorSwitcher, { type FloorLevel } from '@/components/FloorSwitcher';
import RouteDrawer, { type RouteResult } from '@/components/RouteDrawer';
import { NAV_NODES, NODE_MAP } from '@/data/navigationGraph';
import { getRoomPlace } from '@/data/horariosRooms';
import { subjectOf } from '@/lib/minha-grade/grade';
import { WEEKDAYS_LONG } from '@/lib/horarios/time';
import { useMeroUser } from '@/lib/minha-grade/auth';
import { useUpcoming } from '@/lib/minha-grade/useUpcoming';

const CampusMap = dynamic(() => import('@/components/CampusMap'), {
  ssr: false,
  loading: () => (
    <div className="campus-map-wrapper flex items-center justify-center bg-fundo-secundario text-texto-secundario">
      <div className="flex flex-col items-center gap-3">
        <div className="size-6 border-2 border-destaque border-t-transparent motion-safe:animate-spin" aria-hidden="true" />
        <span className="text-sm">Carregando mapa interativo...</span>
      </div>
    </div>
  ),
});

function MapaGeralContent() {
  // /?destino=S_B07 (vindo da página de horários): já sai com a rota da Entrada até a sala
  const searchParams = useSearchParams();
  const destino = searchParams?.get('destino') ?? null;
  const initialToId = destino && destino !== 'T_ENTRY' && NODE_MAP.has(destino) ? destino : undefined;

  const { user } = useMeroUser();
  const { lesson, failed } = useUpcoming(user?.id);
  const upcomingSubject = lesson ? subjectOf(lesson.session, '') : null;
  const suggestedToId = lesson && !lesson.ambiguousRoom ? getRoomPlace(lesson.session.room.name)?.nodeId : undefined;

  const [currentFloor, setCurrentFloor] = useState<FloorLevel>('terreo');
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);

  const handleRouteChange = useCallback((result: RouteResult | null) => {
    setRouteResult(result);

    // Se uma rota for encontrada, tente extrair o andar inicial para centralizar o mapa
    if (result) {
      const originNode = NAV_NODES.find((n) => n.id === result.fromId);
      if (originNode) setCurrentFloor(originNode.floor);
    }
  }, []);

  return (
    <div className="mero-home mx-auto max-w-340 px-4 pb-14 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
      <CampusHeader title="MERO" eyebrow="IFS · Campus Lagarto">
        <p className="text-sm font-medium text-texto-secundario sm:text-base">
          Mapa de Espaços, Recursos e Orientação
        </p>
      </CampusHeader>

      {/* Banner de rota ativa */}
      {routeResult && (
        <div
          className="mero-enter mb-4 flex items-center gap-3 rounded-lg border border-destaque/30 bg-destaque/10 px-4 py-2.5"
          role="status"
          aria-live="polite"
        >
          <Navigation size={14} className="text-destaque shrink-0" aria-hidden />
          <p className="text-xs text-texto-secundario flex-1 min-w-0 truncate">
            <span className="text-destaque font-semibold">Rota ativa</span>
            {' — '}
            {routeResult.pathResult.floorChanges.length > 0
              ? `${routeResult.pathResult.floorChanges.length} troca(s) de andar`
              : 'mesmo andar'}
            {routeResult.accessibleOnly ? ' · Rota acessível' : ''}
          </p>
          <button
            onClick={() => { setRouteResult(null); }}
            className="text-[11px] text-texto-auxiliar hover:text-texto-principal transition-colors duration-150 shrink-0"
            aria-label="Limpar rota ativa"
          >
            Limpar
          </button>
        </div>
      )}

      <div className="mero-workspace">
        <section className="mero-map-frame mero-enter min-w-0" aria-labelledby="campus-map-title">
          <div className="mero-map-toolbar">
            <h2 id="campus-map-title" className="flex items-center gap-2 text-sm font-semibold">
              <span className="mero-pixel" aria-hidden="true" />
              Mapa do campus
            </h2>
            <FloorSwitcher currentFloor={currentFloor} onFloorChange={setCurrentFloor} />
          </div>
          <CampusMap floor={currentFloor} routeResult={routeResult} />
        </section>

        <div className="mero-side-panel mero-enter flex min-w-0 flex-col gap-4">
          <RouteDrawer
            isOpen={true}
            onClose={() => {}}
            presentation="inline"
            onRouteChange={handleRouteChange}
            initialFromId={initialToId ? 'T_ENTRY' : undefined}
            initialToId={initialToId}
            suggestedToId={destino ? undefined : suggestedToId}
          />

          <Link href="/minha-grade" className="mero-card mero-schedule-link group">
            <span className="mero-icon-tile grid size-10 shrink-0 place-items-center"><GraduationCap size={19} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {upcomingSubject?.subject_name ?? 'Minha grade'}
              </span>
              {lesson ? (
                <>
                  <span className="mt-0.5 block text-xs text-texto-secundario">
                    {lesson.status === 'now' ? 'Aula em andamento' : 'Próxima aula'} · {lesson.daysAhead === 0 ? 'hoje' : WEEKDAYS_LONG[lesson.session.weekday - 1]} · {lesson.session.startTime}–{lesson.session.endTime}
                  </span>
                  <span className="mt-0.5 block text-xs text-texto-secundario">
                    {[upcomingSubject?.subject_details, lesson.ambiguousRoom ? 'Mais de uma sala neste horário' : lesson.session.room.name].filter(Boolean).join(' · ')}
                  </span>
                  {!suggestedToId && !lesson.ambiguousRoom && <span className="mt-0.5 block text-xs text-texto-secundario">Sala sem rota cadastrada</span>}
                </>
              ) : (
                <span className="mt-0.5 block text-xs text-texto-secundario">
                  {failed ? 'Grade pessoal indisponível no momento' : user ? 'Gerencie as matérias que você cursa' : 'Monte sua grade semanal'}
                </span>
              )}
            </span>
            <ArrowRight size={16} className="mero-card-arrow shrink-0 text-texto-secundario" aria-hidden="true" />
          </Link>

          <Link href="/horarios" className="mero-card mero-schedule-link group">
            <span className="mero-icon-tile flex size-10 shrink-0 items-center justify-center">
              <CalendarClock size={19} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Horários das salas</span>
              <span className="mt-0.5 block text-xs text-texto-secundario">Consulte a grade e veja quais salas estão livres</span>
            </span>
            <ArrowRight className="mero-card-arrow shrink-0 text-texto-secundario" size={16} aria-hidden />
          </Link>
        </div>
      </div>

      <section className="mt-9" aria-labelledby="quick-access-title">
        <h2 id="quick-access-title" className="mero-section-title">
          Acesso Rápido
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {blocos.map((bloco, index) => (
              <Link
                key={bloco.id}
                href={`/bloco/${bloco.id}`}
                className="mero-card mero-block-card mero-enter group"
                style={{ '--card-accent': bloco.color, '--enter-delay': `${120 + index * 35}ms` } as CSSProperties}
              >
                <span className="mero-block-code" aria-hidden="true">{bloco.id.toUpperCase()}</span>
                <div className="flex-1 min-w-0">
                  <h3 className="mb-0.5 text-sm font-semibold">{bloco.name}</h3>
                  <p className="mb-2 line-clamp-2 text-xs leading-relaxed text-texto-secundario">
                    {bloco.description.replace(/^Bloco[s]?\s\w+\s—\s/, '')}
                  </p>
                  <p className="text-[11px] text-texto-secundario">
                    {bloco.floors.length} {bloco.floors.length === 1 ? 'andar' : 'andares'} · {bloco.floors.reduce((acc, f) => acc + f.rooms.length, 0)} salas
                  </p>
                </div>
                <ArrowRight className="mero-card-arrow mt-0.5 shrink-0 text-texto-secundario" size={16} aria-hidden />
              </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function MapaGeralPage() {
  return (
    <Suspense fallback={null}>
      <MapaGeralContent />
    </Suspense>
  );
}
