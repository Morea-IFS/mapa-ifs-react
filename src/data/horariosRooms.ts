import { blocos } from './blocos';
import { NODE_MAP, type FloorLevel } from './navigationGraph';
import { normalizeSearchText } from '@/lib/roomSearch';

/**
 * Liga as salas do PDF de horários (nomes da API) aos lugares do MERO.
 *
 * Como foi feito: o PDF indica o bloco no nome (BL02 = Bloco B, BL03 = C, BL04 = D, COINF = F) e o andar
 * (S = superior, I = inferior). O cadastro usa a localização do mapa quando diverge do nome da grade.
 *
 * Confira os marcados com "?" — são os casos menos óbvios.
 */
type Entry = { blocoId: string; nodeId: string };

const RAW: Record<string, Entry> = {
  // Bloco A
  'Biblioteca': { blocoId: 'A', nodeId: 'T_A05' },
  // Bloco B (BL02)
  'SALA 01-BL02-S': { blocoId: 'B', nodeId: 'S_B07' },
  'SALA 02-BL02-S': { blocoId: 'B', nodeId: 'S_B08' },
  'SALA 03-BL02-S': { blocoId: 'B', nodeId: 'S_B09' },
  'SALA 04-BL02-S': { blocoId: 'B', nodeId: 'S_B10' },
  'SALA 05-BL02-S': { blocoId: 'B', nodeId: 'S_B11' },
  'SALA 06-BL02-S': { blocoId: 'B', nodeId: 'S_B12' },
  'SALA 07-BL02-S': { blocoId: 'B', nodeId: 'S_B13' },
  'LAB. DESENHO TÉCNICO NA PLATAFORMA CAD BL02-S': { blocoId: 'B', nodeId: 'S_B14' },
  'LAB. FÍSICA BÁSICA': { blocoId: 'B', nodeId: 'T_B02' },
  'SALA DE DESENHOS E PROJETOS 01-BL02-I': { blocoId: 'B', nodeId: 'T_B06' },
  'SALA DE DESENHOS E PROJETOS 02-BL02-I': { blocoId: 'B', nodeId: 'T_B05' },
  'SALA DE DESENHOS E PROJETOS 03-BL02-I (ELETROMECÂNICA)': { blocoId: 'B', nodeId: 'T_B04' },
  'LAB. BIOLOGIA-BL02-I': { blocoId: 'B', nodeId: 'T_B03' },
  'LAB. QUÍMICA-BL02-I': { blocoId: 'B', nodeId: 'T_B01' },
  // Bloco C (BL03)
  'SALA 08-BL03-S': { blocoId: 'C', nodeId: 'S_C16' },
  'SALA 09-BL03-S': { blocoId: 'C', nodeId: 'S_C15' },
  'SALA 10-BL03-S': { blocoId: 'C', nodeId: 'S_C14' },
  'SALA DA EAD': { blocoId: 'C', nodeId: 'S_C12' },
  'LAB. INFORMÁTICA EMEC-BL03-I': { blocoId: 'C', nodeId: 'T_C01' }, // ? único lab de informática do térreo do Bloco C
  'LAB. REFRIGERAÇÃO-BL03-I': { blocoId: 'C', nodeId: 'T_C02' },
  'LAB. MÁQUINAS E ACIONAMENTOS ELÉTRICOS-BL03-I': { blocoId: 'C', nodeId: 'T_C03' },
  'LABIC': { blocoId: 'C', nodeId: 'T_C04' },
  'LAB. ENSAIOS MECÂNICOS-BL03-I': { blocoId: 'C', nodeId: 'T_C05' },
  'LAB. DE ELETRICIDADE-BL03-I': { blocoId: 'C', nodeId: 'T_C07' },
  'LAB. TOPOGRAFIA-BL03-I': { blocoId: 'C', nodeId: 'T_C08' },
  'LAB. FÍSICA MODERNA-BL03-S': { blocoId: 'C', nodeId: 'S_C11' },
  'LAB. TEORIA DE CONTROLE E SIMULAÇÃO-BL03-S': { blocoId: 'C', nodeId: 'S_C17' },
  // Bloco D (BL04)
  'LAB. DE INSTALAÇÕES ELÉTRICAS PREDIAIS-BL04-I': { blocoId: 'D', nodeId: 'T_D02' },
  'LAB. INSTALAÇÕES HIDRÁULICAS E SANITÁRIAS-BL04-I': { blocoId: 'D', nodeId: 'T_D03' },
  'LAB. MECÂNICA DOS SOLOS-BL04-I': { blocoId: 'D', nodeId: 'T_D04' },
  'LAB. MATERIAIS DE CONSTRUÇÃO-BL04-I': { blocoId: 'D', nodeId: 'T_D06' },
  'LAB. PNEUMÁTICA-BL04-S': { blocoId: 'D', nodeId: 'S_D09' },
  // As duas denominações da grade apontam para o mesmo destino no mapa.
  'LAB. AUTOMAÇÃO': { blocoId: 'D', nodeId: 'S_D10' },
  'LAB. INSTRUMENTAÇÃO': { blocoId: 'D', nodeId: 'S_D10' },
  'IF MAKER': { blocoId: 'D', nodeId: 'S_D08' },
  'LAB. ELETRÔNICA DE POTÊNCIA-BL04-S': { blocoId: 'D', nodeId: 'S_D11' },
  'LAB. METROLOGIA-BL04-S': { blocoId: 'D', nodeId: 'S_D13' },
  // Bloco E (ordem e numeração dos ateliês e laboratórios CAD/Revit no PGR, seções 14.92 a 14.97)
  'Ateliê de desenho 01': { blocoId: 'E', nodeId: 'SUB_E08' },
  'Ateliê de desenho 02': { blocoId: 'E', nodeId: 'T_E02' },
  'Ateliê de desenho 03': { blocoId: 'E', nodeId: 'T_E04' },
  'LAB INFORMÁTICA COAU 01': { blocoId: 'E', nodeId: 'SUB_E07' },
  'LAB INFORMÁTICA COAU 2': { blocoId: 'E', nodeId: 'T_E03' },
  'Sala de plástica': { blocoId: 'E', nodeId: 'SUB_E06' },
  // Bloco F (COINF)
  'SALA 11-COINF-I': { blocoId: 'F', nodeId: 'T_F03' },
  'LAB. ROBÓTICA COINF': { blocoId: 'F', nodeId: 'T_F04' },
  'LAB. ELETRÔNICA DIGITAL-COINF': { blocoId: 'F', nodeId: 'T_F06' }, // ? "Laboratório de Eletrônica"
  'LAB. INFORMÁTICA 03-COINF-S': { blocoId: 'F', nodeId: 'S_F08' },
  'LAB. INFORMÁTICA 04-COINF-S': { blocoId: 'F', nodeId: 'S_F09' },
  'LAB. INFORMÁTICA 06-COINF-S': { blocoId: 'F', nodeId: 'S_F10' },
  'LAB. INFORMÁTICA 05-COINF-S': { blocoId: 'F', nodeId: 'S_F11' },
  'LAB. REDES DE COMPUTADORES-COINF-S': { blocoId: 'F', nodeId: 'S_F12' },
  'LAB. INFORMÁTICA 02-COINF-S': { blocoId: 'F', nodeId: 'S_F13' },
  'LAB. INFORMÁTICA 01-COINF-I': { blocoId: 'F', nodeId: 'S_F14' }, // ? PDF diz "I" (inferior); o MERO coloca o Laboratório 01 no andar superior
  'LAB. PESQUISA-COINF-S': { blocoId: 'F', nodeId: 'T_F05' }, // MOREA, no térreo
  'OFICINA SL-01': { blocoId: 'F', nodeId: 'SUB_F17' }, // Sala de Máquinas 01
  'OFICINA- SL 02': { blocoId: 'F', nodeId: 'SUB_F16' }, // Sala de Máquinas 02
  'OFICINA': { blocoId: 'F', nodeId: 'SUB_F15' },
  // Bloco G
  'COORDENAÇÃO CLF': { blocoId: 'G', nodeId: 'T_G01' },
  'LAB. ENSINO DE FÍSICA': { blocoId: 'G', nodeId: 'T_G04' },
  // Ginásio
  'GINÁSIO': { blocoId: 'G', nodeId: 'T_Ginasio' },
  // Bloco H
  'LAB PESQUISA-LABIC': { blocoId: 'H', nodeId: 'T_H04' }, // Container Labic
};

const FLOOR_LABEL: Record<FloorLevel, string> = { terreo: 'Térreo', superior: 'Andar superior', subsolo: 'Subsolo' };

const BY_KEY = new Map(Object.entries(RAW).map(([name, entry]) => [normalizeSearchText(name), { name, entry }]));

export interface RoomPlace {
  blocoId: string;
  blocoName: string;
  blocoColor?: string;
  /** Ponto do grafo de navegação (permite traçar rota). */
  nodeId?: string;
  /** Nome da sala no MERO ("Sala de Aula 1"). */
  label?: string;
  floorLabel?: string;
}

export function getRoomPlace(apiRoomName: string): RoomPlace | null {
  const room = BY_KEY.get(normalizeSearchText(apiRoomName));
  if (!room) return null;
  const { entry } = room;
  const bloco = blocos.find((b) => b.id === entry.blocoId);
  const node = NODE_MAP.get(entry.nodeId);
  const floor = node?.floor;
  return {
    blocoId: entry.blocoId,
    blocoName: bloco?.name ?? `Bloco ${entry.blocoId}`,
    blocoColor: bloco?.color,
    nodeId: node?.id,
    label: node?.label,
    floorLabel: entry.blocoId === 'E' && floor === 'terreo' ? FLOOR_LABEL.superior : floor && FLOOR_LABEL[floor],
  };
}

/** Link para o mapa já com o destino escolhido (a tela inicial traça a rota a partir da Entrada). */
export const routeHref = (nodeId: string): string => `/?destino=${encodeURIComponent(nodeId)}`;

/**
 * Nomes (na API de horários) da sala do MERO `code` ("B07") no andar `floorName` ("Andar Superior") do bloco.
 * O andar é necessário porque o mesmo código pode existir em dois andares (ex.: C11 no térreo e no superior).
 */
export function scheduleNamesForRoom(blocoId: string, floorName: string, code: string): string[] {
  // No Bloco E o "Andar Superior" do MERO é o térreo do grafo de navegação.
  const prefix = /subsolo/i.test(floorName) ? 'SUB_' : /superior/i.test(floorName) ? (blocoId === 'E' ? 'T_' : 'S_') : 'T_';
  const id = `${prefix}${code}`;
  return [...BY_KEY.values()]
    .filter(({ entry }) => entry.blocoId === blocoId && entry.nodeId === id)
    .map(({ name }) => name);
}

/** Usado nos testes. */
export const MAPPED_ROOM_NAMES = Object.keys(RAW);
export const MAPPED_NODE_IDS = Object.values(RAW).map((e) => e.nodeId);
