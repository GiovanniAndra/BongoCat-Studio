import { describe, expect, it } from 'vitest';
import { AnimationStateMachine } from '../src/core/animation-engine';
import { createDefaultAnimationsForFrames } from '../src/core/character-engine';

describe('AnimationStateMachine', () => {
  it('runs layered animations simultaneously and returns to idle after hold expires', () => {
    const states = createDefaultAnimationsForFrames([
      { assetId: 'a1', durationMs: 120 },
      { assetId: 'a2', durationMs: 120 },
    ]);
    const sm = new AnimationStateMachine(states);

    const idlePose = sm.step(16, 1000);
    expect(idlePose.isIdleOnly).toBe(true);
    expect(idlePose.layers.body?.stateType).toBe('Idle');

    const typingState = states.find((s) => s.stateType === 'Typing')!;
    const mouseState = states.find((s) => s.stateType === 'MouseMovement')!;

    expect(sm.triggerStateById(typingState.id, 1020)).toBe(true);
    expect(sm.triggerStateById(mouseState.id, 1020)).toBe(true);
    sm.setCursorTarget(0.8, -0.5);

    const combinedPose = sm.step(30, 1050);
    expect(combinedPose.isIdleOnly).toBe(false);
    expect(combinedPose.layers.body?.stateType).toBe('Idle');
    expect(combinedPose.layers.leftHand?.stateType).toBe('Typing');
    expect(combinedPose.layers.rightHand?.stateType).toBe('MouseMovement');

    // Advance past holdMs (220ms) to enter transitionOut, then step through 140ms transitionOut
    const midExit = sm.step(70, 1500);
    expect(midExit.layers.leftHand?.transitionProgress).toBeLessThan(1);

    sm.step(100, 1600);
    const afterReturn = sm.step(100, 1750);
    expect(afterReturn.layers.leftHand).toBeNull();
    expect(afterReturn.layers.rightHand).toBeNull();
    expect(afterReturn.isIdleOnly).toBe(true);
  });

  it('respects higher priority interruption on the same layer', () => {
    const states = createDefaultAnimationsForFrames([
      { assetId: 'a1', durationMs: 100 },
      { assetId: 'a2', durationMs: 100 },
    ]);
    const sm = new AnimationStateMachine(states);

    const typing = states.find((s) => s.stateType === 'Typing')!;
    const fastTyping = states.find((s) => s.stateType === 'FastTyping')!;

    sm.triggerStateById(typing.id, 100);
    expect(sm.triggerStateById(fastTyping.id, 120)).toBe(true);
    const pose = sm.step(16, 136);
    expect(pose.layers.leftHand?.stateType).toBe('FastTyping');
  });

  it('supports extended state types (Blink, Happy, Sad, Sleep, Dance)', () => {
    const customStates = [
      {
        ...createDefaultAnimationsForFrames([{ assetId: 'a1', durationMs: 100 }])[0],
        id: 'st-dance',
        name: 'Dance',
        stateType: 'Dance' as const,
        layer: 'body' as const,
        priority: 70,
        loop: true,
      },
    ];
    const sm = new AnimationStateMachine(customStates);
    expect(sm.triggerStateById('st-dance', 200)).toBe(true);
    const pose = sm.step(16, 216);
    expect(pose.layers.body?.stateType).toBe('Dance');
  });
});
