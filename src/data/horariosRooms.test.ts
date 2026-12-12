import { findPath, NODE_MAP } from './navigationGraph';
import { blocos } from './blocos';
import { MAPPED_NODE_IDS, MAPPED_ROOM_NAMES, getRoomPlace, routeHref, scheduleNamesForRoom } from './horariosRooms';
import { scoreRoomMatch } from '@/lib/roomSearch';

// As 63 salas do PDF 2026.2 (saída de `npm run inspect` da API).
const PDF_ROOMS = [
  'Ateliê de desenho 01', 'Ateliê de desenho 02', 'Ateliê de desenho 03', 'SALA 01-BL02-S', 'SALA 02-BL02-S', 'SALA 03-BL02-S',
  'SALA 04-BL02-S', 'SALA 05-BL02-S', 'SALA 06-BL02-S', 'SALA 07-BL02-S', 'SALA 08-BL03-S', 'SALA 09-BL03-S', 'SALA 10-BL03-S',
  'SALA 11-COINF-I', 'SALA DA EAD', 'LAB INFORMÁTICA COAU 01', 'LAB INFORMÁTICA COAU 2', 'LAB. DESENHO TÉCNICO NA PLATAFORMA CAD BL02-S',
  'SALA DE DESENHOS E PROJETOS 01-BL02-I', 'SALA DE DESENHOS E PROJETOS 02-BL02-I', 'SALA DE DESENHOS E PROJETOS 03-BL02-I (ELETROMECÂNICA)',
  'LAB. INFORMÁTICA EMEC-BL03-I', 'LAB. REDES DE COMPUTADORES-COINF-S', 'LAB. ROBÓTICA COINF', 'LAB. PESQUISA-COINF-S',
  'LAB. INFORMÁTICA 02-COINF-S', 'LAB. INFORMÁTICA 03-COINF-S', 'LAB. INFORMÁTICA 04-COINF-S', 'LAB. INFORMÁTICA 05-COINF-S',
  'LAB. INFORMÁTICA 06-COINF-S', 'LAB. INFORMÁTICA 01-COINF-I', 'OFICINA SL-01', 'OFICINA- SL 02', 'Sala de plástica',
  'LAB. ELETRÔNICA DIGITAL-COINF', 'LAB. DE ELETRICIDADE-BL03-I', 'LAB. ENSAIOS MECÂNICOS-BL03-I', 'LAB. REFRIGERAÇÃO-BL03-I',
  'LAB. MÁQUINAS E ACIONAMENTOS ELÉTRICOS-BL03-I', 'LAB. TOPOGRAFIA-BL03-I', 'LAB. TEORIA DE CONTROLE E SIMULAÇÃO-BL03-S',
  'LAB. FÍSICA MODERNA-BL03-S', 'LAB. DE INSTALAÇÕES ELÉTRICAS PREDIAIS-BL04-I', 'LAB. INSTALAÇÕES HIDRÁULICAS E SANITÁRIAS-BL04-I',
  'LAB. MATERIAIS DE CONSTRUÇÃO-BL04-I', 'LAB. AUTOMAÇÃO', 'LAB. INSTRUMENTAÇÃO', 'LAB. METROLOGIA-BL04-S', 'LAB. PNEUMÁTICA-BL04-S',
  'LAB. ELETRÔNICA DE POTÊNCIA-BL04-S', 'LAB. MECÂNICA DOS SOLOS-BL04-I', 'COORDENAÇÃO CLF', 'LAB. FÍSICA BÁSICA', 'LAB. BIOLOGIA-BL02-I',
  'LAB. QUÍMICA-BL02-I', 'LAB. ENSINO DE FÍSICA', 'LAB. ESTUDOS APLICADOS EM ENGENHARIA ELÉTRICA', 'GINÁSIO', 'LABIC', 'LAB PESQUISA-LABIC',
  'IF MAKER', 'Biblioteca', 'OFICINA',
];

describe('mapeamento sala da grade -> mapa', () => {
  it('todo nome mapeado existe no PDF (sem erro de digitação)', () => {
    expect(PDF_ROOMS).toHaveLength(63);
    expect(MAPPED_ROOM_NAMES.filter((n) => !PDF_ROOMS.includes(n))).toEqual([]);
  });

  it('todo ponto de navegação mapeado existe no grafo', () => {
    expect(MAPPED_NODE_IDS.filter((id) => !NODE_MAP.has(id))).toEqual([]);
  });

  it('todo destino mapeado tem rota a partir da entrada', () => {
    expect(MAPPED_NODE_IDS.filter((id) => !findPath('T_ENTRY', id, false))).toEqual([]);
  });

  it('todo bloco mapeado existe em blocos.ts', () => {
    for (const n of MAPPED_ROOM_NAMES) expect(blocos.some((b) => b.id === getRoomPlace(n)!.blocoId)).toBe(true);
  });

  it('somente Automação e Instrumentação compartilham um ponto de navegação', () => {
    expect(MAPPED_NODE_IDS.filter((id, i) => MAPPED_NODE_IDS.indexOf(id) !== i)).toEqual(['S_D10']);
  });

  it('descreve a sala com bloco, nome no MERO e andar', () => {
    expect(getRoomPlace('SALA 01-BL02-S')).toMatchObject({ blocoId: 'B', blocoName: 'Bloco B', nodeId: 'S_B07', label: 'Sala de Aula 1', floorLabel: 'Andar superior' });
    expect(getRoomPlace('sala 01 bl02 s')?.nodeId).toBe('S_B07'); // ignora caixa e pontuação
    expect(getRoomPlace('Ateliê de desenho 02')).toMatchObject({ blocoId: 'E', nodeId: 'T_E02', floorLabel: 'Andar superior' });
  });

  it.each([
    ['Ateliê de desenho 01', 'SUB_E08'],
    ['Ateliê de desenho 02', 'T_E02'],
    ['Ateliê de desenho 03', 'T_E04'],
    ['LAB INFORMÁTICA COAU 01', 'SUB_E07'],
    ['LAB INFORMÁTICA COAU 2', 'T_E03'],
    ['OFICINA SL-01', 'SUB_F17'],
    ['OFICINA- SL 02', 'SUB_F16'],
    ['OFICINA', 'SUB_F15'],
    ['LAB. FÍSICA BÁSICA', 'T_B02'],
    ['LAB. ENSINO DE FÍSICA', 'T_G04'],
    ['LAB PESQUISA-LABIC', 'T_H04'],
    ['IF MAKER', 'S_D08'],
  ])('vincula %s ao destino %s', (room, nodeId) => {
    expect(getRoomPlace(room)?.nodeId).toBe(nodeId);
  });

  it('direciona Pesquisa COINF ao MOREA e Instrumentação ao laboratório do bloco D', () => {
    expect(getRoomPlace('LAB. PESQUISA-COINF-S')).toMatchObject({ blocoId: 'F', nodeId: 'T_F05', label: 'MOREA', floorLabel: 'Térreo' });
    expect(getRoomPlace('LAB. INSTRUMENTAÇÃO')).toMatchObject({ blocoId: 'D', nodeId: 'S_D10', floorLabel: 'Andar superior' });
  });

  it.each(['IF Maker', 'IFMaker', 'Ensinagens'])('encontra o IFMaker pela busca por %s', (query) => {
    expect(scoreRoomMatch(query, NODE_MAP.get('S_D08')!.label!)).toBeGreaterThan(0);
  });

  it('lista as salas da grade cuja localização ainda precisa de confirmação', () => {
    expect(PDF_ROOMS.filter((n) => !getRoomPlace(n))).toEqual(['LAB. ESTUDOS APLICADOS EM ENGENHARIA ELÉTRICA']);
  });

  it('link de rota', () => {
    expect(routeHref('S_B07')).toBe('/?destino=S_B07');
  });

  it('busca reversa: sala do MERO -> sala da grade, respeitando o andar', () => {
    expect(scheduleNamesForRoom('B', 'Andar Superior', 'B07')).toEqual(['SALA 01-BL02-S']);
    expect(scheduleNamesForRoom('B', 'Andar Inferior', 'B01')).toEqual(['LAB. QUÍMICA-BL02-I']);
    // C11 existe nos dois andares: só o superior (Física Moderna) está na grade
    expect(scheduleNamesForRoom('C', 'Andar Superior', 'C11')).toEqual(['LAB. FÍSICA MODERNA-BL03-S']);
    expect(scheduleNamesForRoom('C', 'Andar Inferior', 'C11')).toEqual([]);
    expect(scheduleNamesForRoom('E', 'Andar Inferior (Subsolo)', 'E06')).toEqual(['Sala de plástica']);
    expect(scheduleNamesForRoom('E', 'Andar Superior', 'E03')).toEqual(['LAB INFORMÁTICA COAU 2']);
    expect(scheduleNamesForRoom('E', 'Andar Inferior (Subsolo)', 'E08')).toEqual(['Ateliê de desenho 01']);
    expect(scheduleNamesForRoom('D', 'Andar Superior', 'D10')).toEqual(['LAB. AUTOMAÇÃO', 'LAB. INSTRUMENTAÇÃO']);
    expect(scheduleNamesForRoom('B', 'Andar Superior', 'Z99')).toEqual([]);
  });
});
