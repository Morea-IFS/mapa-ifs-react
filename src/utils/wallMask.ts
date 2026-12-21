import type { ImagePoint } from './gpsToImagePercent';

export interface WallMask {
  width: number;
  height: number;
  dark: Uint8Array;
}

export function buildWallMask({ width, height, data }: ImageData): WallMask {
  const dark = new Uint8Array(width * height);
  for (let pixel = 0; pixel < dark.length; pixel++) {
    const rgba = pixel * 4;
    // Calcula a cor sobre fundo branco para ignorar transparência.
    const alpha = data[rgba + 3] / 255;
    const maxChannel = Math.max(data[rgba], data[rgba + 1], data[rgba + 2]);
    dark[pixel] = Number(255 - (255 - maxChannel) * alpha < 110);
  }
  return { width, height, dark };
}

export function crossesWall({ width, height, dark }: WallMask, from: ImagePoint, to: ImagePoint): boolean {
  const coordinate = (percent: number, size: number) => Math.min(percent * size / 100, size - 1e-9);
  const startX = coordinate(from.x, width);
  const startY = coordinate(from.y, height);
  const endX = coordinate(to.x, width);
  const endY = coordinate(to.y, height);
  let x = Math.floor(startX);
  let y = Math.floor(startY);
  const targetX = Math.floor(endX);
  const targetY = Math.floor(endY);

  const dx = endX - startX;
  const dy = endY - startY;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const intervalX = 1 / Math.abs(dx);
  const intervalY = 1 / Math.abs(dy);
  let nextX = dx ? ((stepX > 0 ? x + 1 : x) - startX) / dx : Infinity;
  let nextY = dy ? ((stepY > 0 ? y + 1 : y) - startY) / dy : Infinity;
  const followsVerticalBoundary = dx === 0 && Number.isInteger(startX);
  const followsHorizontalBoundary = dy === 0 && Number.isInteger(startY);
  const isDark = (column: number, row: number) =>
    column >= 0 && column < width && row >= 0 && row < height && dark[row * width + column] === 1;

  // Percorre todas as células tocadas pelo segmento, inclusive as vizinhas em cantos.
  while (true) {
    if (isDark(x, y) ||
      (followsVerticalBoundary && isDark(x - 1, y)) ||
      (followsHorizontalBoundary && isDark(x, y - 1)) ||
      (followsVerticalBoundary && followsHorizontalBoundary && isDark(x - 1, y - 1))) return true;
    if (x === targetX && y === targetY) return false;
    if (x === targetX) nextX = Infinity;
    if (y === targetY) nextY = Infinity;
    if (Math.abs(nextX - nextY) < 1e-10) {
      if (isDark(x + stepX, y) || isDark(x, y + stepY)) return true;
      x += stepX;
      y += stepY;
      nextX += intervalX;
      nextY += intervalY;
    } else if (nextX < nextY) {
      x += stepX;
      nextX += intervalX;
    } else {
      y += stepY;
      nextY += intervalY;
    }
  }
}
