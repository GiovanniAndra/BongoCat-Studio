import { describe, expect, it } from 'vitest';
import { sliceSpritesheetGrid } from '../src/core/asset-manager';

describe('Spritesheet Slicer', () => {
  it('calculates exact frame rectangles with spacing and margins', () => {
    const result = sliceSpritesheetGrid(272, 140, {
      columns: 4,
      rows: 2,
      frameWidth: 64,
      frameHeight: 64,
      spacingX: 4,
      spacingY: 4,
      marginX: 2,
      marginY: 4,
    });

    expect(result.valid).toBe(true);
    expect(result.frames).toHaveLength(8);
    expect(result.frames[0]).toEqual({ x: 2, y: 4, width: 64, height: 64 });
    expect(result.frames[1]).toEqual({ x: 70, y: 4, width: 64, height: 64 });
    expect(result.frames[4]).toEqual({ x: 2, y: 72, width: 64, height: 64 });
  });

  it('reports bounds errors when grid exceeds spritesheet dimensions', () => {
    const result = sliceSpritesheetGrid(128, 128, {
      columns: 3,
      rows: 1,
      frameWidth: 64,
      frameHeight: 64,
      spacingX: 0,
      spacingY: 0,
      marginX: 0,
      marginY: 0,
    });

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
