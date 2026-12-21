export interface GpsPoint { lat: number; lng: number }
export interface ImagePoint { x: number; y: number }
export type ControlPoint = GpsPoint & ImagePoint;

// Pontos de controle da planta do térreo do IFS Campus Lagarto.
export const CAMPUS_CONTROL_POINTS: readonly [ControlPoint, ControlPoint, ControlPoint] = [
  { lat: -10.939392860062714, lng: -37.657866908178335, x: 6.9, y: 76.78 }, // Bloco H
  { lat: -10.93871378944648, lng: -37.656336911038224, x: 94.99, y: 59.33 }, // Bloco E
  { lat: -10.939693854453944, lng: -37.65687501135379, x: 50.68, y: 1.52 }, // Refeitório
];

export function gpsToImagePercent(
  { lat, lng }: GpsPoint,
  [a, b, c] = CAMPUS_CONTROL_POINTS,
): ImagePoint | null {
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
  const x = a.x + u * (b.x - a.x) + v * (c.x - a.x);
  const y = a.y + u * (b.y - a.y) + v * (c.y - a.y);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}
