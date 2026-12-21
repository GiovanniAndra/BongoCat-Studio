import { describe, expect, it } from 'vitest';
import { GamepadInputService, InputProcessor } from '../src/core/input-engine';
import { InputBinding, SafeInputSignal } from '../src/shared/types';

describe('InputProcessor', () => {
  const bindings: InputBinding[] = [
    {
      id: 'b-key',
      enabled: true,
      eventType: 'key_press',
      targetStateId: 'st-type',
      targetLayer: 'leftHand',
      cooldownMs: 10,
    },
    {
      id: 'b-fast',
      enabled: true,
      eventType: 'fast_typing',
      targetStateId: 'st-fast',
      targetLayer: 'leftHand',
      cooldownMs: 10,
    },
    {
      id: 'b-lclick',
      enabled: true,
      eventType: 'mouse_left_click',
      targetStateId: 'st-lclick',
      targetLayer: 'rightHand',
      cooldownMs: 20,
    },
    {
      id: 'b-rclick',
      enabled: true,
      eventType: 'mouse_right_click',
      targetStateId: 'st-rclick',
      targetLayer: 'rightHand',
      cooldownMs: 20,
    },
  ];

  it('detects typing cadence and promotes to fast_typing above threshold', () => {
    const processor = new InputProcessor({ fastTypingThresholdCpm: 120 });

    let fastTriggered = false;
    for (let i = 0; i < 12; i++) {
      const triggers = processor.processSignal(
        {
          kind: 'key_down',
          handHint: i % 2 === 0 ? 'left' : 'right',
          keyGroup: 'alpha',
          timestamp: 1000 + i * 50,
        },
        bindings
      );
      if (triggers.some((t) => t.eventType === 'fast_typing')) {
        fastTriggered = true;
      }
    }

    expect(fastTriggered).toBe(true);
    expect(processor.getMetrics(1600).typingCpm).toBe(144);
  });

  it('differentiates left and right mouse clicks', () => {
    const processor = new InputProcessor();
    const left = processor.processSignal(
      { kind: 'mouse_down', button: 'left', timestamp: 2000 },
      bindings
    );
    const right = processor.processSignal(
      { kind: 'mouse_down', button: 'right', timestamp: 2030 },
      bindings
    );

    expect(left.map((t) => t.targetStateId)).toEqual(['st-lclick']);
    expect(right.map((t) => t.targetStateId)).toEqual(['st-rclick']);
  });

  it('polls gamepad button presses and deadzone axes cleanly', () => {
    const emitted: SafeInputSignal[] = [];
    const gp = new GamepadInputService({
      onSignal: (sig) => emitted.push(sig),
    });
    gp.configure({ enabled: true, deadzone: 0.2, sensitivity: 1 });

    const mockPad = {
      index: 0,
      id: 'Xbox Wireless Controller',
      connected: true,
      axes: [0.05, 0.8, 0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({
        pressed: i === 0,
        touched: i === 0,
        value: i === 0 ? 1 : 0,
      })),
      mapping: 'standard',
      timestamp: 1000,
      vibrationActuator: null,
      hapticActuators: [],
    } as unknown as Gamepad;

    gp.pollOnce(3000, [mockPad]);
    expect(emitted.some((s) => s.kind === 'gamepad_button' && s.button === 'A' && s.pressed)).toBe(true);
    const axis = emitted.find((s) => s.kind === 'gamepad_axis');
    expect(axis && axis.kind === 'gamepad_axis' ? axis.lx : null).toBe(0); // within deadzone
    expect(axis && axis.kind === 'gamepad_axis' ? axis.ly : 0).toBeGreaterThan(0.5);
  });
});
