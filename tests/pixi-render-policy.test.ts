import { describe, expect, it } from 'vitest';
import { createDefaultAnimationsForFrames } from '../src/core/character-engine';
import { resolveAnimationRenderPlan } from '../src/integrations/pixi/render-policy';

describe('Pixi animation render policy', () => {
  it('keeps full-frame sequence animations on one layer', () => {
    const states = createDefaultAnimationsForFrames([{ assetId: 'frame-1', durationMs: 100 }]);
    const plan = resolveAnimationRenderPlan('sequence', false, states);

    expect(plan.fullFrameSequence).toBe(true);
    expect(plan.states.every((state) => state.layer === 'body')).toBe(true);
    expect(states.some((state) => state.layer !== 'body')).toBe(true);
  });

  it('preserves layered animations for non-sequence and rigged projects', () => {
    const states = createDefaultAnimationsForFrames([{ assetId: 'frame-1', durationMs: 100 }]);

    expect(resolveAnimationRenderPlan('gif', false, states).states).toBe(states);
    expect(resolveAnimationRenderPlan('sequence', true, states).states).toBe(states);
  });
});
