import mapaTerreo from '@/assets/mapa_geral.png';
import mapaSuperior from '@/assets/mapa_geral_superior.png';
import mapaSubsolo from '@/assets/mapa_geral_subsolo.png';
import type { FloorLevel } from './navigationGraph';

export const FLOOR_PLANS: Record<FloorLevel, typeof mapaTerreo> = {
  terreo: mapaTerreo,
  superior: mapaSuperior,
  subsolo: mapaSubsolo,
};
