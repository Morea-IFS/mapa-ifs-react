export interface GpsPoint { lat: number; lng: number }
export interface ImagePoint { x: number; y: number }
export type ControlPoint = GpsPoint & ImagePoint;

export type FloorId = 'terreo' | 'superior' | 'subsolo';

export const CALIBRATION_BY_FLOOR: Record<FloorId, readonly [ControlPoint, ControlPoint, ControlPoint]> = {
  terreo: [
    // Na planta do Térreo, Leste fica à esquerda e Oeste à direita.
    { lat: -10.93871378944648, lng: -37.656336911038224, x: 6.9, y: 76.78 },
    { lat: -10.939392860062714, lng: -37.657866908178335, x: 94.99, y: 59.33 },
    { lat: -10.939693854453944, lng: -37.65687501135379, x: 50.68, y: 1.52 },
  ],
  superior: [
    { lat: -10.938729347450591, lng: -37.65635932350103, x: 13.28, y: 75.72 },
    { lat: -10.939142184572399, lng: -37.65768172000575, x: 87.41, y: 80.12 },
    { lat: -10.939643565931396, lng: -37.65688347565796, x: 56.98, y: 0.46 },
  ],
  subsolo: [
    { lat: -10.939324181969036, lng: -37.65731925860255, x: 39.68, y: 56.45 },
    { lat: -10.9392240255994, lng: -37.65779430490047, x: 67.91, y: 91.81 },
    { lat: -10.939764174828255, lng: -37.65714993705922, x: 44.08, y: 0.76 },
  ],
};

export function gpsToImagePercent(lat: number, lng: number, floor: FloorId = 'terreo'): ImagePoint | null {
  const [a, b, c] = CALIBRATION_BY_FLOOR[floor] ?? CALIBRATION_BY_FLOOR.terreo;
  const bx = b.lng - a.lng;
  const by = b.lat - a.lat;
  const cx = c.lng - a.lng;
  const cy = c.lat - a.lat;
  const determinant = bx * cy - by * cx;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-14) return null;

  const dx = lng - a.lng;
  const dy = lat - a.lat;
  const u = (dx * cy - dy * cx) / determinant;
  const v = (bx * dy - by * dx) / determinant;
  const rawX = a.x + u * (b.x - a.x) + v * (c.x - a.x);
  const rawY = a.y + u * (b.y - a.y) + v * (c.y - a.y);
  if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return null;
  const tolerance = 8;
  const isNearCampus = rawX >= -tolerance && rawX <= 100 + tolerance &&
    rawY >= -tolerance && rawY <= 100 + tolerance;
  const clamp = (value: number) => Math.max(0, Math.min(100, value));
  return {
    x: Number((isNearCampus ? clamp(rawX) : rawX).toFixed(2)),
    y: Number((isNearCampus ? clamp(rawY) : rawY).toFixed(2)),
  };
}
