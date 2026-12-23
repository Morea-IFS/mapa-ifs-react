import { CAMPUS_GRAPH, findPath, type NavGraph, type NavNode } from '@/data/navigationGraph';
import { buildWallMask, crossesWall, type WallMask } from './wallMask';
import { CALIBRATION_BY_FLOOR, gpsToImagePercent, type ControlPoint } from './gpsToImagePercent';
import { addGpsOrigin, corridorEdge, findGpsSnap, GPS_ORIGIN, MAX_GPS_SNAP_DISTANCE } from './routePrototype';

const start: NavNode = { id: 'a', floor: 'terreo', x: 10, y: 20, type: 'corredor' };
const end: NavNode = { ...start, id: 'b', x: 30 };
const stair: NavNode = { ...start, id: 'c', x: 30, y: 21, type: 'escada' };
const upstairs: NavNode = { ...start, id: 'd', floor: 'superior', y: 21 };
const upstairsEnd: NavNode = { ...upstairs, id: 'e', x: 30 };
const graph: NavGraph = {
  nodes: [start, end, stair, upstairs, upstairsEnd],
  edges: [{ from: 'a', to: 'b', weight: 28 }, { from: 'b', to: 'c' }, { from: 'd', to: 'e' }],
};

test.each(['terreo', 'superior', 'subsolo'] as const)('calibra os três controles e interpola o centro do piso %s', (floor) => {
  const controls = CALIBRATION_BY_FLOOR[floor];
  for (const { lat, lng, x, y } of controls) {
    expect(gpsToImagePercent(lat, lng, floor)).toEqual({ x, y });
  }
  const average = (key: keyof ControlPoint) => controls.reduce((total, point) => total + point[key] / 3, 0);
  const center = gpsToImagePercent(average('lat'), average('lng'), floor);
  expect(center?.x).toBeCloseTo(average('x'));
  expect(center?.y).toBeCloseTo(average('y'));
});

test('usa por padrão o Térreo com Leste à esquerda e Oeste à direita', () => {
  expect(gpsToImagePercent(-10.93871378944648, -37.656336911038224)).toEqual({ x: 6.9, y: 76.78 });
  expect(gpsToImagePercent(-10.939392860062714, -37.657866908178335)).toEqual({ x: 94.99, y: 59.33 });
});

test('limita ambos os eixos dentro da margem e preserva posições além dela', () => {
  const [a, b, c] = CALIBRATION_BY_FLOOR.terreo;
  function projectImagePoint(x: number, y: number) {
    const bx = b.x - a.x;
    const by = b.y - a.y;
    const cx = c.x - a.x;
    const cy = c.y - a.y;
    const det = bx * cy - by * cx;
    const u = ((x - a.x) * cy - (y - a.y) * cx) / det;
    const v = (bx * (y - a.y) - by * (x - a.x)) / det;
    return gpsToImagePercent(
      a.lat + u * (b.lat - a.lat) + v * (c.lat - a.lat),
      a.lng + u * (b.lng - a.lng) + v * (c.lng - a.lng),
    );
  }
  expect(projectImagePoint(-7.99, 107.99)).toEqual({ x: 0, y: 100 });
  expect(projectImagePoint(107.99, -7.99)).toEqual({ x: 100, y: 0 });
  expect(projectImagePoint(-8.01, 102)).toEqual({ x: -8.01, y: 102 });
  expect(projectImagePoint(-7.99, 108.01)).toEqual({ x: -7.99, y: 108.01 });
});

test('começa no ponto projetado e divide o peso da aresta sem alterar o grafo', () => {
  const projected = addGpsOrigin({ x: 15, y: 21 }, 'terreo', true, graph)!;
  expect(findPath(GPS_ORIGIN, 'b', true, projected)).toMatchObject({
    path: [{ id: GPS_ORIGIN, floor: 'terreo', x: 15, y: 20 }, { id: 'b' }],
    totalDistance: 21,
  });
  expect(findPath(GPS_ORIGIN, 'a', true, projected)?.totalDistance).toBe(7);
  expect(graph.nodes).toHaveLength(5);
  expect(addGpsOrigin({ x: 15, y: 21 }, 'subsolo', false, graph)).toBeNull();
  expect(addGpsOrigin({ x: 15, y: 100 }, 'terreo', false, graph)).toBeNull();
});

test('usa o andar indicado e exclui escadas e trechos explicitamente inacessíveis', () => {
  const upstairsGraph = addGpsOrigin({ x: 15, y: 20 }, 'superior', false, graph)!;
  expect(findPath(GPS_ORIGIN, 'e', false, upstairsGraph)?.path[0].floor).toBe('superior');
  expect(corridorEdge(end, stair)).toMatchObject({ weight: 1, accessible: false });
  expect(corridorEdge(start, upstairs)).toBeNull();
  expect(addGpsOrigin({ x: 30, y: 21 }, 'terreo', true, {
    nodes: graph.nodes, edges: [{ ...graph.edges[0], accessible: false }, graph.edges[1]],
  })).toBeNull();
  expect(findPath('b', 'a', false, graph)?.totalDistance).toBe(28);
});

test('recusa pontos além de 14% até cadastrar um caminho perto do GPS', () => {
  const route = { nodes: [start, end], edges: [corridorEdge(start, end)!] };
  expect(MAX_GPS_SNAP_DISTANCE).toBe(14);
  const limit = { x: 15, y: start.y + 14 };
  expect(addGpsOrigin(limit, 'terreo', false, route)).not.toBeNull();

  const beyond = { ...limit, y: limit.y + 0.01 };
  expect(addGpsOrigin(beyond, 'terreo', false, route)).toBeNull();
  const newPath = { ...start, id: 'patio', x: 15, y: 30 };
  const updated = {
    nodes: [...route.nodes, newPath],
    edges: [...route.edges, corridorEdge(end, newPath)!],
  };
  const snapped = addGpsOrigin(beyond, 'terreo', false, updated)!;
  expect(findPath(GPS_ORIGIN, end.id, false, snapped)).not.toBeNull();
});

function darkRows(...rows: number[]): WallMask {
  const width = 101;
  const height = 101;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const y of rows) {
    for (let x = 0; x < width; x++) {
      const pixel = (y * width + x) * 4;
      data.fill(85, pixel, pixel + 3);
    }
  }
  return buildWallMask({ width, height, data, colorSpace: 'srgb' });
}

test('um único pixel escuro já faz o snap procurar a próxima aresta', () => {
  const point = { x: 50, y: 50 };
  const near = [{ ...start, id: 'near-a', x: 40, y: 55 }, { ...end, id: 'near-b', x: 60, y: 55 }] as const;
  const farther = [{ ...start, id: 'far-a', x: 40, y: 39 }, { ...end, id: 'far-b', x: 60, y: 39 }] as const;
  const graph = { nodes: [...near, ...farther], edges: [corridorEdge(...farther)!, corridorEdge(...near)!] };
  expect(findGpsSnap(point, 'terreo', false, graph, darkRows()))
    .toMatchObject({ node: { x: 50, y: 55 } });
  const wall = darkRows(51);
  expect(findGpsSnap(point, 'terreo', false, graph, wall))
    .toMatchObject({ node: { x: 50, y: 39 } });
  const routed = addGpsOrigin(point, 'terreo', false, graph, wall)!;
  expect(findPath(GPS_ORIGIN, 'far-b', false, routed)?.path[0]).toMatchObject({ x: 50, y: 39 });
});

test('recusa o snap quando todas as arestas elegíveis no raio estão bloqueadas', () => {
  const point = { x: 50, y: 50 };
  const a = { ...start, x: 40, y: 55 };
  const b = { ...end, x: 60, y: 55 };
  const stairs = { ...stair, x: 60, y: 45 };
  const otherFloor = [{ ...upstairs, x: 40, y: 48 }, { ...upstairsEnd, x: 60, y: 48 }] as const;
  const graph = {
    nodes: [a, b, stairs, ...otherFloor],
    edges: [corridorEdge(a, b)!, corridorEdge(b, stairs)!, corridorEdge(...otherFloor)!],
  };
  const wall = darkRows(51);
  expect(findGpsSnap(point, 'terreo', true, graph, wall)).toBeNull();
  expect(addGpsOrigin(point, 'terreo', true, graph, wall)).toBeNull();
  expect(findGpsSnap({ ...point, y: 80 }, 'terreo', true, graph, wall)).toBeNull();
  expect(findGpsSnap(point, 'superior', true, graph, wall))
    .toMatchObject({ node: { y: 48 } });
});

test('verifica pixels tocados na diagonal e exige os três canais abaixo de 110', () => {
  const width = 3;
  const height = 3;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const image: ImageData = { width, height, data, colorSpace: 'srgb' };
  const from = { x: 5, y: 5 };
  const to = { x: 95, y: 95 };
  // O pixel (1, 0) toca o segmento em um canto e não é visitado pelo Bresenham comum.
  data.set([109, 110, 109, 255], 4);
  expect(crossesWall(buildWallMask(image), from, to)).toBe(false);
  data.set([109, 109, 109, 255], 4);
  expect(crossesWall(buildWallMask(image), from, to)).toBe(true);
  expect(crossesWall(buildWallMask(image), to, from)).toBe(true);
});

test.each([
  ['S_B07', { x: 58.8, y: 72.2 }, 'CAL_SUPERIOR_547'],
  ['S_B08', { x: 62, y: 72.2 }, 'CAL_SUPERIOR_548'],
  ['S_B10', { x: 68.85, y: 69.73 }, 'CAL_SUPERIOR_550'],
])('parte do nó existente de %s e usa sua saída calibrada', (id, point, exit) => {
  // A parede norte e as letras na planta não interferem no posicionamento dentro de um contorno conhecido.
  const walls = darkRows(70, 72);
  const origin = addGpsOrigin(point, 'superior', false, CAMPUS_GRAPH, walls)!;
  expect(origin.originId).toBe(id);
  expect(origin.nodes).toBe(CAMPUS_GRAPH.nodes);
  expect(findPath(origin.originId, 'T_ENTRY', false, origin)?.path.slice(0, 2).map(({ id }) => id))
    .toEqual([id, exit]);
});

test('prioriza uma sala visível a menos de 4% e recusa uma sala próxima atrás de uma parede', () => {
  const room: NavNode = { ...start, id: 'sala', type: 'sala', x: 15, y: 22 };
  const roomGraph = { nodes: [...graph.nodes, room], edges: [...graph.edges, corridorEdge(start, room)!] };
  const point = { x: 15, y: 19 };
  expect(findGpsSnap(point, 'terreo', false, roomGraph, darkRows())).toMatchObject({ kind: 'room', node: { id: 'sala' } });
  expect(findGpsSnap(point, 'terreo', false, roomGraph, darkRows(21))).toMatchObject({ kind: 'edge' });
  expect(findGpsSnap({ x: 15, y: 18 }, 'terreo', false, roomGraph, darkRows())).toMatchObject({ kind: 'edge' });
});
