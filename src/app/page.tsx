'use client';

import { Suspense, useState, useCallback, useMemo, useRef, useEffect, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { blocos } from '@/data/blocos';
import Link from 'next/link';
import { ArrowRight, CalendarClock, GraduationCap, LocateFixed, Navigation } from 'lucide-react';
import CampusHeader from '@/components/CampusHeader';
import FloorSwitcher, { type FloorLevel } from '@/components/FloorSwitcher';
import RouteDrawer, { type RouteResult } from '@/components/RouteDrawer';
import { CAMPUS_GRAPH } from '@/data/navigationGraph';
import { getRoomPlace } from '@/data/horariosRooms';
import { subjectOf } from '@/lib/minha-grade/grade';
import { WEEKDAYS_LONG } from '@/lib/horarios/time';
import { useMeroUser } from '@/lib/minha-grade/auth';
import { useUpcoming } from '@/lib/minha-grade/useUpcoming';
import { gpsToImagePercent, type GpsPoint } from '@/utils/gpsToImagePercent';
import { findGpsSnap, insideImage, OUTSIDE_MAPPED_PATHS, WALL_CHECK_FAILED, WALL_CHECK_LOADING } from '@/utils/routePrototype';
import { useWallMasks } from '@/utils/useWallMasks';

const GPS_FLOORS = ['subsolo', 'terreo', 'superior'] as const;
const GPS_FLOOR_LABELS: Record<FloorLevel, string> = { subsolo: 'Subsolo', terreo: 'Térreo', superior: 'Superior' };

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
  const initialToId = destino && destino !== 'T_ENTRY' && CAMPUS_GRAPH.nodes.some((node) => node.id === destino) ? destino : undefined;

  const { user } = useMeroUser();
  const { lesson, failed } = useUpcoming(user?.id);
  const upcomingSubject = lesson ? subjectOf(lesson.session, '') : null;
  const suggestedToId = lesson && !lesson.ambiguousRoom ? getRoomPlace(lesson.session.room.name)?.nodeId : undefined;

  const [activeFloor, setActiveFloor] = useState<FloorLevel>('terreo');
  const [userOriginFloor, setUserOriginFloor] = useState<FloorLevel>('terreo');
  const [routeReset, setRouteReset] = useState(0);
  const [calculatedRoute, setRouteResult] = useState<RouteResult | null>(null);
  const [gpsReading, setGpsReading] = useState<GpsPoint | null>(null);
  const gpsPosition = useMemo(() => {
    const point = gpsReading && gpsToImagePercent(gpsReading.lat, gpsReading.lng, userOriginFloor);
    return point && insideImage(point) ? point : null;
  }, [gpsReading, userOriginFloor]);
  const [tracking, setTracking] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');
  const locationStatus = gpsReading && !gpsPosition ? 'A posição está fora da planta calibrada.' : gpsMessage;
  const floorDialog = useRef<HTMLDialogElement>(null);
  const watchId = useRef<number | null>(null);
  const wallMasks = useWallMasks(userOriginFloor, Boolean(gpsPosition));
  const walls = wallMasks[userOriginFloor];
  const gpsSnap = useMemo(() => gpsPosition && walls && findGpsSnap(gpsPosition, userOriginFloor, false, CAMPUS_GRAPH, walls),
    [gpsPosition, walls, userOriginFloor]);
  const routeOrigin = calculatedRoute?.pathResult.path[0];
  const originWalls = routeOrigin && wallMasks[routeOrigin.floor];
  const routeResult = calculatedRoute?.usesGps && (
    !gpsPosition || routeOrigin?.floor !== userOriginFloor || !originWalls ||
    !findGpsSnap(gpsPosition, routeOrigin.floor, calculatedRoute.accessibleOnly, CAMPUS_GRAPH, originWalls)
  ) ? null : calculatedRoute;
  const snapMessage = !gpsPosition ? null
    : walls === undefined ? WALL_CHECK_LOADING
    : walls === null ? WALL_CHECK_FAILED
    : !gpsSnap ? OUTSIDE_MAPPED_PATHS : null;

  function stopWatching() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  }

  useEffect(() => stopWatching, []);

  function toggleLocation() {
    if (tracking) {
      stopWatching();
      setTracking(false);
      setGpsReading(null);
      setGpsMessage('');
      return;
    }
    if (!navigator.geolocation) {
      setGpsMessage('A localização exige um navegador compatível e acesso por HTTPS ou localhost.');
      return;
    }
    floorDialog.current?.showModal();
  }

  function confirmOriginFloor(floor: FloorLevel) {
    floorDialog.current?.close();
    setUserOriginFloor(floor);
    setActiveFloor(floor);
    if (tracking) return;
    setTracking(true);
    setGpsReading(null);
    setGpsMessage('Buscando sua posição…');
    watchId.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setGpsReading({ lat: coords.latitude, lng: coords.longitude });
        setGpsMessage(`Precisão estimada: ${Math.round(coords.accuracy)} m.`);
      },
      (error) => {
        setGpsReading(null);
        if (error.code === 1) {
          stopWatching();
          setTracking(false);
        }
        setGpsMessage(error.code === 1 ? 'O navegador bloqueou a localização. Permita o acesso nas configurações do site ou escolha outro local de origem.' : 'Posição indisponível. O navegador continuará tentando.');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  const handleRouteChange = useCallback((result: RouteResult | null) => {
    setRouteResult(result);

    // Se uma rota for encontrada, tente extrair o andar inicial para centralizar o mapa
    if (result && !result.usesGps) {
      const originNode = result.pathResult.path[0];
      if (originNode) setActiveFloor(originNode.floor);
    }
  }, []);

  return (
    <div className="mero-home mx-auto max-w-340 px-4 pb-14 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
      <CampusHeader title="MERO" eyebrow="IFS · Campus Lagarto">
        <p className="text-sm font-medium text-texto-secundario sm:text-base">
          Mapa de Espaços, Recursos e Orientação
        </p>
      </CampusHeader>

      <dialog
        ref={floorDialog}
        aria-labelledby="gps-floor-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-borda bg-fundo-secundario p-5 text-texto-principal shadow-xl backdrop:bg-black/60"
      >
        <h2 id="gps-floor-dialog-title" className="mb-4 text-lg font-semibold">Em qual andar você está agora?</h2>
        <div className="grid grid-cols-3 gap-2">
          {GPS_FLOORS.map((floor) => (
            <button
              key={floor}
              type="button"
              onClick={() => confirmOriginFloor(floor)}
              className="min-h-12 rounded-lg border border-destaque bg-destaque/10 px-2 text-sm font-semibold hover:bg-destaque/20"
            >
              {GPS_FLOOR_LABELS[floor]}
            </button>
          ))}
        </div>
        <form method="dialog" className="mt-3 flex justify-end">
          <button type="submit" className="min-h-11 px-3 text-sm text-texto-secundario">Cancelar</button>
        </form>
      </dialog>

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
            onClick={() => { setRouteResult(null); setRouteReset((value) => value + 1); }}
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
            <FloorSwitcher currentFloor={activeFloor} onFloorChange={setActiveFloor} />
          </div>
          <div className="flex flex-wrap gap-2 border-t border-borda px-3 py-2">
            <button
              type="button"
              className="mero-location-button"
              onClick={toggleLocation}
            >
              <LocateFixed size={18} aria-hidden="true" />
              {tracking ? 'Parar localização' : 'Minha Localização'}
            </button>
            {tracking && (
              <button
                type="button"
                onClick={() => floorDialog.current?.showModal()}
                className="min-h-11 rounded-lg border border-borda px-3 text-sm font-semibold hover:bg-fundo-cartao-hover"
              >
                Alterar andar
              </button>
            )}
            {tracking && (
              <p role="status" className="flex w-full items-start gap-1.5 text-xs text-texto-secundario">
                <LocateFixed size={14} className="shrink-0 text-destaque" aria-hidden="true" />
                <span>Sua localização está travada no andar: <strong className="text-texto-principal">{GPS_FLOOR_LABELS[userOriginFloor]}</strong>.</span>
              </p>
            )}
            {locationStatus && <p role="status" className="w-full text-xs text-texto-secundario">{locationStatus}</p>}
            {snapMessage && <p role="status" className="w-full text-sm font-semibold text-texto-principal">{snapMessage}</p>}
          </div>
          <CampusMap floor={activeFloor} routeResult={routeResult} gpsPosition={activeFloor === userOriginFloor ? gpsPosition : null} />
        </section>

        <div className="mero-side-panel mero-enter flex min-w-0 flex-col gap-4">
          <RouteDrawer
            gpsPosition={gpsPosition}
            gpsFloor={userOriginFloor}
            routeReset={routeReset}
            wallMasks={wallMasks}
            currentFloor={activeFloor}
            onFloorChange={setActiveFloor}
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
