import { describe, expect, it } from 'vitest';
import { centerBoundsInWorkArea, clampBoundsToWorkArea } from '../src/shared/window-bounds';

describe('window bounds', () => {
  it('centers a window within a work area with a negative display origin', () => {
    expect(
      centerBoundsInWorkArea(
        { x: -1920, y: 0, width: 1920, height: 1040 },
        320,
        320
      )
    ).toEqual({ x: -1120, y: 360, width: 320, height: 320 });
  });

  it('keeps restored window bounds fully inside the work area', () => {
    expect(
      clampBoundsToWorkArea(
        { x: -2500, y: 900, width: 320, height: 320 },
        { x: -1920, y: 0, width: 1920, height: 1040 }
      )
    ).toEqual({ x: -1920, y: 720, width: 320, height: 320 });
  });

  it('limits oversized windows to the display work area and app maximum', () => {
    expect(
      clampBoundsToWorkArea(
        { x: 100, y: 100, width: 1400, height: 1200 },
        { x: 0, y: 0, width: 1280, height: 720 }
      )
    ).toEqual({ x: 100, y: 0, width: 900, height: 720 });
  });
});
