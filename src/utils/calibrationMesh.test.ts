import type { NavNode } from '@/data/navigationGraph';
import { buildAreaMesh, edgeKey, graphIslands, pointInPolygon } from './calibrationMesh';

const patio = [
  { x: 0, y: 0 }, { x: 10.5, y: 0 }, { x: 10.5, y: 3.5 },
  { x: 3.5, y: 3.5 }, { x: 3.5, y: 10.5 }, { x: 0, y: 10.5 },
];
const node = (id: string, x: number, y: number, floor: NavNode['floor'] = 'terreo'): NavNode =>
  ({ id, x, y, floor, type: 'corredor' });

test('gera vizinhos ortogonais e diagonais, sem cortar o canto côncavo', () => {
  let id = 0;
  const existing = [node('perto', 13, 3.5), node('limite', 14.5, 3.5), node('outro-andar', 13, 3.5, 'superior')];
  const mesh = buildAreaMesh(patio, 'terreo', { nodes: existing, edges: [] }, () => 'novo-' + ++id)!;
  expect(mesh.nodes.every((point) => pointInPolygon(point, patio))).toBe(true);
  const at = (x: number, y: number) => mesh.nodes.find((point) => point.x === x && point.y === y)!.id;
  const keys = new Set(mesh.edges.map(edgeKey));
  expect(keys.has(edgeKey({ from: at(0, 0), to: at(3.5, 3.5) }))).toBe(true);
  expect(keys.has(edgeKey({ from: at(0, 0), to: at(0, 3.5) }))).toBe(true);
  expect(keys.has(edgeKey({ from: at(3.5, 7), to: at(7, 3.5) }))).toBe(false);
  expect(keys.has(edgeKey({ from: at(10.5, 3.5), to: 'perto' }))).toBe(true);
  expect(mesh.edges.some((edge) => ['limite', 'outro-andar'].includes(edge.to))).toBe(false);
});

test('reutiliza pontos da grade e evita repetir arestas existentes', () => {
  let id = 0;
  const existing = { nodes: [node('a', 0, 0), node('b', 3.5, 0)], edges: [{ from: 'b', to: 'a' }] };
  const mesh = buildAreaMesh(patio, 'terreo', existing, () => 'novo-' + ++id)!;
  expect(mesh.nodes.some(({ x, y }) => y === 0 && (x === 0 || x === 3.5))).toBe(false);
  expect(mesh.edges.map(edgeKey)).not.toContain(edgeKey(existing.edges[0]));
});

test('recusa um polígono cruzado e destaca nós soltos e grupos fora do acesso principal', () => {
  const crossed = [{ x: 0, y: 0 }, { x: 7, y: 7 }, { x: 7, y: 0 }, { x: 0, y: 7 }];
  expect(buildAreaMesh(crossed, 'terreo', { nodes: [], edges: [] }, () => 'x')).toBeNull();

  const connected = { nodes: [node('T_ENTRY', 0, 0), node('andar', 0, 0, 'superior'), node('a', 7, 0), node('b', 7, 7), node('so', 0, 7)],
    edges: [{ from: 'T_ENTRY', to: 'andar' }, { from: 'a', to: 'b' }] };
  expect(graphIslands(connected)).toEqual(new Map([['a', 'isolado'], ['b', 'isolado'], ['so', 'solto']]));
  expect(graphIslands({ ...connected, edges: [...connected.edges, { from: 'a', to: 'andar' }] }))
    .toEqual(new Map([['so', 'solto']]));
});
