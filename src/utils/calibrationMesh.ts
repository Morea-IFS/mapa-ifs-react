import { nodeDistance, type FloorLevel, type NavEdge, type NavGraph, type NavNode } from '@/data/navigationGraph';
import type { ImagePoint } from './gpsToImagePercent';
import { corridorEdge } from './routePrototype';

const STEP = 3.5;
const CONNECTION_RANGE = 4;
const EPSILON = 1e-9;

export const edgeKey = ({ from, to }: NavEdge) => JSON.stringify(from < to ? [from, to] : [to, from]);

function vector(from: ImagePoint, to: ImagePoint): ImagePoint {
  return { x: to.x - from.x, y: to.y - from.y };
}

const cross = (a: ImagePoint, b: ImagePoint) => a.x * b.y - a.y * b.x;
const dot = (a: ImagePoint, b: ImagePoint) => a.x * b.x + a.y * b.y;
const inUnit = (value: number) => value >= -EPSILON && value <= 1 + EPSILON;

function onSegment(point: ImagePoint, from: ImagePoint, to: ImagePoint): boolean {
  const span = vector(from, to);
  const offset = vector(from, point);
  const lengthSquared = dot(span, span);
  return lengthSquared === 0 ? nodeDistance(point, from) <= EPSILON
    : Math.abs(cross(span, offset)) <= EPSILON && inUnit(dot(offset, span) / lengthSquared);
}

function segments(polygon: readonly ImagePoint[]) {
  return polygon.map((point, index) => [point, polygon[(index + 1) % polygon.length]] as const);
}

export function pointInPolygon(point: ImagePoint, polygon: readonly ImagePoint[]): boolean {
  let inside = false;
  for (const [a, b] of segments(polygon)) {
    if (onSegment(point, a, b)) return true;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < a.x + (b.x - a.x) * (point.y - a.y) / (b.y - a.y)) {
      inside = !inside;
    }
  }
  return inside;
}

// Frações do primeiro segmento que encontram o segundo, incluindo sobreposições.
function intersections(a: ImagePoint, b: ImagePoint, c: ImagePoint, d: ImagePoint): number[] {
  const u = vector(a, b);
  const v = vector(c, d);
  const offset = vector(a, c);
  const denominator = cross(u, v);
  if (Math.abs(denominator) > EPSILON) {
    const t = cross(offset, v) / denominator;
    return inUnit(t) && inUnit(cross(offset, u) / denominator) ? [t] : [];
  }
  if (Math.abs(cross(offset, u)) > EPSILON) return [];
  return [c, d].filter((point) => onSegment(point, a, b)).map((point) => dot(vector(a, point), u) / dot(u, u))
    .concat([a, b].flatMap((point, index) => onSegment(point, c, d) ? [index] : []));
}

function isSimplePolygon(polygon: readonly ImagePoint[]): boolean {
  if (polygon.length < 3) return false;
  const sides = segments(polygon);
  const area = sides.reduce((sum, [a, b]) => sum + cross(a, b), 0);
  if (Math.abs(area) <= EPSILON || sides.some(([a, b]) => nodeDistance(a, b) <= EPSILON)) return false;
  return !sides.some(([a, b], index) => sides.slice(index + 2).some(([c, d], offset) =>
    !(index === 0 && offset === sides.length - 3) && intersections(a, b, c, d).length > 0,
  ));
}

function followsPolygon(from: ImagePoint, to: ImagePoint, polygon: readonly ImagePoint[], allowExit: boolean): boolean {
  const cuts = [0, 1, ...segments(polygon).flatMap(([a, b]) => intersections(from, to, a, b))]
    .map((t) => Math.max(0, Math.min(1, t))).sort((a, b) => a - b);
  const delta = vector(from, to);
  let exited = false;
  for (let i = 1; i < cuts.length; i++) {
    if (cuts[i] - cuts[i - 1] <= EPSILON) continue;
    const t = (cuts[i] + cuts[i - 1]) / 2;
    const inside = pointInPolygon({ x: from.x + delta.x * t, y: from.y + delta.y * t }, polygon);
    if (inside && exited) return false;
    if (!inside && !allowExit) return false;
    if (!inside) exited = true;
  }
  return true;
}

const gridKey = (x: number, y: number) => `${x}:${y}`;

export function buildAreaMesh(
  polygon: readonly ImagePoint[], floor: FloorLevel, existing: NavGraph, nextId: () => string,
): { nodes: NavNode[]; edges: NavEdge[] } | null {
  if (!isSimplePolygon(polygon)) return null;
  const nodes: NavNode[] = [];
  const edges: NavEdge[] = [];
  const grid = new Map<string, NavNode>();
  const floorNodes = existing.nodes.filter((node) => node.floor === floor);
  const occupied = new Map(floorNodes.map((node) => [gridKey(node.x, node.y), node]));
  for (let x = 0; x <= 100; x += STEP) {
    for (let y = 0; y <= 100; y += STEP) {
      if (!pointInPolygon({ x, y }, polygon)) continue;
      const key = gridKey(x, y);
      const alreadyPlaced = occupied.get(key);
      const node = alreadyPlaced ?? { id: nextId(), x, y, floor, type: 'corredor', label: '' } satisfies NavNode;
      if (!alreadyPlaced) nodes.push(node);
      grid.set(key, node);
    }
  }

  const seen = new Set(existing.edges.map(edgeKey));
  function connect(from: NavNode, to: NavNode, allowExit: boolean) {
    const edge = corridorEdge(from, to);
    if (!edge || !edge.weight || seen.has(edgeKey(edge)) || !followsPolygon(from, to, polygon, allowExit)) return;
    seen.add(edgeKey(edge));
    edges.push(edge);
  }

  for (const node of grid.values()) {
    for (const [dx, dy] of [[STEP, 0], [0, STEP], [STEP, STEP], [STEP, -STEP]]) {
      const neighbor = grid.get(gridKey(node.x + dx, node.y + dy));
      if (neighbor) connect(node, neighbor, false);
    }

    const onBoundary = [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]].some(([dx, dy]) =>
      !grid.has(gridKey(node.x + dx, node.y + dy)),
    );
    if (!onBoundary) continue;

    for (const existingNode of floorNodes) {
      if (nodeDistance(node, existingNode) < CONNECTION_RANGE) {
        connect(node, existingNode, !pointInPolygon(existingNode, polygon));
      }
    }
  }
  return { nodes, edges };
}

export function graphIslands(graph: NavGraph): Map<string, 'solto' | 'isolado'> {
  const neighbors = new Map(graph.nodes.map((node) => [node.id, new Set<string>()]));
  for (const { from, to } of graph.edges) {
    if (from === to || !neighbors.has(from) || !neighbors.has(to)) continue;
    neighbors.get(from)!.add(to);
    neighbors.get(to)!.add(from);
  }

  function component(start: string, visited: Set<string>): Set<string> {
    const reached = new Set([start]);
    const queue = [start];
    visited.add(start);
    for (const id of queue) {
      for (const next of neighbors.get(id)!) {
        if (visited.has(next)) continue;
        visited.add(next);
        reached.add(next);
        queue.push(next);
      }
    }
    return reached;
  }

  const visited = new Set<string>();
  let main = new Set<string>();
  if (neighbors.get('T_ENTRY')?.size) {
    main = component('T_ENTRY', visited);
  } else {
    for (const id of neighbors.keys()) {
      if (visited.has(id)) continue;
      const reached = component(id, visited);
      if (reached.size > main.size) main = reached;
    }
  }

  const islands = new Map<string, 'solto' | 'isolado'>();
  for (const [id, links] of neighbors) {
    if (!links.size) islands.set(id, 'solto');
    else if (!main.has(id)) islands.set(id, 'isolado');
  }
  return islands;
}
