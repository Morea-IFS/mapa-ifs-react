'use client';

import { useEffect, useMemo } from 'react';
import { MapContainer, ImageOverlay, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import Link from 'next/link';
import { blocos } from '@/data/blocos';
import RouteOverlay from '@/components/RouteOverlay';
import { FLOOR_PLANS } from '@/data/floorPlans';
import 'leaflet/dist/leaflet.css';
import type { FloorLevel } from './FloorSwitcher';
import type { ImagePoint } from '@/utils/gpsToImagePercent';
import type { RouteResult } from './RouteDrawer';

// Define as dimensões do mapa e os limites para o Leaflet
const MAP_WIDTH = 1000;
const MAP_HEIGHT = 600;
const bounds: L.LatLngBoundsExpression = [[0, 0], [MAP_HEIGHT, MAP_WIDTH]];

// Define quais blocos aparecem em cada andar para otimizar a renderização
const FLOOR_BLOCKS: Record<FloorLevel, Set<string>> = {
  terreo: new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']),
  superior: new Set(['A', 'B', 'C', 'D', 'F', 'G', 'H']),
  subsolo: new Set(['D', 'E', 'F']),
};

function FitBounds() {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds);
  }, [map]);
  return null;
}

function createMarkerIcon(color: string, label: string): L.DivIcon {
  return new L.DivIcon({
    className: 'campus-marker-wrapper',
    html: `
      <div class="campus-marker mero-marker-content" style="--marker-color: ${color}">
        <div class="campus-marker-dot"></div>
        <div class="campus-marker-label">${label}</div>
      </div>
    `,
    iconSize: [120, 50],
    iconAnchor: [60, 25],
  });
}

interface CampusMapProps {
  floor?: FloorLevel;
  routeResult?: RouteResult | null;
  gpsPosition?: ImagePoint | null;
}

export default function CampusMap({ floor = 'terreo', routeResult, gpsPosition }: CampusMapProps) {
  const visibleBlocos = useMemo(
    () => blocos.filter((b) => FLOOR_BLOCKS[floor].has(b.id)),
    [floor]
  );

  const mapImage = FLOOR_PLANS[floor];

  // Diminuir a opacidade dos marcadores quando uma rota estiver ativa para destacar o caminho
  const markerOpacity = routeResult ? 0.45 : 1;

  return (
    <div
      className="campus-map-wrapper"
      role="application"
      aria-label={`Mapa interativo do campus — ${floor === 'terreo' ? 'Térreo' : floor === 'superior' ? 'Andar Superior' : 'Subsolo'}`}
    >
      {/* Bloco Invisível para Leitores de Tela */}
      <div className="sr-only" aria-live="polite">
        <h2>Lista de Blocos e Navegação Alternativa</h2>
        <ul role="list">
          {visibleBlocos.map((bloco) => (
            <li key={`sr-${bloco.id}`} role="listitem">
              <Link href={`/bloco/${bloco.id}`} aria-label={`Navegar para os detalhes do ${bloco.name}`}>
                O {bloco.name} contém {bloco.description} Selecione para acessar as plantas e visualizar os laboratórios disponíveis.
              </Link>
            </li>
          ))}
        </ul>
        {routeResult && (
          <div aria-live="assertive">
            Rota traçada com {routeResult.pathResult.path.length} pontos.{' '}
            {routeResult.pathResult.floorChanges.length > 0
              ? `Inclui ${routeResult.pathResult.floorChanges.length} troca(s) de andar.`
              : 'Rota no mesmo andar.'}
          </div>
        )}
      </div>

      <MapContainer
        crs={L.CRS.Simple}
        bounds={bounds}
        maxBounds={bounds}
        maxBoundsViscosity={1.0}
        zoom={0}
        minZoom={-2.25}
        maxZoom={3}
        zoomSnap={0.25}
        zoomDelta={0.5}
        scrollWheelZoom={true}
        dragging={true}
        className="w-full h-full campus-map-container"
        attributionControl={false}
      >
        <FitBounds />
        <ImageOverlay key={floor} url={mapImage.src} bounds={bounds} className="mero-map-image" />

        {gpsPosition && (
          <Marker
            position={[MAP_HEIGHT * (1 - gpsPosition.y / 100), MAP_WIDTH * gpsPosition.x / 100]}
            icon={L.divIcon({
              className: 'mero-gps-marker',
              html: '<span class="mero-gps-dot"></span>',
              iconSize: [18, 18], iconAnchor: [9, 9],
            })}
            alt="Minha Localização"
            zIndexOffset={1000}
          />
        )}

        {/* Marcadores de bloco — escurecidos quando uma rota estiver ativa */}
        {visibleBlocos.map((bloco) => {
          const pos = bloco.mapPosition[floor];
          if (!pos) return null;

          const lat = MAP_HEIGHT * (1 - pos.y / 100);
          const lng = MAP_WIDTH * (pos.x / 100);
          const color = bloco.color || 'var(--color-destaque)';

          return (
            <Marker
              key={`${bloco.id}-${floor}`}
              position={[lat, lng]}
              icon={createMarkerIcon(color, bloco.name)}
              opacity={markerOpacity}
            >
              <Popup className="campus-popup">
                <div className="p-4">
                  <h3 className="text-base font-bold mb-1.5 tracking-tight" style={{ color }}>
                    {bloco.name}
                  </h3>
                  <p className="text-xs text-texto-secundario leading-relaxed mb-3">
                    {bloco.description}
                  </p>
                  <div className="flex gap-4 mb-3.5">
                    <span className="flex flex-col items-center">
                      <span className="text-xl font-bold text-texto-principal">{bloco.floors.length}</span>
                      <span className="text-[10px] text-texto-auxiliar uppercase tracking-wider">
                        {bloco.floors.length === 1 ? 'Andar' : 'Andares'}
                      </span>
                    </span>
                    <span className="flex flex-col items-center">
                      <span className="text-xl font-bold text-texto-principal">
                        {bloco.floors.reduce((acc, f) => acc + f.rooms.length, 0)}
                      </span>
                      <span className="text-[10px] text-texto-auxiliar uppercase tracking-wider">Salas</span>
                    </span>
                  </div>
                  <Link
                    href={`/bloco/${bloco.id}`}
                    className="block rounded-md px-4 py-2 text-center text-[13px] font-semibold text-slate-950 transition-opacity hover:opacity-85"
                    style={{ backgroundColor: color }}
                  >
                    Ver Detalhes →
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* Overlay de rota — renderizado por cima de tudo */}
        {routeResult && (
          <RouteOverlay
            pathResult={routeResult.pathResult}
            fromId={routeResult.fromId}
            toId={routeResult.toId}
            currentFloor={floor}
          />
        )}
      </MapContainer>
    </div>
  );
}
