import { CAMPUS_GRAPH, canTraverseEdge, isCalibratedEdge, nodeDistance, type FloorLevel, type NavEdge, type NavNode } from '@/data/navigationGraph';
import type { ImagePoint } from './gpsToImagePercent';
import { crossesWall, type WallMask } from './wallMask';

export const GPS_ORIGIN = '__mero-gps-origin';
export const MAX_GPS_SNAP_DISTANCE = 18;
const ROOM_SNAP_DISTANCE = 4;
export const OUTSIDE_MAPPED_PATHS = 'Você está fora dos caminhos mapeados. Aproxime-se de um corredor ou entrada.';
export const WALL_CHECK_LOADING = 'Verificando as paredes da planta deste andar…';
export const WALL_CHECK_FAILED = 'Não foi possível verificar as paredes deste andar. Escolha um local como origem ou recarregue a página.';

export function insideImage({ x, y }: ImagePoint): boolean {
  return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 100 && y >= 0 && y <= 100;
}

export function corridorEdge(from: NavNode, to: NavNode): NavEdge | null {
  if (from.id === to.id || from.floor !== to.floor) return null;
  return {
    from: from.id, to: to.id, weight: nodeDistance(from, to),
    accessible: from.type !== 'escada' && to.type !== 'escada',
  };
}

interface SnapCandidate {
  kind: 'edge';
  node: NavNode;
  edge: NavEdge;
  from: NavNode;
  to: NavNode;
  fraction: number;
  distance: number;
}

export function findGpsSnap(point: ImagePoint, floor: FloorLevel, accessible: boolean, graph = CAMPUS_GRAPH, walls?: WallMask) {
  if (!insideImage(point)) return null;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const candidates: SnapCandidate[] = [];
  const connectedRooms = new Set<string>();

  const onSameFloor = (node: NavNode) => node.floor === floor && node.type === 'sala';
  const rooms = graph.nodes.filter(onSameFloor);
  const mappedRoom = rooms.find(({ roomBounds: bounds }) => bounds &&
    point.x >= bounds.left && point.x <= bounds.right &&
    point.y >= bounds.top && point.y <= bounds.bottom);

  for (const edge of graph.edges) {
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!from || !to || from.floor !== floor || to.floor !== floor || !canTraverseEdge(edge, from, to, accessible)) continue;
    if (from.type === 'sala') connectedRooms.add(from.id);
    if (to.type === 'sala') connectedRooms.add(to.id);
    if (mappedRoom) continue;

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) continue;
    const fraction = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared));
    const node: NavNode = {
      id: GPS_ORIGIN, x: from.x + fraction * dx, y: from.y + fraction * dy,
      floor, type: 'corredor', label: 'Minha Localização',
    };
    const distance = nodeDistance(point, node);
    if (distance <= MAX_GPS_SNAP_DISTANCE) candidates.push({ kind: 'edge', node, edge, from, to, fraction, distance });
  }

  if (mappedRoom) {
    return connectedRooms.has(mappedRoom.id) ? { kind: 'room' as const, node: mappedRoom } : null;
  }

  // Sem um contorno cadastrado, a proximidade ainda exige visão livre até a sala.
  const nearbyRooms = rooms.filter((node) => !node.roomBounds && connectedRooms.has(node.id))
    .map((node) => ({ node, distance: nodeDistance(point, node) }))
    .filter(({ distance }) => distance < ROOM_SNAP_DISTANCE)
    .sort((a, b) => a.distance - b.distance);
  const room = nearbyRooms.find(({ node }) => !walls || !crossesWall(walls, point, node));
  if (room) return { kind: 'room' as const, node: room.node };

  candidates.sort((a, b) => a.distance - b.distance);
  return candidates.find(({ node }) => !walls || !crossesWall(walls, point, node)) ?? null;
}

export function addGpsOrigin(point: ImagePoint, floor: FloorLevel, accessible: boolean, graph = CAMPUS_GRAPH, walls?: WallMask) {
  const closest = findGpsSnap(point, floor, accessible, graph, walls);
  if (!closest) return null;
  if (closest.kind === 'room') return { ...graph, originId: closest.node.id };
  const { node, edge, from, to, fraction } = closest;
  const weight = edge.weight ?? nodeDistance(from, to);
  const access = canTraverseEdge(edge, from, to, true);
  const calibrated = isCalibratedEdge(edge);
  return {
    originId: node.id,
    nodes: [...graph.nodes, node],
    edges: [...graph.edges,
      { from: node.id, to: from.id, weight: weight * fraction, accessible: access, calibrated },
      { from: node.id, to: to.id, weight: weight * (1 - fraction), accessible: access, calibrated },
    ],
  };
}
