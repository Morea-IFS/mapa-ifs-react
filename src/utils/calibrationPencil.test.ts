import { findPath, type NavGraph, type NavNode } from '@/data/navigationGraph';
import { connectStroke, simplifyStroke } from './calibrationPencil';

const node = (id: string, x: number, y: number, floor: NavNode['floor'] = 'terreo'): NavNode =>
  ({ id, x, y, floor, type: 'corredor' });

function ids() {
  let index = 0;
  return () => 'CAL_TERREO_' + ++index;
}

test('RDP remove oscilações pequenas e mantém a curva', () => {
  expect(simplifyStroke([{ x: 0, y: 0 }, { x: 4, y: 0.4 }, { x: 8, y: 0 }, { x: 8, y: 6 }]))
    .toEqual([{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 6 }]);
});

test('liga os dois sentidos de um traço a uma junção sobre uma aresta cruzada', () => {
  const base: NavGraph = {
    nodes: [node('leste', 20, 10), node('oeste', 0, 10)],
    edges: [{ from: 'leste', to: 'oeste' }],
  };
  const stroke = connectStroke([{ x: 10, y: 0 }, { x: 10, y: 20 }], 'terreo', base, ids());
  const crossing = stroke.nodes.find(({ x, y }) => x === 10 && y === 10)!;
  const start = stroke.nodes.find(({ y }) => y === 0)!;
  const graph = { nodes: [...base.nodes, ...stroke.nodes], edges: [...base.edges, ...stroke.edges] };
  expect(findPath(start.id, 'oeste', false, graph)?.path.map(({ id }) => id)).toEqual([start.id, crossing.id, 'oeste']);
  expect(findPath('leste', start.id, false, graph)?.totalDistance).toBe(20);
  expect(stroke.edges.filter(({ from, to }) => from === crossing.id || to === crossing.id)).toHaveLength(4);
});

test('liga a menos de 2,5%, só no mesmo andar, e conserva a restrição da aresta dividida', () => {
  const base: NavGraph = {
    nodes: [node('inicio', 0, 10), node('fim', 20, 10), node('longe', 7, 14.5), node('outro', 10, 11, 'superior')],
    edges: [{ from: 'inicio', to: 'fim', accessible: false }],
  };
  const stroke = connectStroke([{ x: 7, y: 12 }, { x: 13, y: 12 }], 'terreo', base, ids());
  const graph = { nodes: [...base.nodes, ...stroke.nodes], edges: [...base.edges, ...stroke.edges] };
  const start = stroke.nodes.find(({ x, y }) => x === 7 && y === 12)!;
  expect(findPath(start.id, 'inicio', false, graph)).not.toBeNull();
  expect(findPath(start.id, 'inicio', true, graph)).toBeNull();
  expect(findPath(start.id, 'longe', false, graph)).toBeNull();
  expect(findPath(start.id, 'outro', false, graph)).toBeNull();
});
