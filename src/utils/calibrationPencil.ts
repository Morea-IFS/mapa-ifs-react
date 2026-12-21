import { canTraverseEdge, nodeDistance, type FloorLevel, type NavEdge, type NavGraph, type NavNode } from '@/data/navigationGraph';
import { edgeKey } from './calibrationMesh';
import type { ImagePoint } from './gpsToImagePercent';
import { corridorEdge } from './routePrototype';

const SIMPLIFICATION_TOLERANCE = 0.8;
const CONNECTION_DISTANCE = 2.5;
const EPSILON = 1e-8;

function offset(from: ImagePoint, to: ImagePoint): ImagePoint {
  return { x: to.x - from.x, y: to.y - from.y };
}

function at(from: ImagePoint, to: ImagePoint, fraction: number): ImagePoint {
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
}

function project(point: ImagePoint, from: ImagePoint, to: ImagePoint): number {
  const direction = offset(from, to);
  const relative = offset(from, point);
  const squaredLength = direction.x ** 2 + direction.y ** 2;
  return squaredLength === 0 ? 0 : Math.max(0, Math.min(1, (relative.x * direction.x + relative.y * direction.y) / squaredLength));
}

export function simplifyStroke(points: readonly ImagePoint[], tolerance = SIMPLIFICATION_TOLERANCE): ImagePoint[] {
  if (points.length < 3) return [...points];
  const keep = new Set([0, points.length - 1]);
  const pending = [[0, points.length - 1]];
  while (pending.length) {
    const [start, end] = pending.pop()!;
    const first = points[start];
    const last = points[end];
    let furthest = tolerance;
    let split = -1;
    for (let i = start + 1; i < end; i++) {
      const distance = nodeDistance(points[i], at(first, last, project(points[i], first, last)));
      if (distance > furthest) {
        furthest = distance;
        split = i;
      }
    }
    if (split !== -1) {
      keep.add(split);
      pending.push([start, split], [split, end]);
    }
  }
  return points.filter((_, index) => keep.has(index));
}

type Segment = { from: ImagePoint; to: ImagePoint };

function cross(a: ImagePoint, b: ImagePoint) {
  return a.x * b.y - a.y * b.x;
}

function closestPoints(stroke: Segment, existing: Segment) {
  const direction = offset(stroke.from, stroke.to);
  const otherDirection = offset(existing.from, existing.to);
  const relative = offset(stroke.from, existing.from);
  const determinant = cross(direction, otherDirection);
  if (Math.abs(determinant) > EPSILON) {
    const trace = cross(relative, otherDirection) / determinant;
    const edge = cross(relative, direction) / determinant;
    if (trace >= 0 && trace <= 1 && edge >= 0 && edge <= 1) return { trace, edge, distance: 0 };
  }

  // Entre segmentos sem cruzamento, a menor distância envolve ao menos uma ponta.
  const candidates = [
    { trace: 0, edge: project(stroke.from, existing.from, existing.to) },
    { trace: 1, edge: project(stroke.to, existing.from, existing.to) },
    { trace: project(existing.from, stroke.from, stroke.to), edge: 0 },
    { trace: project(existing.to, stroke.from, stroke.to), edge: 1 },
  ];
  return candidates.map(({ trace, edge }) => ({
    trace, edge,
    distance: nodeDistance(at(stroke.from, stroke.to, trace), at(existing.from, existing.to, edge)),
  })).reduce((nearest, candidate) => candidate.distance < nearest.distance ? candidate : nearest);
}

const pointKey = ({ x, y }: ImagePoint) => `${x.toFixed(6)}:${y.toFixed(6)}`;

export function connectStroke(points: readonly ImagePoint[], floor: FloorLevel, graph: NavGraph, nextId: () => string) {
  const vertices = simplifyStroke(points);
  const segments = vertices.slice(1).map((to, index) => ({ from: vertices[index], to, cuts: [] as { fraction: number; node: NavNode }[] }))
    .filter(({ from, to }) => nodeDistance(from, to) > EPSILON);
  const floorNodes = graph.nodes.filter((node) => node.floor === floor);
  const byId = new Map(floorNodes.map((node) => [node.id, node]));
  const byPoint = new Map(floorNodes.map((node) => [pointKey(node), node]));
  const seenEdges = new Set(graph.edges.map(edgeKey));
  const nodes: NavNode[] = [];
  const edges: NavEdge[] = [];

  function nodeAt(point: ImagePoint): NavNode {
    const key = pointKey(point);
    const existing = byPoint.get(key);
    if (existing) return existing;
    const node: NavNode = { ...point, id: nextId(), floor, type: 'corredor' };
    nodes.push(node);
    byPoint.set(key, node);
    return node;
  }

  function connect(from: NavNode, to: NavNode, accessible?: boolean) {
    const edge = corridorEdge(from, to);
    if (!edge || seenEdges.has(edgeKey(edge))) return;
    if (accessible === false) edge.accessible = false;
    seenEdges.add(edgeKey(edge));
    edges.push(edge);
  }

  for (const segment of segments) {
    segment.cuts.push({ fraction: 0, node: nodeAt(segment.from) }, { fraction: 1, node: nodeAt(segment.to) });
  }

  for (const edge of graph.edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to || nodeDistance(from, to) <= EPSILON) continue;
    const matches = segments.map((segment) => ({ segment, ...closestPoints(segment, { from, to }) }))
      .filter((match) => match.distance < CONNECTION_DISTANCE);
    const crossings = matches.filter((match) => match.distance < EPSILON);
    const nearest = matches.reduce<(typeof matches)[number] | undefined>(
      (best, match) => !best || match.distance < best.distance ? match : best, undefined,
    );

    for (const match of crossings.length ? crossings : nearest ? [nearest] : []) {
      const join = match.edge <= EPSILON ? from : match.edge >= 1 - EPSILON ? to : nodeAt(at(from, to, match.edge));
      const trace = match.distance < EPSILON && match.trace > EPSILON && match.trace < 1 - EPSILON
        ? join : nodeAt(at(match.segment.from, match.segment.to, match.trace));
      match.segment.cuts.push({ fraction: match.trace, node: trace });
      connect(trace, join);
      // Mantém a aresta existente e acrescenta os dois trechos utilizáveis pela junção.
      const accessible = canTraverseEdge(edge, from, to, true);
      connect(from, join, accessible);
      connect(join, to, accessible);
    }
  }

  for (const node of floorNodes) {
    let best: { segment: typeof segments[number]; fraction: number; point: ImagePoint } | undefined;
    let distance = CONNECTION_DISTANCE;
    for (const segment of segments) {
      const fraction = project(node, segment.from, segment.to);
      const point = at(segment.from, segment.to, fraction);
      const separation = nodeDistance(node, point);
      if (separation < distance) {
        distance = separation;
        best = { segment, fraction, point };
      }
    }
    if (!best) continue;
    const traceNode = nodeAt(best.point);
    best.segment.cuts.push({ fraction: best.fraction, node: traceNode });
    connect(traceNode, node);
  }

  for (const segment of segments) {
    segment.cuts.sort((a, b) => a.fraction - b.fraction);
    for (let i = 1; i < segment.cuts.length; i++) {
      connect(segment.cuts[i - 1].node, segment.cuts[i].node);
    }
  }
  return { nodes, edges };
}
