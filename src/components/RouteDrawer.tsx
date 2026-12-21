'use client';

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { X, Navigation, MapPin, ArrowRight, AlertCircle, Accessibility, ChevronDown, Search } from 'lucide-react';
import { CAMPUS_GRAPH, findPath, getRouteOptions, isRoutePlace, ROOM_OPTIONS, type PathResult, type FloorLevel, type NavGraph, type RoomOption } from '@/data/navigationGraph';
import { addGpsOrigin, findGpsSnap, GPS_ORIGIN, OUTSIDE_MAPPED_PATHS, WALL_CHECK_FAILED, WALL_CHECK_LOADING } from '@/utils/routePrototype';
import type { ImagePoint } from '@/utils/gpsToImagePercent';
import type { WallMasks } from '@/utils/useWallMasks';
import { scoreRoomMatch } from '@/lib/roomSearch';

interface RouteDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onRouteChange: (result: RouteResult | null) => void;
  presentation?: 'drawer' | 'inline';
  /** Origem e destino já escolhidos (ex.: link "Traçar rota" da página de horários). Com os dois, a rota é traçada ao abrir. */
  initialFromId?: string;
  initialToId?: string;
  suggestedToId?: string;
  graph?: NavGraph;
  gpsPosition?: ImagePoint | null;
  wallMasks?: WallMasks;
  currentFloor?: FloorLevel;
  gpsFloor?: FloorLevel;
  routeReset?: number;
  onFloorChange?: (floor: FloorLevel) => void;
}

export interface RouteResult {
  pathResult: PathResult;
  fromId: string;
  toId: string;
  accessibleOnly: boolean;
  usesGps?: boolean;
}

// Combobox com busca 
function RoomCombobox({
  value,
  onChange,
  placeholder,
  excludeId,
  icon: Icon,
  accentColor,
  isDestination = false,
  options = ROOM_OPTIONS,
}: {
  value: string;
  onChange: (id: string) => void;
  placeholder: string;
  excludeId?: string;
  icon: React.ElementType;
  accentColor: string;
  isDestination?: boolean;
  options?: RoomOption[];
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    
    // Assegura que 'Entrada' seja sempre a primeira opção para Origem e Destino
    const entradaOption = options.find((r) => r.id === 'T_ENTRY' || r.label.toLowerCase() === 'entrada');
    const otherOptions = options.filter((room) => room.id !== entradaOption?.id);

    let baseOptions = options;
    if (isDestination) {
      baseOptions = [
        ...(entradaOption ? [entradaOption] : []),
        { id: 'banheiro', label: 'Banheiro (Mais Próximo)', floor: 'terreo' as FloorLevel, blockId: 'auto' },
        ...otherOptions,
      ];
    } else {
      baseOptions = [
        ...(entradaOption ? [entradaOption] : []),
        ...otherOptions,
      ];
    }

    const scoredOptions = baseOptions
      .filter((room) => room.id !== excludeId)
      .map((room, index) => ({
        room,
        index,
        score: scoreRoomMatch(q, room.label),
      }))
      .filter((item) => q === '' || item.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .slice(0, 60)
      .map((item) => item.room);

    return scoredOptions;
  }, [query, excludeId, isDestination, options]);

  // Procura o selecionado considerando a opção virtual também
  const selected = value === 'banheiro' 
    ? { id: 'banheiro', label: 'Banheiro (Mais Próximo)', floor: 'terreo' as FloorLevel, blockId: 'auto' }
    : options.find((r) => r.id === value);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const floorLabel: Record<FloorLevel, string> = {
    terreo: 'Térreo',
    superior: 'Superior',
    subsolo: 'Subsolo',
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2.5 px-3.5 py-3 bg-fundo-principal border border-borda hover:border-borda-hover rounded-xl text-left transition-all duration-150 focus:outline-none focus:ring-1 focus:ring-destaque/50"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <Icon size={16} style={{ color: accentColor }} className="shrink-0" aria-hidden />
        <span className={`flex-1 text-sm truncate ${selected ? 'text-texto-principal' : 'text-texto-auxiliar'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={14}
          className={`text-texto-auxiliar shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>

      {open && (
        <div
          className="absolute top-full left-0 right-0 mt-1.5 z-50 bg-fundo-cartao border border-borda rounded-xl shadow-2xl overflow-hidden"
          role="listbox"
        >
          {/* Campo de busca */}
          <div className="p-2 border-b border-borda">
            <div className="flex items-center gap-2 px-2.5 py-2 bg-fundo-principal rounded-lg">
              <Search size={13} className="text-texto-auxiliar shrink-0" aria-hidden />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar sala ou banheiro..."
                className="flex-1 bg-transparent text-sm text-texto-principal placeholder:text-texto-auxiliar outline-none"
                aria-label="Buscar sala"
              />
            </div>
          </div>

          {/* Lista de opções */}
          <ul className="max-h-56 overflow-y-auto py-1" role="listbox">
            {filtered.length === 0 ? (
              <li className="px-4 py-3 text-sm text-texto-auxiliar text-center">
                Nenhuma sala encontrada
              </li>
            ) : (
              filtered.map((room) => {
                const isGeneric = room.id === 'banheiro';
                return (
                  <li key={room.id} role="option" aria-selected={room.id === value}>
                    <button
                      type="button"
                      onClick={() => { onChange(room.id); setOpen(false); setQuery(''); }}
                      className={`w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-fundo-cartao-hover transition-colors duration-100 ${
                        room.id === value ? 'bg-destaque/10' : ''
                      }`}
                    >
                      <span className={`mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md border uppercase shrink-0 leading-none ${
                        isGeneric 
                          ? 'border-destaque/30 bg-destaque/10 text-destaque font-extrabold' 
                          : 'border-borda text-texto-auxiliar'
                      }`}>
                        {isGeneric ? '🚗 Auto' : floorLabel[room.floor]}
                      </span>
                      <span className={`text-sm leading-snug ${isGeneric ? 'text-destaque font-medium' : 'text-texto-principal'}`}>
                        {room.label}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// Steps de instrução da rota
function RouteSteps({ result, onFloorChange }: { result: PathResult; onFloorChange?: (floor: FloorLevel) => void }) {
  const steps: { icon: React.ReactNode; text: string; type: string; nextFloor?: FloorLevel }[] = [];
  const floorOrder: Record<FloorLevel, number> = { subsolo: -1, terreo: 0, superior: 1 };

  const floorLabel: Record<FloorLevel, string> = {
    terreo: 'Térreo',
    superior: 'Andar Superior',
    subsolo: 'Subsolo',
  };

  let currentFloor: FloorLevel | null = null;

  for (const [index, node] of result.path.entries()) {
    if (node.floor !== currentFloor) {
      currentFloor = node.floor;
      steps.push({
        type: 'floor',
        icon: <span className="w-5 h-5 rounded-full bg-destaque/20 text-destaque text-[10px] font-bold flex items-center justify-center shrink-0">▶</span>,
        text: `Andar: ${floorLabel[currentFloor]}`,
      });
    }
    if (node.type === 'escada' || node.type === 'rampa') {
      const next = result.path[index + 1];
      const nextFloor = next && next.floor !== node.floor ? next.floor : undefined;
      const dir = nextFloor ? (floorOrder[nextFloor] > floorOrder[node.floor] ? 'Suba' : 'Desça') : 'Use';
      const ramp = node.type === 'rampa';
      const text = `${dir} pela ${node.type}`;
      steps.push({
        type: node.type,
        icon: <span aria-hidden className="text-base">{ramp ? '♿' : '🪜'}</span>,
        text: nextFloor ? `${text} até ${floorLabel[nextFloor]}` : `${text} — ${node.label ?? (ramp ? 'Rampa' : 'Escada')}`,
        nextFloor,
      });
    }
    if (node.type === 'sala' || node.type === 'banheiro') {
      steps.push({
        type: 'sala',
        icon: node.type === 'banheiro' 
          ? <span aria-hidden className="text-base shrink-0 mt-0.5">🚻</span>
          : <MapPin size={14} className="text-destaque shrink-0 mt-0.5" aria-hidden />,
        text: node.label ?? node.id,
      });
    }
  }

  return (
    <ol className="flex flex-col gap-1.5 mt-3" aria-label="Passos da rota">
      {steps.map(({ nextFloor, ...step }, i) => (
        <li
          key={i}
          className={`flex items-start gap-2.5 text-[13px] leading-snug py-1.5 px-3 rounded-lg ${
            step.type === 'floor'   ? 'bg-destaque/8 text-destaque font-semibold' :
            step.type === 'escada' || step.type === 'rampa' ? 'bg-fundo-cartao-hover text-texto-principal font-medium' :
            step.type === 'sala'   ? 'text-texto-principal' : 'text-texto-secundario'
          }`}
        >
          {step.icon}
          {nextFloor && onFloorChange ? (
            <button type="button" className="text-left underline underline-offset-2" onClick={() => onFloorChange(nextFloor)}>
              {step.text}
            </button>
          ) : <span>{step.text}</span>}
        </li>
      ))}
    </ol>
  );
}

// Componente principal 
export default function RouteDrawer({ isOpen, onClose, onRouteChange, presentation = 'drawer', initialFromId, initialToId, suggestedToId, graph = CAMPUS_GRAPH, gpsPosition, wallMasks, currentFloor = 'terreo', gpsFloor = currentFloor, routeReset = 0, onFloorChange }: RouteDrawerProps) {
  const [fromId, setFromId] = useState(initialFromId ?? GPS_ORIGIN);
  const [toId,   setToId]   = useState(initialToId ?? '');
  const [accessible, setAccessible] = useState(false);
  const [route, setResult] = useState<RouteResult | null>(null);
  const result = route?.pathResult;
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);

  const walls = wallMasks?.[gpsFloor];
  const gpsRequest = useRef<{ destination: string; floor: FloorLevel } | null>(null);
  const lastRouteReset = useRef(routeReset);
  const routeStarted = useRef(false);
  const calculationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (calculationTimer.current !== null) clearTimeout(calculationTimer.current);
  }, []);
  const routeOptions = useMemo(() => graph === CAMPUS_GRAPH ? ROOM_OPTIONS : getRouteOptions(graph.nodes), [graph]);
  const originOptions = useMemo(() => [
    { id: GPS_ORIGIN, label: 'Minha Localização', floor: gpsFloor }, ...routeOptions,
  ], [gpsFloor, routeOptions]);

  const calculateRoute = useCallback((fromId: string, toId: string) => {
    routeStarted.current = true;
    if (!fromId || !toId) {
      setError('Selecione a origem e o destino.');
      return;
    }
    if (fromId === toId) {
      setError('A origem e o destino não podem ser iguais.');
      return;
    }

    gpsRequest.current = fromId === GPS_ORIGIN ? { destination: toId, floor: gpsFloor } : null;
    setLoading(true);
    setError('');

    if (calculationTimer.current !== null) clearTimeout(calculationTimer.current);
    calculationTimer.current = setTimeout(() => {
      calculationTimer.current = null;
      const useGps = fromId === GPS_ORIGIN;
      const gpsGraph = useGps && gpsPosition && walls && addGpsOrigin(gpsPosition, gpsFloor, accessible, graph, walls);
      if (useGps && !gpsGraph) {
        setLoading(false);
        setResult(null);
        onRouteChange(null);
        if (!gpsPosition) {
          setError('Toque em Minha Localização no mapa para usar o GPS ou escolha outro local de origem.');
        } else if (!walls) {
          setError(walls === null ? WALL_CHECK_FAILED : WALL_CHECK_LOADING);
        } else {
          const mapped = accessible && findGpsSnap(gpsPosition, gpsFloor, false, graph, walls);
          setError(mapped ? 'Não há um caminho acessível próximo da sua posição neste andar.' : OUTSIDE_MAPPED_PATHS);
        }
        return;
      }
      const activeGraph = gpsGraph || graph;
      const originId = gpsGraph ? gpsGraph.originId : fromId;
      const routeTo = (destination: string) => findPath(originId, destination, accessible, activeGraph);
      let path: PathResult | null = null;
      let finalToId = toId;

      if (toId === 'banheiro') {
        const bathroomNodes = graph.nodes.filter((node) =>
          node.id !== originId && isRoutePlace(node) &&
          (node.type === 'banheiro' || node.id.toLowerCase().includes('banheiro') ||
            node.label?.toLowerCase().includes('banheiro'))
        );

        let minDistance = Infinity;
        
        for (const node of bathroomNodes) {
          const p = routeTo(node.id);
          if (p && p.totalDistance < minDistance) {
            minDistance = p.totalDistance;
            path = p;
            finalToId = node.id; // Resolve dinamicamente para o ID real do banheiro mais próximo
          }
        }
      } else {
        path = routeTo(toId);
      }

      setLoading(false);

      if (!path) {
        setError(
          accessible
            ? 'Rota acessível não encontrada. Tente desativar a opção de baixa mobilidade.'
            : 'Rota não encontrada entre os locais selecionados.'
        );
        setResult(null);
        onRouteChange(null);
      } else {
        const nextRoute: RouteResult = {
          pathResult: path, fromId: originId, toId: finalToId, accessibleOnly: accessible,
          usesGps: useGps,
        };
        setResult(nextRoute);
        onRouteChange(nextRoute);
      }
    }, 50);
  }, [accessible, onRouteChange, graph, gpsPosition, gpsFloor, walls]);

  const handleSearch = () => calculateRoute(fromId, toId);

  // Links com destino explícito têm prioridade. Uma sugestão tardia não sobrescreve a busca do usuário.
  useEffect(() => {
    const origin = initialToId ? initialFromId : 'T_ENTRY';
    const destination = initialToId ?? suggestedToId;
    if (!origin || !destination || routeStarted.current) return;
    const timer = setTimeout(() => {
      if (routeStarted.current) return;
      setFromId(origin);
      setToId(destination);
      calculateRoute(origin, destination);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialFromId, initialToId, suggestedToId, calculateRoute]);

  useEffect(() => {
    if (lastRouteReset.current === routeReset) return;
    lastRouteReset.current = routeReset;
    gpsRequest.current = null;
    if (calculationTimer.current !== null) clearTimeout(calculationTimer.current);
    calculationTimer.current = null;
    const timer = setTimeout(() => {
      setLoading(false);
      setResult(null);
      setError('');
    }, 0);
    return () => clearTimeout(timer);
  }, [routeReset]);

  useEffect(() => {
    const request = gpsRequest.current;
    if (!request || fromId !== GPS_ORIGIN || request.destination !== toId || request.floor === gpsFloor) return;

    if (calculationTimer.current !== null) clearTimeout(calculationTimer.current);
    calculationTimer.current = null;
    const timer = setTimeout(() => {
      if (gpsPosition && walls !== undefined) {
        calculateRoute(fromId, toId);
      } else {
        setLoading(false);
        setError('');
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [calculateRoute, fromId, gpsPosition, gpsFloor, toId, walls]);

  function clearSelectionResult() {
    gpsRequest.current = null;
    routeStarted.current = true;
    if (calculationTimer.current !== null) clearTimeout(calculationTimer.current);
    calculationTimer.current = null;
    setLoading(false);
    setResult(null);
    setError('');
    if (route) onRouteChange(null);
  }

  function handleClear() {
    clearSelectionResult();
    setFromId(initialFromId ?? GPS_ORIGIN);
    setToId('');
  }

  const origin = result?.path[0];
  const originWalls = origin && wallMasks?.[origin.floor];
  const showResult = result && (!route?.usesGps || (
    gpsPosition && origin?.floor === gpsFloor && originWalls && findGpsSnap(gpsPosition, origin.floor, accessible, graph, originWalls)
  ));

  const distanceLabel = result
    ? result.totalDistance < 50
      ? '< 1 min a pé'
      : result.totalDistance < 100
      ? '~1–2 min a pé'
      : '~3–5 min a pé'
    : '';

  return (
    <>
      {presentation === 'drawer' && isOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-3500 md:hidden animate-in fade-in duration-200"
          onClick={onClose}
          aria-hidden
        />
      )}

      {(presentation === 'inline' || isOpen) && <aside
        role={presentation === 'inline' ? 'region' : 'dialog'}
        aria-modal={presentation === 'drawer' ? true : undefined}
        aria-label="Buscar rota no campus"
        className={presentation === 'inline'
          ? 'mero-route-panel w-full overflow-visible'
          : `fixed top-0 right-0 h-dvh w-full max-w-sm bg-fundo-secundario/98 backdrop-blur-xl border-l border-borda z-4500 flex flex-col overflow-hidden shadow-2xl transition-transform duration-350 ease-in-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className={`flex items-center gap-3 px-5 pt-5 pb-4 border-b border-borda ${presentation === 'drawer' ? 'shrink-0' : ''}`}>
          <div className="mero-icon-tile flex size-9 shrink-0 items-center justify-center">
            <Navigation size={18} aria-hidden />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-texto-principal tracking-tight">Encontre um espaço</h2>
            <p className="text-[11px] text-texto-auxiliar">Selecione origem e destino para traçar uma rota pelo campus.</p>
          </div>
          {presentation === 'drawer' && <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-texto-auxiliar hover:text-texto-principal hover:bg-fundo-cartao transition-colors duration-150"
            aria-label="Fechar painel de busca de rota"
          >
            <X size={18} aria-hidden />
          </button>}
        </div>

        <div className={`px-5 py-5 flex flex-col gap-5 ${presentation === 'drawer' ? 'flex-1 overflow-y-auto' : ''}`}>
          <div className="flex flex-col gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-texto-auxiliar mb-1.5">
                De (Origem)
              </label>
              <RoomCombobox
                value={fromId}
                options={originOptions}
                onChange={(id) => { clearSelectionResult(); setFromId(id); }}
                placeholder="Selecione a sala de origem"
                excludeId={toId}
                icon={MapPin}
                accentColor="var(--color-destaque)"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-borda" />
              <div className="w-7 h-7 rounded-full border border-borda bg-fundo-cartao flex items-center justify-center">
                <ArrowRight size={13} className="text-texto-auxiliar" aria-hidden />
              </div>
              <div className="flex-1 h-px bg-borda" />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-texto-auxiliar mb-1.5">
                Para (Destino)
              </label>
              <RoomCombobox
                value={toId}
                options={routeOptions}
                onChange={(id) => { clearSelectionResult(); setToId(id); }}
                placeholder="Selecione a sala de destino"
                excludeId={fromId}
                icon={Navigation}
                accentColor="#f06595"
                isDestination={true} 
              />
            </div>
          </div>

          <label className="flex items-start gap-3 p-3.5 bg-fundo-cartao border border-borda hover:border-borda-hover rounded-xl cursor-pointer transition-colors duration-150 group">
            <div className="relative shrink-0 mt-0.5">
              <input
                type="checkbox"
                checked={accessible}
                onChange={(e) => { clearSelectionResult(); setAccessible(e.target.checked); }}
                className="sr-only"
                aria-describedby="accessible-desc"
              />
              <div className={`w-10 h-5.5 rounded-full border transition-all duration-200 ${
                accessible
                  ? 'bg-destaque border-destaque'
                  : 'bg-fundo-principal border-borda group-hover:border-borda-hover'
              }`}>
                <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-all duration-200 ${
                  accessible ? 'left-5.5' : 'left-0.5'
                }`} />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <Accessibility size={14} className="text-destaque" aria-hidden />
                <span className="text-sm font-semibold text-texto-principal">Baixa mobilidade</span>
              </div>
              <p id="accessible-desc" className="text-[11px] text-texto-auxiliar mt-0.5 leading-relaxed">
                Prefere rampas e evita escadas sempre que possível.
              </p>
            </div>
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={handleSearch}
            disabled={!fromId || !toId || loading || (fromId === GPS_ORIGIN && Boolean(gpsPosition) && walls === undefined)}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-destaque hover:bg-destaque/90 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl transition-all duration-150 shadow-[0_0_20px_rgba(0,217,255,0.25)] hover:shadow-[0_0_28px_rgba(0,217,255,0.35)] active:scale-[0.98]"
            aria-busy={loading}
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden />
                Calculando...
              </>
            ) : (
              <>
                <Navigation size={16} aria-hidden />
                Traçar Rota
              </>
            )}
          </button>

          {showResult && result && (
            <div
              className="mero-enter"
              role="region"
              aria-label="Resultado da rota"
            >
              <div className="flex items-center gap-3 p-4 bg-fundo-cartao border border-borda rounded-xl mb-1">
                <div className="w-9 h-9 rounded-xl bg-green-500/15 flex items-center justify-center shrink-0">
                  <Navigation size={16} className="text-green-400" aria-hidden />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-texto-principal">Rota encontrada</p>
                    <p className="text-[11px] text-texto-auxiliar">
                        {result.floorChanges.length > 0
                            ? `${result.floorChanges.length} troca${result.floorChanges.length > 1 ? 's' : ''} de andar · `
                            : ''}
                        {distanceLabel}
                        {accessible && ' · Rota acessível'}
                    </p>
                </div>
              </div>

              <RouteSteps result={result} onFloorChange={onFloorChange} />

              <button
                onClick={handleClear}
                className="mt-4 w-full py-2.5 text-sm text-texto-auxiliar hover:text-texto-principal border border-borda hover:border-borda-hover rounded-xl transition-colors duration-150"
              >
                Limpar rota
              </button>
            </div>
          )}
        </div>
      </aside>}
    </>
  );
}
