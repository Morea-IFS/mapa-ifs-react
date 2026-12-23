import { act, render, screen, fireEvent, within } from '@testing-library/react';
import MapaGeralPage from './page';
import { gpsToImagePercent, type ImagePoint } from '@/utils/gpsToImagePercent';

jest.mock('@/utils/useWallMasks', () => ({ useWallMasks: () => ({}) }));

// Mock do `next/dynamic` para resolver o aviso de act() do LoadableComponent
jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (componentLoader: () => Promise<any>) => {
    // Carrega o componente imediatamente/sincronamente no ambiente de teste
    const React = require('react');
    let Component: any = null;
    
    componentLoader().then((mod: any) => {
      Component = mod.default || mod;
    });

    return function DynamicMock(props: any) {
      if (!Component) return null;
      return <Component {...props} />;
    };
  },
}));

// 1. Mock do CampusMap para evitar problemas de SSR e dynamic import
jest.mock('@/components/CampusMap', () => ({
  __esModule: true,
  default: ({ gpsPosition }: { gpsPosition: ImagePoint | null }) =>
    <div data-testid="campus-map" data-gps-position={JSON.stringify(gpsPosition)} />,
}));

// 2. Mock dos dados para garantir estabilidade
jest.mock('@/data/blocos', () => ({
  blocos: [
    {
      id: 'bloco-a',
      name: 'Bloco A',
      description: 'Bloco A — Administração',
      floors: [{ rooms: [] }],
      color: '#000',
    },
  ],
}));

// 3. Mock do RouteDrawer para controlar a interação facilmente
jest.mock('@/components/RouteDrawer', () => ({
  __esModule: true,
  default: ({ isOpen, onRouteChange, presentation, gpsPosition, gpsFloor }: any) => {
    if (!isOpen && presentation !== 'inline') return null;
    return (
      <div data-testid="route-drawer-mock" data-gps-floor={gpsFloor} data-gps-position={JSON.stringify(gpsPosition)}>
        <button
          onClick={() =>
            onRouteChange({
              fromId: '1',
              toId: '2',
              pathResult: { path: [{ id: '1', floor: 'terreo' }], floorChanges: [] },
            })
          }
        >
          Simular Rota
        </button>
      </div>
    );
  },
}));

describe('MapaGeralPage', () => {
  test('deve renderizar o título e os blocos', () => {
    render(<MapaGeralPage />);
    
    expect(screen.getByText(/MERO/i)).toBeInTheDocument();
    expect(screen.getByText('Bloco A')).toBeInTheDocument();
  });

  test('deve exibir a busca de rota diretamente na tela principal', () => {
    render(<MapaGeralPage />);
    expect(screen.getByTestId('route-drawer-mock')).toBeInTheDocument();
  });

  test('mantém a origem do GPS ao trocar a planta e muda a origem só pelo diálogo', async () => {
    const initialGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    const coords = { latitude: -10.93932, longitude: -37.6571, accuracy: 8 };
    let report: ((position: { coords: typeof coords }) => void) | undefined;
    const watchPosition = jest.fn((success: typeof report) => { report = success; return 1; });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { watchPosition, clearWatch: jest.fn() },
    });
    const { container, unmount } = render(<MapaGeralPage />);
    const dialog = container.querySelector('dialog')!;
    dialog.showModal = () => { dialog.setAttribute('open', ''); };
    dialog.close = () => { dialog.removeAttribute('open'); };
    try {
      const map = await screen.findByTestId('campus-map');
      const routeDrawer = screen.getByTestId('route-drawer-mock');
      fireEvent.click(screen.getByRole('button', { name: 'Minha Localização' }));
      const picker = within(screen.getByRole('dialog', { name: 'Em qual andar você está agora?' }));
      expect(watchPosition).not.toHaveBeenCalled();
      fireEvent.click(picker.getByRole('button', { name: 'Superior' }));
      act(() => report?.({ coords }));
      const upstairs = JSON.stringify(gpsToImagePercent(coords.latitude, coords.longitude, 'superior'));
      expect(routeDrawer).toHaveAttribute('data-gps-floor', 'superior');
      expect(routeDrawer).toHaveAttribute('data-gps-position', upstairs);
      expect(map).toHaveAttribute('data-gps-position', upstairs);
      expect(screen.getByRole('button', { name: 'Ver mapa do Superior' })).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(screen.getByRole('button', { name: 'Ver mapa do Térreo' }));
      expect(map).toHaveAttribute('data-gps-position', 'null');
      expect(routeDrawer).toHaveAttribute('data-gps-floor', 'superior');
      expect(routeDrawer).toHaveAttribute('data-gps-position', upstairs);
      expect(screen.getByText(/Sua localização está travada/)).toHaveTextContent('Superior');

      fireEvent.click(screen.getByRole('button', { name: 'Alterar andar' }));
      fireEvent.click(picker.getByRole('button', { name: 'Subsolo' }));
      const basement = JSON.stringify(gpsToImagePercent(coords.latitude, coords.longitude, 'subsolo'));
      expect(routeDrawer).toHaveAttribute('data-gps-floor', 'subsolo');
      expect(map).toHaveAttribute('data-gps-position', basement);
      expect(screen.getByText(/Sua localização está travada/)).toHaveTextContent('Subsolo');
      expect(watchPosition).toHaveBeenCalledTimes(1);
    } finally {
      unmount();
      if (initialGeolocation) Object.defineProperty(navigator, 'geolocation', initialGeolocation);
      else Reflect.deleteProperty(navigator, 'geolocation');
    }
  });

  test('deve exibir o banner de "Rota ativa" após selecionar uma rota', () => {
    render(<MapaGeralPage />);
    
    // A busca já fica disponível na tela principal.
    // Clica no botão simulado da busca
    fireEvent.click(screen.getByText('Simular Rota'));
    
    // Verifica se o banner aparece
    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent(/rota ativa/i);
  });

  test('deve limpar a rota ao clicar no botão de limpar', () => {
    render(<MapaGeralPage />);
    
    // Ativa a rota
    fireEvent.click(screen.getByText('Simular Rota'));
    
    // Limpa
    const clearBtn = screen.getByLabelText(/limpar rota ativa/i);
    fireEvent.click(clearBtn);
    
    // Verifica se sumiu
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});