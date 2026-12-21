import { useEffect, useState } from 'react';
import { FLOOR_PLANS } from '@/data/floorPlans';
import type { FloorLevel } from '@/data/navigationGraph';
import { buildWallMask, type WallMask } from './wallMask';

export type WallMasks = Partial<Record<FloorLevel, WallMask | null>>;

export function useWallMasks(floor: FloorLevel, enabled: boolean): WallMasks {
  const [masks, setMasks] = useState<WallMasks>({});
  const current = masks[floor];

  useEffect(() => {
    if (!enabled || current !== undefined) return;
    let active = true;
    const image = new Image();
    image.src = FLOOR_PLANS[floor].src;

    async function loadMask() {
      try {
        await image.decode();
        if (!active) return;
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas 2D indisponível');
        context.drawImage(image, 0, 0);
        const mask = buildWallMask(context.getImageData(0, 0, canvas.width, canvas.height));
        setMasks((previous) => ({ ...previous, [floor]: mask }));
      } catch {
        if (active) setMasks((previous) => ({ ...previous, [floor]: null }));
      }
    }

    void loadMask();
    return () => { active = false; };
  }, [floor, enabled, current]);

  return masks;
}
