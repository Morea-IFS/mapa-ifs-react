import {
  NAV_NODES,
  NAV_EDGES,
  NODE_MAP,
  buildAdjacency,
  findPath,
  ROOM_OPTIONS,
  NavNode,
  RoomOption,
  preferCalibratedEdges,
} from './navigationGraph';

describe('Validação de Integridade do Grafo (Data Integrity)', () => {

  test('Todos os IDs de nós devem ser únicos', () => {
    const ids: string[] = NAV_NODES.map((n: NavNode) => n.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  test('NODE_MAP deve conter exatamente todos os nós de NAV_NODES', () => {
    expect(NODE_MAP.size).toEqual(NAV_NODES.length);
    NAV_NODES.forEach((node: NavNode) => {
      expect(NODE_MAP.get(node.id)).toBeDefined();
    });
  });

  test('Todas as arestas (NAV_EDGES) devem apontar para nós existentes no NODE_MAP', () => {
    NAV_EDGES.forEach((edge: { from: string; to: string }, index: number) => {
      const fromNode = NODE_MAP.get(edge.from);
      const toNode = NODE_MAP.get(edge.to);

      if (!fromNode) {
        throw new Error(`Aresta no índice ${index} possui 'from' inválido: "${edge.from}"`);
      }
      if (!toNode) {
        throw new Error(`Aresta no índice ${index} possui 'to' inválido: "${edge.to}"`);
      }

      expect(fromNode).toBeDefined();
      expect(toNode).toBeDefined();
    });
  });

  test('seletores do mapa oficial exibem locais identificáveis e omitem pontos de passagem', () => {
    expect(ROOM_OPTIONS.length).toBeGreaterThan(0);
    ROOM_OPTIONS.forEach((room: RoomOption) => {
      const node = NODE_MAP.get(room.id);
      expect(node).toBeDefined();
      expect(['corredor', 'juncao']).not.toContain(node?.type);
      expect(room.id).not.toMatch(/^CAL_/);
      expect(room.label).toBeTruthy();
    });
    expect(ROOM_OPTIONS.map(({ id }) => id)).toEqual(expect.arrayContaining([
      'T_ENTRY', 'T_Entrada_W', 'T_Rampa', 'T_Banheiro_1', 'T_G06', 'T_H01',
    ]));
  });
});

describe('Validação de Adjacência e Construção do Grafo', () => {

  test('buildAdjacency com accessibleOnly = false deve incluir escadas', () => {
    const adj = buildAdjacency(false);
    
    const stairNeighbors = adj.get('T_A_Escada');
    expect(stairNeighbors).toBeDefined();
    expect(stairNeighbors?.length).toBeGreaterThan(0);
  });

  test('buildAdjacency com accessibleOnly = true DEVE REMOVER nós do tipo escada', () => {
    const adj = buildAdjacency(true);

    expect(adj.get('T_A_Escada')).toBeUndefined();

    for (const [nodeId, neighbors] of adj.entries()) {
      const node = NODE_MAP.get(nodeId);
      expect(node?.type).not.toBe('escada');

      neighbors.forEach((neighbor) => {
        const neighborNode = NODE_MAP.get(neighbor.id);
        expect(neighborNode?.type).not.toBe('escada');
      });
    }
  });
});

describe('Algoritmo A* - Busca de Rotas (findPath)', () => {

  test('Deve retornar null para IDs inexistentes ou inválidos', () => {
    const path1 = findPath('NO_EXISTE_1', 'T_A01');
    const path2 = findPath('T_A01', 'NO_EXISTE_2');
    expect(path1).toBeNull();
    expect(path2).toBeNull();
  });

  test('Deve encontrar caminho direto/curto no mesmo andar (Térreo)', () => {
    const result = findPath('T_A01', 'T_A04');

    expect(result).not.toBeNull();
    if (result) {
      expect(result.path.length).toBeGreaterThan(1);
      expect(result.path[0].id).toBe('T_A01');
      expect(result.path[result.path.length - 1].id).toBe('T_A04');
      expect(result.totalDistance).toBeGreaterThan(0);
    }
  });

  test('Deve encontrar caminho com mudança de andar via Escada (Térreo -> Superior)', () => {
    const result = findPath('T_A01', 'S_A06', false);

    expect(result).not.toBeNull();
    if (result) {
      expect(result.path[0].id).toBe('T_A01');
      expect(result.path[result.path.length - 1].id).toBe('S_A06');
      expect(result.floorChanges.length).toBe(1);
      const hasStair = result.floorChanges.some((fc) => fc.type === 'escada');
      expect(hasStair).toBe(true);
    }
  });

  test('Modo Acessível: DEVE priorizar ou usar exclusivamente Rampa entre andares', () => {
    const result = findPath('T_JUNCTION_Rampa', 'S_C17', true);

    expect(result).not.toBeNull();
    if (result) {
      const hasStairs = result.path.some((node: NavNode) => node.type === 'escada');
      expect(hasStairs).toBe(false);

      const hasRamp = result.path.some((node: NavNode) => node.type === 'rampa');
      expect(hasRamp).toBe(true);
    }
  });

  test.each([
    ['T_ENTRY', 'SUB_D14', 'subsolo', 'CAL_SUBSOLO_413'],
    ['SUB_D14', 'T_ENTRY', 'terreo', 'CAL_TERREO_400'],
    ['T_Galpao', 'SUB_Galpao', 'subsolo', 'CAL_SUBSOLO_402'],
    ['SUB_Galpao', 'T_Galpao', 'terreo', 'CAL_TERREO_401'],
  ])('com baixa mobilidade, usa a rampa de %s para %s', (origin, destination, floor, ramp) => {
    const result = findPath(origin, destination, true);
    expect(result?.floorChanges).toEqual([{ floor, nodeId: ramp, type: 'rampa' }]);
    expect(result?.path.some((node) => node.type === 'escada')).toBe(false);
    expect(ROOM_OPTIONS.some((option) => option.id === ramp)).toBe(false);
  });

  test('Navegação entre extremidades do Campus', () => {
    const result = findPath('T_G02', 'SUB_D15', false);

    expect(result).not.toBeNull();
    if (result) {
      expect(result.path[0].id).toBe('T_G02');
      expect(result.path[result.path.length - 1].id).toBe('SUB_D15');
      expect(result.totalDistance).toBeGreaterThan(0);
    }
  });
});
test('a malha incorporada ao grafo substitui atalhos cobertos e preserva a rampa entre pisos', () => {
  const ground: NavNode = { id: 'a', x: 10, y: 10, floor: 'terreo', type: 'sala' };
  const corner: NavNode = { ...ground, id: 'CAL_TERREO_1', y: 20, type: 'corredor' };
  const ramp: NavNode = { ...ground, id: 'r', x: 20, type: 'rampa' };
  const upstairs: NavNode = { ...ramp, id: 'up', floor: 'superior' };
  const entrance: NavNode = { ...ground, id: 'entry', x: 5, type: 'entrada' };
  const straight = { from: ground.id, to: ramp.id, weight: 1 };
  const nodes = [ground, corner, ramp, upstairs, entrance];
  const edges = [straight, { from: corner.id, to: ground.id }, { from: ramp.id, to: corner.id },
    { from: ramp.id, to: upstairs.id }, { from: entrance.id, to: ground.id }];

  const graph = preferCalibratedEdges({ nodes, edges });
  expect(graph.edges).not.toContain(straight);
  expect(findPath(entrance.id, upstairs.id, true, graph)?.path.map(({ id }) => id))
    .toEqual([entrance.id, ground.id, corner.id, ramp.id, upstairs.id]);

  const restricted = preferCalibratedEdges({ nodes, edges: edges.map((edge) =>
    edge.from === corner.id ? { ...edge, accessible: false } : edge,
  ) });
  expect(restricted.edges).toContain(straight);
  expect(findPath(ground.id, ramp.id, true, restricted)?.path.map(({ id }) => id))
    .toEqual([ground.id, ramp.id]);
});

test('a calibração permanente conecta a faixa do Subsolo ao corredor e ao restante do campus', () => {
  const island = 'CAL_SUBSOLO_612';
  expect(NODE_MAP.get(island)).toMatchObject({ x: 56.93, y: 63.66, floor: 'subsolo' });
  expect(buildAdjacency(false).get(island)).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'SUB_CORRIDOR' }),
    expect.objectContaining({ id: 'CAL_SUBSOLO_593' }),
  ]));
  expect(findPath('T_ENTRY', island)?.path.at(-1)?.id).toBe(island);
  expect(findPath(island, 'SUB_D14')?.path.at(-1)?.id).toBe('SUB_D14');
});

test('a rota MOREA → Oficina compara a escada F/D com a rampa conforme o filtro', () => {
  const stairs = findPath('T_F05', 'SUB_F15', false);
  const ramp = findPath('T_F05', 'SUB_F15', true);
  expect(stairs?.floorChanges).toEqual([{ floor: 'subsolo', nodeId: 'SUB_F_Escada', type: 'escada' }]);
  expect(stairs?.path.slice(-7).map(({ id }) => id)).toEqual([
    'CAL_TERREO_309', 'T_F_Escada_SUB', 'SUB_F_Escada', 'CAL_SUBSOLO_571',
    'CAL_SUBSOLO_570', 'CAL_SUBSOLO_569', 'SUB_F15',
  ]);
  expect(ramp?.floorChanges).toEqual([{ floor: 'subsolo', nodeId: 'CAL_SUBSOLO_402', type: 'rampa' }]);
  expect(stairs!.totalDistance).toBeLessThan(ramp!.totalDistance);
  expect(buildAdjacency(false).get('T_F_Escada_SUB')).toContainEqual({ id: 'SUB_F_Escada', weight: 2, accessible: false });
  expect(buildAdjacency(true).has('T_F_Escada_SUB')).toBe(false);
  expect(buildAdjacency(false).get('CAL_SUBSOLO_570')).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'CAL_SUBSOLO_571' }), expect.objectContaining({ id: 'SUB_JUNCTION_F' }),
  ]));
});
