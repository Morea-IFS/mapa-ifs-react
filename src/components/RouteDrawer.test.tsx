import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import RouteDrawer from './RouteDrawer';
import { findPath, type NavGraph, type NavNode } from '@/data/navigationGraph';
import type { WallMask } from '@/utils/wallMask';

// Mock das funções do grafo de navegação
jest.mock('@/data/navigationGraph', () => ({
  ...jest.requireActual('@/data/navigationGraph'),
  ROOM_OPTIONS: [
    { id: 'T_ENTRY', label: 'Entrada Principal', floor: 'terreo', blockId: 'A' },
    { id: 'SALA_1', label: 'Sala 01', floor: 'terreo', blockId: 'A' },
    { id: 'SALA_2', label: 'Sala 02', floor: 'superior', blockId: 'A' },
    { id: 'S_B08', label: 'Sala de Aula 2', floor: 'superior', blockId: 'B' },
  ],
  CAMPUS_GRAPH: { nodes: [{ id: 'BANHEIRO_1', label: 'Banheiro Masculino', type: 'banheiro', floor: 'terreo' }], edges: [] },
  findPath: jest.fn((fromId: string, toId: string) => {
    if ((fromId === 'SALA_1' && (toId === 'SALA_2' || toId === 'BANHEIRO_1')) || (fromId === 'T_ENTRY' && toId === 'SALA_2')) {
      return {
        path: [
          { id: 'SALA_1', label: 'Sala 01', floor: 'terreo', type: 'sala' },
          { id: 'ESCADA_1', label: 'Escada Central', floor: 'terreo', type: 'escada' },
          { id: 'SALA_2', label: 'Sala 02', floor: 'superior', type: 'sala' },
        ],
        totalDistance: 60,
        floorChanges: ['terreo -> superior'],
      };
    }
    return null;
  }),
}));

describe('RouteDrawer Component', () => {
  const mockOnClose = jest.fn();
  const mockOnRouteChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('deve renderizar o título e os campos de seleção quando aberto', () => {
    render(
      <RouteDrawer
        isOpen={true}
        onClose={mockOnClose}
        onRouteChange={mockOnRouteChange}
      />
    );

    expect(screen.getByText('Encontre um espaço')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Minha Localização' })).toBeInTheDocument();
    expect(screen.getByText('Selecione a sala de destino')).toBeInTheDocument();
  });


  it('orienta a ativar o GPS ao calcular com a origem padrão sem posição', () => {
    render(<RouteDrawer isOpen onClose={mockOnClose} onRouteChange={mockOnRouteChange} />);
    fireEvent.click(screen.getByText('Selecione a sala de destino'));
    fireEvent.click(screen.getByText('Sala 02'));
    fireEvent.click(screen.getByRole('button', { name: 'Traçar Rota' }));
    act(() => { jest.runAllTimers(); });
    expect(screen.getByRole('alert')).toHaveTextContent('Toque em Minha Localização no mapa');
    expect(mockOnRouteChange).toHaveBeenLastCalledWith(null);
  });

  it('refaz a rota do GPS quando a planta do novo piso fica pronta', () => {
    const start: NavNode = { id: 't1', x: 10, y: 20, floor: 'terreo', type: 'corredor' };
    const end: NavNode = { ...start, id: 't2', x: 30 };
    const upstairs: NavNode = { ...start, id: 's1', y: 24, floor: 'superior' };
    const destination: NavNode = { ...upstairs, id: 'SALA_2', type: 'sala', label: 'Sala de teste', x: 30 };
    const graph: NavGraph = {
      nodes: [start, end, upstairs, destination],
      edges: [{ from: 't1', to: 't2' }, { from: 's1', to: 'SALA_2' }, { from: 't2', to: 'SALA_2' }],
    };
    const mask: WallMask = { width: 100, height: 100, dark: new Uint8Array(10000) };
    const props = {
      isOpen: true, onClose: mockOnClose, onRouteChange: mockOnRouteChange, graph,
      gpsPosition: { x: 15, y: 21 }, wallMasks: { terreo: mask },
    };
    const real = jest.requireActual<typeof import('@/data/navigationGraph')>('@/data/navigationGraph');
    jest.mocked(findPath).mockImplementationOnce(real.findPath).mockImplementationOnce(real.findPath);

    const { rerender } = render(<RouteDrawer {...props} />);
    fireEvent.click(screen.getByText('Selecione a sala de destino'));
    fireEvent.change(screen.getByLabelText('Buscar sala'), { target: { value: 'Sala de teste' } });
    fireEvent.click(screen.getByText('Sala de teste', { exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Traçar Rota' }));
    act(() => { jest.runAllTimers(); });
    expect(mockOnRouteChange.mock.lastCall?.[0].pathResult.path[0]).toMatchObject({ floor: 'terreo', y: 20 });

    rerender(<RouteDrawer {...props} currentFloor="superior" />);
    act(() => { jest.runAllTimers(); });
    expect(screen.queryByText('Rota encontrada')).not.toBeInTheDocument();
    expect(mockOnRouteChange).toHaveBeenCalledTimes(1);

    rerender(<RouteDrawer {...props} currentFloor="superior" wallMasks={{ terreo: mask, superior: mask }} />);
    act(() => { jest.runAllTimers(); });
    expect(mockOnRouteChange.mock.lastCall?.[0].pathResult.path[0]).toMatchObject({ floor: 'superior', y: 24 });
  });

  it('oculta pontos de passagem e IDs CAL dos dois seletores do grafo ativo', () => {
    const place = { floor: 'terreo', x: 10, y: 10 } as const;
    const nodes: NavNode[] = [
      { ...place, id: 'sala', type: 'sala', label: 'Auditório' },
      { ...place, id: 'entrada', type: 'entrada', label: 'Entrada Oeste' },
      { ...place, id: 'T_Banheiro_1', type: 'banheiro' },
      { ...place, id: 'rampa', type: 'rampa' },
      { ...place, id: 'corredor', type: 'corredor', label: 'Passagem interna' },
      { ...place, id: 'juncao', type: 'juncao', label: 'Junção interna' },
      { ...place, id: 'CAL_TERREO_1', type: 'sala', label: 'Sala de calibração' },
    ];
    const graph: NavGraph = { nodes, edges: [] };
    render(<RouteDrawer isOpen onClose={mockOnClose} onRouteChange={mockOnRouteChange} graph={graph} />);

    for (const selector of ['Minha Localização', 'Selecione a sala de destino']) {
      const button = screen.getByText(selector);
      fireEvent.click(button);
      expect(screen.getByRole('option', { name: /Auditório/ })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /Entrada Oeste/ })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /Banheiro 1/ })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /Rampa/ })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /Passagem interna|Junção interna|Sala de calibração/ })).not.toBeInTheDocument();
      fireEvent.click(button);
    }
  });

  it('deve encontrar Sala de Aula 2 ao pesquisar apenas Sala 2', () => {
    render(
      <RouteDrawer
        isOpen={true}
        onClose={mockOnClose}
        onRouteChange={mockOnRouteChange}
      />
    );

    fireEvent.click(screen.getByText('Selecione a sala de destino'));
    fireEvent.change(screen.getAllByLabelText('Buscar sala')[0], {
      target: { value: 'Sala 2' },
    });

    expect(screen.getByRole('button', { name: /Sala de Aula 2/i })).toBeInTheDocument();
  });

  it('traça a rota da aula quando a sugestão chega após a montagem', () => {
    const props = { isOpen: true, onClose: mockOnClose, onRouteChange: mockOnRouteChange };
    const { rerender } = render(<RouteDrawer {...props} />);
    rerender(<RouteDrawer {...props} suggestedToId="SALA_2" />);
    act(() => { jest.runAllTimers(); });
    expect(mockOnRouteChange).toHaveBeenCalledWith(expect.objectContaining({ fromId: 'T_ENTRY', toId: 'SALA_2' }));
  });

  it('preserva a origem escolhida manualmente se a sugestão chega depois', () => {
    const props = { isOpen: true, onClose: mockOnClose, onRouteChange: mockOnRouteChange };
    const { rerender } = render(<RouteDrawer {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Minha Localização' }));
    fireEvent.click(screen.getByText('Sala 01'));
    rerender(<RouteDrawer {...props} suggestedToId="SALA_2" />);
    act(() => { jest.runAllTimers(); });
    expect(screen.getByText('Sala 01')).toBeInTheDocument();
    expect(mockOnRouteChange).not.toHaveBeenCalled();
  });

  it('deve fechar o drawer ao clicar no botão fechar', () => {
    render(
      <RouteDrawer
        isOpen={true}
        onClose={mockOnClose}
        onRouteChange={mockOnRouteChange}
      />
    );

    const closeBtn = screen.getByLabelText('Fechar painel de busca de rota');
    fireEvent.click(closeBtn);

    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('deve selecionar origem e destino e calcular a rota com sucesso', () => {
    render(
      <RouteDrawer
        isOpen={true}
        onClose={mockOnClose}
        onRouteChange={mockOnRouteChange}
      />
    );

    // 1. Abre Combobox de Origem e Seleciona Sala 01
    fireEvent.click(screen.getByRole('button', { name: 'Minha Localização' }));
    fireEvent.click(screen.getByText('Sala 01'));

    // 2. Abre Combobox de Destino e Seleciona Sala 02
    fireEvent.click(screen.getByText('Selecione a sala de destino'));
    fireEvent.click(screen.getByText('Sala 02'));

    // 3. Clica para Traçar Rota
    const submitBtn = screen.getByRole('button', { name: /traçar rota/i });
    fireEvent.click(submitBtn);

    // 4. Avança o timer do setTimeout de cálculo da rota dentro do act()
    act(() => {
      jest.advanceTimersByTime(100);
    });

    expect(screen.getByText('Rota encontrada')).toBeInTheDocument();
    expect(mockOnRouteChange).toHaveBeenCalledWith(
      expect.objectContaining({
        fromId: 'SALA_1',
        toId: 'SALA_2',
      })
    );
  });

  it('deve resolver dinamicamente para o banheiro mais próximo ao selecionar "Banheiro (Mais Próximo)"', () => {
    render(
      <RouteDrawer
        isOpen={true}
        onClose={mockOnClose}
        onRouteChange={mockOnRouteChange}
      />
    );

    // Origem: Sala 01
    fireEvent.click(screen.getByRole('button', { name: 'Minha Localização' }));
    fireEvent.click(screen.getByText('Sala 01'));

    // Destino: Banheiro (Mais Próximo)
    fireEvent.click(screen.getByText('Selecione a sala de destino'));
    fireEvent.click(screen.getByText('Banheiro (Mais Próximo)'));

    // Traçar Rota
    fireEvent.click(screen.getByRole('button', { name: /traçar rota/i }));

    act(() => {
      jest.advanceTimersByTime(100);
    });

    expect(screen.getByText('Rota encontrada')).toBeInTheDocument();
    expect(mockOnRouteChange).toHaveBeenCalledWith(
      expect.objectContaining({
        fromId: 'SALA_1',
        toId: 'BANHEIRO_1',
      })
    );
  });

  it('deve permitir limpar a rota após o cálculo', () => {
    render(
      <RouteDrawer
        isOpen={true}
        onClose={mockOnClose}
        onRouteChange={mockOnRouteChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Minha Localização' }));
    fireEvent.click(screen.getByText('Sala 01'));

    fireEvent.click(screen.getByText('Selecione a sala de destino'));
    fireEvent.click(screen.getByText('Sala 02'));

    fireEvent.click(screen.getByRole('button', { name: /traçar rota/i }));

    act(() => {
      jest.advanceTimersByTime(100);
    });

    // Clica em Limpar rota
    const clearBtn = screen.getByRole('button', { name: /limpar rota/i });
    fireEvent.click(clearBtn);

    expect(screen.queryByText('Rota encontrada')).not.toBeInTheDocument();
    expect(mockOnRouteChange).toHaveBeenLastCalledWith(null);
  });
});