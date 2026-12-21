'use client';

/**
 * FERRAMENTA DE CALIBRAÇÃO DE ROTAS — só use em desenvolvimento
 *
 * Como usar:
 * 1. Acesse http://localhost:3000/calibrar
 * 2. Selecione o andar, selecione o tipo de nó, clique no mapa
 * 3. Exporte os novos nós e arestas para incorporar ao grafo.
 */

import { useState, useRef, useCallback, useMemo } from 'react';
import Image from 'next/image';
import mapaTerreo   from '@/assets/mapa_geral.png';
import mapaSuperior from '@/assets/mapa_geral_superior.png';
import mapaSubsolo  from '@/assets/mapa_geral_subsolo.png';
import { NAV_EDGES, NAV_NODES, NODE_MAP, nodeDistance, type NavEdge, type NavNode } from '@/data/navigationGraph';
import { corridorEdge, GPS_ORIGIN, insideImage } from '@/utils/routePrototype';
import type { FloorLevel } from '@/components/FloorSwitcher';
import type { ImagePoint } from '@/utils/gpsToImagePercent';
import { buildAreaMesh, edgeKey, graphIslands } from '@/utils/calibrationMesh';
import { connectStroke } from '@/utils/calibrationPencil';

type NodeType = 'sala' | 'corredor' | 'escada' | 'rampa' | 'entrada' | 'juncao';

const BASE_EDGE_KEYS = new Set(NAV_EDGES.map(edgeKey));
const ISSUE_COLORS = { solto: '#dc2626', isolado: '#ea580c' };
const ISSUE_LABELS = { solto: 'Sem conexões', isolado: 'Fora do componente principal' };

const FLOOR_IMAGES = {
  terreo:   mapaTerreo,
  superior: mapaSuperior,
  subsolo:  mapaSubsolo,
};

const FLOOR_LABELS: Record<FloorLevel, string> = {
  terreo:   'Térreo',
  superior: 'Superior',
  subsolo:  'Subsolo',
};

const TYPE_COLORS: Record<NodeType, string> = {
  sala:     '#00d9ff',
  corredor: '#ffffff',
  juncao:   '#ffdd57',
  escada:   '#ff922b',
  rampa:    '#6bcb77',
  entrada:  '#c084fc',
};

const TYPE_LABELS: Record<NodeType, string> = {
  sala:     'Sala',
  corredor: 'Corredor',
  juncao:   'Junção',
  escada:   'Escada',
  rampa:    'Rampa',
  entrada:  'Entrada',
};

export default function CalibrePage() {
  const [floor, setFloor]       = useState<FloorLevel>('terreo');
  const [nodeType, setNodeType] = useState<NodeType>('corredor');
  const [nodeId, setNodeId]     = useState('');
  const [nodeLabel, setNodeLabel] = useState('');
  const [nodes, setNodes]       = useState<NavNode[]>([]);
  const [hover, setHover]       = useState<{ x: number; y: number } | null>(null);
  const [copied, setCopied]     = useState(false);
  const [showExisting, setShowExisting] = useState(true);
  const [selectedNode, setSelectedNode] = useState<NavNode | null>(null);
  const [mode, setMode] = useState<'node' | 'corridor' | 'area' | 'pencil'>('node');
  const [polygon, setPolygon] = useState<ImagePoint[]>([]);
  const drawingCorridor = mode === 'corridor';
  const drawingArea = mode === 'area';
  const drawingPencil = mode === 'pencil';
  const [liveStroke, setLiveStroke] = useState<ImagePoint[]>([]);
  const stroke = useRef<{ id: number; points: ImagePoint[]; startX: number; startY: number; dragging: boolean } | null>(null);
  const [edges, setEdges] = useState<NavEdge[]>([]);
  const [previous, setPrevious] = useState<NavNode | null>(null);
  const [feedback, setFeedback] = useState('');
  const counter = useRef(0);
  const imgRef = useRef<HTMLDivElement>(null);

  const existingNodes = NAV_NODES.filter((node) => node.floor === floor);
  const allNodes = useMemo(() => new Map([...NAV_NODES, ...nodes].map((node) => [node.id, node])), [nodes]);

  const nextId = useCallback(() => {
    let id: string;
    do {
      id = `CAL_${floor.toUpperCase()}_${++counter.current}`;
    } while (allNodes.has(id));
    return id;
  }, [allNodes, floor]);

  const appendToCorridor = useCallback((node: NavNode) => {
    const edge = previous && corridorEdge(previous, node);
    if (edge?.weight && !BASE_EDGE_KEYS.has(edgeKey(edge))) {
      setEdges((current) => current.some((item) => edgeKey(item) === edgeKey(edge)) ? current : [...current, edge]);
    }
    setPrevious(node);
  }, [previous]);

  function imagePoint(event: { clientX: number; clientY: number }): ImagePoint | null {
    const rect = imgRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return null;
    const point = {
      x: Number(((event.clientX - rect.left) / rect.width * 100).toFixed(2)),
      y: Number(((event.clientY - rect.top) / rect.height * 100).toFixed(2)),
    };
    return insideImage(point) ? point : null;
  }

  function placeNode({ x, y }: ImagePoint) {
    const id = nodeId.trim() || nextId();
    if (id === GPS_ORIGIN || allNodes.has(id)) {
      setFeedback('Esse ID já está em uso ou é reservado. Escolha outro ou clique no nó existente para conectá-lo.');
      return;
    }
    const node = { id, x, y, floor, type: nodeType, label: nodeLabel.trim() };
    setNodes((prev) => [...prev, node]);
    if (drawingCorridor) appendToCorridor(node);
    setFeedback('');
    setNodeId('');
    setNodeLabel('');
  }

  function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    if (drawingPencil) return;
    const point = imagePoint(event);
    if (!point) return;
    if (drawingArea) {
      setPolygon((current) => [...current, point]);
      setFeedback('');
    } else {
      placeNode(point);
    }
  }

  const removeNode = (id: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setEdges((current) => current.filter((edge) => edge.from !== id && edge.to !== id));
    if (previous?.id === id) setPrevious(null);
    if (selectedNode?.id === id) setSelectedNode(null);
  };

  const newNodes = useMemo(() => nodes.filter((node) => !NODE_MAP.has(node.id)), [nodes]);
  const currentEdges = useMemo(() => {
    const unique = new Map<string, NavEdge>();
    for (const edge of edges) {
      const key = edgeKey(edge);
      if (BASE_EDGE_KEYS.has(key)) continue;
      const from = allNodes.get(edge.from);
      const to = allNodes.get(edge.to);
      const updated = from && to && corridorEdge(from, to);
      if (updated) unique.set(key, edge.accessible === false ? { ...updated, accessible: false } : updated);
    }
    return [...unique.values()];
  }, [allNodes, edges]);
  const islands = useMemo(() => graphIslands({
    nodes: [...allNodes.values()], edges: [...NAV_EDGES, ...currentEdges],
  }), [allNodes, currentEdges]);

  function finishPolygon() {
    const mesh = buildAreaMesh(polygon, floor, { nodes: [...allNodes.values()], edges: [...NAV_EDGES, ...currentEdges] }, nextId);
    if (!mesh) {
      setFeedback('Feche uma área com pelo menos três vértices, sem cruzar os lados.');
      return;
    }
    if (!mesh.nodes.length && !mesh.edges.length) {
      setFeedback('Nenhum ponto ou ligação nova coube nessa área. Confira o contorno e o espaçamento de 3,5%.');
      return;
    }
    setNodes((current) => [...current, ...mesh.nodes]);
    setEdges((current) => [...current, ...mesh.edges]);
    setPolygon([]);
    setFeedback(`Malha criada: ${mesh.nodes.length} novos nós e ${mesh.edges.length} novas arestas.`);
  }

  function cancelStroke() {
    stroke.current = null;
    setLiveStroke([]);
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!drawingPencil || !event.isPrimary || event.button !== 0 || stroke.current) return;
    const point = imagePoint(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = { id: event.pointerId, points: [point], startX: event.clientX, startY: event.clientY, dragging: false };
    setLiveStroke([point]);
  }

  function sampleStroke(event: React.PointerEvent<HTMLDivElement>) {
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    const point = imagePoint(event);
    if (!point) return;
    active.dragging ||= Math.hypot(event.clientX - active.startX, event.clientY - active.startY) >= 4;
    if (active.dragging && nodeDistance(active.points[active.points.length - 1], point) >= 0.1) {
      active.points.push(point);
      setLiveStroke([...active.points]);
    }
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    sampleStroke(event);
    cancelStroke();
    if (!active.dragging || active.points.length === 1) {
      placeNode(active.points[0]);
      return;
    }

    const draft = connectStroke(active.points, floor, { nodes: [...allNodes.values()], edges: [...NAV_EDGES, ...currentEdges] }, nextId);
    if (!draft.nodes.length && !draft.edges.length) {
      setFeedback('O traço coincide com caminhos já cadastrados.');
      return;
    }
    setNodes((current) => [...current, ...draft.nodes]);
    setEdges((current) => [...current, ...draft.edges]);
    setFeedback(`Traço salvo: ${draft.nodes.length} novos nós e ${draft.edges.length} novas arestas.`);
  }

  function changeMode(next: typeof mode) {
    setMode(mode === next ? 'node' : next);
    cancelStroke();
    setPrevious(null);
    setPolygon([]);
    setFeedback('');
  }

  const generateTS = () => {
    if (!newNodes.length && !currentEdges.length) return '// Nenhum nó colocado ainda.';
    const nodeLines = newNodes.map((n) =>
      `  { id: ${JSON.stringify(n.id)}, x: ${n.x}, y: ${n.y}, floor: '${n.floor}', type: '${n.type}'${n.label ? `, label: ${JSON.stringify(n.label)}` : ''} },`,
    );
    const edgeLines = currentEdges.map((edge) =>
      `  { from: ${JSON.stringify(edge.from)}, to: ${JSON.stringify(edge.to)}, weight: ${edge.weight}, accessible: ${edge.accessible}, calibrated: true },`,
    );
    return ['// Acrescente os registros aos arrays já existentes.', 'export const NAV_NODES: NavNode[] = [', ...nodeLines, '];', '',
      '// Cada aresta é percorrida nos dois sentidos.',
      'export const NAV_EDGES: NavEdge[] = [', ...edgeLines, '];'].join('\n');
  };

  const copyTS = () => {
    navigator.clipboard.writeText(generateTS()).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify({ nodes: newNodes, edges: currentEdges }, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `nav_graph_${floor}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const nodesOnFloor = nodes.filter((n) => n.floor === floor);

  return (
    <div className="min-h-screen bg-fundo-principal text-texto-principal p-4 font-mono">
      <div className="max-w-1400px mx-auto">

        {/* Header */}
        <div className="mb-4 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-destaque">🗺️ Calibrador de Rotas</h1>
            <p className="text-xs text-texto-auxiliar mt-0.5">Clique no mapa para colocar nós. Coordenadas em % do tamanho da imagem.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={copyTS}
              className="px-3 py-1.5 bg-destaque text-black text-xs font-bold rounded-lg hover:opacity-90 transition-opacity"
            >
              {copied ? '✓ Copiado!' : 'Copiar TypeScript'}
            </button>
            <button
              onClick={exportJSON}
              className="px-3 py-1.5 bg-fundo-cartao border border-borda text-xs rounded-lg hover:border-destaque transition-colors"
            >
              Exportar JSON
            </button>
          </div>
        </div>

        <p role="status" className="mb-3 min-h-10 text-sm">{feedback}</p>
        <div className="flex gap-4 flex-col lg:flex-row">

          {/* Painel de controles */}
          <div className="w-full lg:w-72 shrink-0 flex flex-col gap-3">

            {/* Seletor de andar */}
            <div className="bg-fundo-cartao border border-borda rounded-xl p-3">
              <p className="text-[10px] uppercase tracking-widest text-texto-auxiliar mb-2">Andar</p>
              <div className="flex gap-1">
                {(['terreo', 'superior', 'subsolo'] as FloorLevel[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => { if (f !== floor) { setFloor(f); cancelStroke(); setPrevious(null); setPolygon([]); setFeedback(''); } }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                      floor === f ? 'bg-destaque text-black' : 'bg-fundo-principal text-texto-auxiliar hover:text-texto-principal'
                    }`}
                  >
                    {FLOOR_LABELS[f]}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-fundo-cartao border border-borda rounded-xl p-3 space-y-2">
              <button type="button" aria-pressed={drawingCorridor}
                className="w-full rounded-lg border border-borda px-2 py-2 text-xs aria-pressed:bg-destaque-fraco"
                onClick={() => changeMode('corridor')}>
                Desenhar Corredor / Caminho (Auto Nós + Arestas)
              </button>
              {drawingCorridor && <>
                <p className="text-xs text-texto-auxiliar">Clique em sequência pelo corredor ou pela passarela externa. Marque cada curva e clique nos nós existentes para conectar.</p>
                <button type="button" className="text-xs text-destaque" onClick={() => setPrevious(null)}>Iniciar outro trecho</button>
              </>}
              <button type="button" aria-pressed={drawingArea}
                className="w-full rounded-lg border border-borda px-2 py-2 text-xs aria-pressed:bg-destaque-fraco"
                onClick={() => changeMode('area')}>
                Área Transitável (Polígono Auto-Malha)
              </button>
              {drawingArea && <>
                <p className="text-xs text-texto-auxiliar">Contorne o pátio e feche o polígono. A malha usa espaçamento de 3,5%.</p>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button type="button" className="rounded border border-borda px-2 py-1 text-destaque disabled:opacity-50"
                    disabled={polygon.length < 3} onClick={finishPolygon}>Fechar polígono</button>
                  <button type="button" disabled={!polygon.length} className="rounded border border-borda px-2 py-1 disabled:opacity-50"
                    onClick={() => { setPolygon((current) => current.slice(0, -1)); setFeedback(''); }}>Desfazer vértice</button>
                </div>
              </>}
              <button type="button" aria-pressed={drawingPencil}
                className="w-full rounded-lg border border-borda px-2 py-2 text-xs aria-pressed:bg-destaque-fraco"
                onClick={() => changeMode('pencil')}>
                Lápis (Desenho Livre)
              </button>
              {drawingPencil && <p className="text-xs text-texto-auxiliar">Segure e arraste para traçar um caminho. Um clique curto cria só um nó do tipo selecionado.</p>}
              <p className="text-xs text-texto-auxiliar">Arestas geradas ({currentEdges.length})</p>
            </div>

            {/* Tipo de Nó */}
            <div className="bg-fundo-cartao border border-borda rounded-xl p-3">
              <p className="text-[10px] uppercase tracking-widest text-texto-auxiliar mb-2">Tipo de Nó</p>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(TYPE_LABELS) as NodeType[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setNodeType(t)}
                    className={`py-1.5 text-[11px] font-semibold rounded-lg border transition-all ${
                      nodeType === t
                        ? 'border-transparent text-black'
                        : 'border-borda text-texto-auxiliar hover:border-borda-hover'
                    }`}
                    style={nodeType === t ? { backgroundColor: TYPE_COLORS[t] } : {}}
                  >
                    {TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            {/* ID e Label do Nó */}
            <div className="bg-fundo-cartao border border-borda rounded-xl p-3 flex flex-col gap-2">
              <p className="text-[10px] uppercase tracking-widest text-texto-auxiliar">Próximo nó</p>
              <input
                type="text"
                value={nodeId}
                onChange={(e) => setNodeId(e.target.value)}
                placeholder="ID (ex: T_C_CORRIDOR_1)"
                className="w-full bg-fundo-principal border border-borda rounded-lg px-2.5 py-1.5 text-xs text-texto-principal placeholder:text-texto-auxiliar outline-none focus:border-destaque"
              />
              <input
                type="text"
                value={nodeLabel}
                onChange={(e) => setNodeLabel(e.target.value)}
                placeholder="Label (ex: C01 - Lab. Informática)"
                className="w-full bg-fundo-principal border border-borda rounded-lg px-2.5 py-1.5 text-xs text-texto-principal placeholder:text-texto-auxiliar outline-none focus:border-destaque"
              />
              <p className="text-[10px] text-texto-auxiliar">
                Deixe o ID vazio para gerar automaticamente. Para reutilizar um nó, clique nele no modo corredor.
              </p>
            </div>

            {/* Alternadores */}
            <div className="bg-fundo-cartao border border-borda rounded-xl p-3">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-texto-secundario">
                <input
                  type="checkbox"
                  checked={showExisting}
                  onChange={(e) => setShowExisting(e.target.checked)}
                  className="accent-destaque"
                />
                Mostrar nós existentes (referência)
              </label>
            </div>

            {/* Lista de nós colocados */}
            <div className="bg-fundo-cartao border border-borda rounded-xl p-3 flex-1 overflow-hidden">
              <p className="text-[10px] uppercase tracking-widest text-texto-auxiliar mb-2">
                Nós colocados ({nodesOnFloor.length})
              </p>
              <ul className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                {nodesOnFloor.length === 0 && (
                  <li className="text-xs text-texto-auxiliar">Nenhum nó neste andar ainda.</li>
                )}
                {nodesOnFloor.map((n) => (
                  <li
                    key={n.id}
                    className={`flex items-center gap-2 text-[11px] py-1 px-2 rounded-lg cursor-pointer transition-colors ${
                      selectedNode?.id === n.id ? 'bg-destaque/15' : 'hover:bg-fundo-cartao-hover'
                    }`}
                    onClick={() => setSelectedNode(n.id === selectedNode?.id ? null : n)}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: islands.has(n.id) ? ISSUE_COLORS[islands.get(n.id)!] : TYPE_COLORS[n.type as NodeType] }}
                    />
                    <span className="flex-1 truncate text-texto-secundario">
                      {n.id}
                      {islands.has(n.id) && <small className="block">{ISSUE_LABELS[islands.get(n.id)!]}</small>}
                    </span>
                    <span className="text-texto-auxiliar shrink-0">{n.x},{n.y}</span>
                    <button
                      onClick={(e) => { e.stopPropagation(); removeNode(n.id); }}
                      className="text-red-400 hover:text-red-300 shrink-0 leading-none"
                      aria-label={`Remover nó ${n.id}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>

          </div>

          {/* Área do Mapa */}
          <div className="flex-1 min-w-0 flex flex-col gap-3">

            {/* Coordenadas */}
            <div className="flex items-center gap-4 text-xs text-texto-auxiliar bg-fundo-cartao border border-borda rounded-xl px-4 py-2">
              <span>Cursor: <span className="text-destaque font-bold">
                {hover ? `x: ${hover.x}% · y: ${hover.y}%` : '—'}
              </span></span>
              {selectedNode && (
                <span>Selecionado: <span className="text-destaque font-bold">{selectedNode.id}</span> · {selectedNode.x},{selectedNode.y}</span>
              )}
              <span className="ml-auto hidden sm:inline">
                <span className="inline-flex items-center gap-1">
                  {(Object.keys(TYPE_COLORS) as NodeType[]).map((t) => (
                    <span key={t} className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: TYPE_COLORS[t] }} />
                      <span>{TYPE_LABELS[t]}</span>
                    </span>
                  ))}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap gap-3 text-xs" aria-label="Legenda de conexões">
              <span className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ backgroundColor: ISSUE_COLORS.solto }} /> Sem conexões</span>
              <span className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ backgroundColor: ISSUE_COLORS.isolado }} /> Fora do componente principal</span>
            </div>

            {/* Mapa */}
            <div
              ref={imgRef}
              className={`relative w-full cursor-crosshair rounded-xl overflow-hidden ring-1 ring-borda select-none ${drawingPencil ? 'touch-none' : ''}`}
              onClick={handleClick}
              onPointerDown={handlePointerDown}
              onPointerMove={sampleStroke}
              onPointerUp={handlePointerUp}
              onPointerCancel={(event) => { if (stroke.current?.id === event.pointerId) cancelStroke(); }}
              onLostPointerCapture={(event) => { if (stroke.current?.id === event.pointerId) cancelStroke(); }}
              onMouseMove={(event) => { if (!drawingPencil) setHover(imagePoint(event)); }}
              onMouseLeave={() => setHover(null)}
              role="application"
              aria-label="Mapa para colocar nós de navegação"
            >
              <Image
                src={FLOOR_IMAGES[floor]}
                alt={`Mapa ${FLOOR_LABELS[floor]}`}
                className="w-full h-auto block pointer-events-none"
                priority
              />

              {/* Overlay SVG para nós */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {currentEdges.map((edge) => {
                  const from = allNodes.get(edge.from)!;
                  const to = allNodes.get(edge.to)!;
                  return from.floor === floor && (
                    <line key={JSON.stringify([edge.from, edge.to])} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                      stroke={edge.accessible ? '#0284c7' : '#ea580c'} strokeWidth="0.4" />
                  );
                })}

                {liveStroke.length > 1 && (
                  <polyline data-pencil-preview points={liveStroke.map(({ x, y }) => `${x},${y}`).join(' ')}
                    stroke="#0891b2" strokeWidth="0.65" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                )}

                {polygon.length > 0 && <>
                  {polygon.length > 1 && <polyline points={polygon.map(({ x, y }) => `${x},${y}`).join(' ')}
                    fill="none" stroke="#0284c7" strokeWidth="0.45" />}
                  {polygon.map(({ x, y }, index) => (
                    <circle key={index} cx={x} cy={y} r="0.8" fill="#0284c7"
                      className={index === 0 && polygon.length >= 3 ? 'pointer-events-auto cursor-pointer' : undefined}
                      onClick={index === 0 && polygon.length >= 3 ? (event) => { event.stopPropagation(); finishPolygon(); } : undefined}>
                      <title>{index === 0 && polygon.length >= 3 ? 'Fechar polígono' : `Vértice ${index + 1}`}</title>
                    </circle>
                  ))}
                </>}

                {/* Nós existentes */}
                {showExisting && existingNodes.map((n) => (
                  <g key={`existing-${n.id}`}>
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r="0.7"
                      fill={islands.has(n.id) ? ISSUE_COLORS[islands.get(n.id)!] : TYPE_COLORS[n.type as NodeType] ?? '#888'}
                      opacity={previous?.id === n.id || islands.has(n.id) ? 1 : 0.48}
                      className={drawingCorridor ? 'pointer-events-auto cursor-pointer' : undefined}
                      onClick={drawingCorridor ? (event) => { event.stopPropagation(); appendToCorridor(n); } : undefined}
                      data-connectivity={islands.get(n.id)}
                    ><title>{[n.label || n.id, islands.has(n.id) && ISSUE_LABELS[islands.get(n.id)!]].filter(Boolean).join(' · ')}</title></circle>
                  </g>
                ))}

                {/* Nós novos */}
                {nodesOnFloor.map((n) => (
                  <g key={n.id}>
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r="1"
                      fill={islands.has(n.id) ? ISSUE_COLORS[islands.get(n.id)!] : TYPE_COLORS[n.type as NodeType]}
                      stroke={selectedNode?.id === n.id || previous?.id === n.id ? '#fff' : 'rgba(0,0,0,0.5)'}
                      strokeWidth={selectedNode?.id === n.id ? '0.5' : '0.25'}
                      opacity="0.9"
                      className={drawingCorridor ? 'pointer-events-auto cursor-pointer' : undefined}
                      onClick={drawingCorridor ? (event) => { event.stopPropagation(); appendToCorridor(n); } : undefined}
                      data-connectivity={islands.get(n.id)}
                    ><title>{[n.label || n.id, islands.has(n.id) && ISSUE_LABELS[islands.get(n.id)!]].filter(Boolean).join(' · ')}</title></circle>
                  </g>
                ))}

                {/* Coordenadas do mouse */}
                {hover && !drawingPencil && (
                  <>
                    <line x1={hover.x} y1="0" x2={hover.x} y2="100" stroke="#00d9ff" strokeWidth="0.15" opacity="0.4" />
                    <line x1="0" y1={hover.y} x2="100" y2={hover.y} stroke="#00d9ff" strokeWidth="0.15" opacity="0.4" />
                    <circle cx={hover.x} cy={hover.y} r="0.8" fill="none" stroke="#00d9ff" strokeWidth="0.3" opacity="0.8" />
                  </>
                )}
              </svg>
            </div>

            {/* Output TypeScript */}
            <div className="bg-fundo-cartao border border-borda rounded-xl p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[10px] uppercase tracking-widest text-texto-auxiliar">
                  Nós e arestas para adicionar ao grafo
                </p>
                <button
                  onClick={copyTS}
                  className="text-[11px] text-destaque hover:opacity-80 transition-opacity"
                >
                  {copied ? '✓ Copiado!' : 'Copiar'}
                </button>
              </div>
              <pre className="text-[11px] text-green-400 bg-fundo-principal rounded-lg p-3 overflow-x-auto max-h-48 overflow-y-auto leading-relaxed">
                {generateTS()}
              </pre>
            </div>

          </div>
        </div>

        {/* Instruções */}
        <div className="mt-4 bg-fundo-cartao border border-borda rounded-xl p-4 text-xs text-texto-auxiliar leading-relaxed">
          <p className="font-bold text-texto-secundario mb-2">Fluxo de trabalho recomendado:</p>
          <ol className="list-decimal list-inside flex flex-col gap-1">
            <li>Comece pelo <strong className="text-texto-principal">Térreo</strong> — coloque os nós de <span style={{color: TYPE_COLORS.juncao}}>Junção</span> e <span style={{color: TYPE_COLORS.corredor}}>Corredor</span> sobre os corredores centrais do mapa primeiro.</li>
            <li>Adicione as <span style={{color: TYPE_COLORS.entrada}}>Entradas</span> de cada bloco (onde o corredor entra no bloco).</li>
            <li>Adicione as <span style={{color: TYPE_COLORS.escada}}>Escadas</span> e a <span style={{color: TYPE_COLORS.rampa}}>Rampa</span> — clique nos nós já cadastrados para reutilizá-los.</li>
            <li>Adicione as <span style={{color: TYPE_COLORS.sala}}>Salas</span> individualmente.</li>
            <li>Repita para o <strong className="text-texto-principal">Andar Superior</strong> e <strong className="text-texto-principal">Subsolo</strong>.</li>
            <li>Depois de revisar o traçado na planta, acrescente os nós e arestas exportados aos arrays existentes.</li>
          </ol>
        </div>

      </div>
    </div>
  );
}