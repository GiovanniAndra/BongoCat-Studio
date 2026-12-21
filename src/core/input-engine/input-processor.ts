import {
  AnimationLayer,
  GamepadButtonId,
  InputBinding,
  InputTriggerEventType,
  SafeInputSignal,
} from '../../shared/types';
import { clamp } from '../../shared/schemas';

export interface ProcessedTrigger {
  eventType: InputTriggerEventType;
  targetStateId: string;
  targetLayer: AnimationLayer;
  speedMultiplier: number;
  cursorNx?: number;
  cursorNy?: number;
  gamepadButton?: GamepadButtonId;
}

export interface InputMetrics {
  typingCpm: number;
  isFastTyping: boolean;
  lastMouseSpeed: number;
}

export interface InputProcessorOptions {
  fastTypingThresholdCpm?: number;
  fastMouseSpeedThreshold?: number;
  keyboardSensitivity?: number;
  mouseSensitivity?: number;
  gamepadSensitivity?: number;
  specificKeyBindingsEnabled?: boolean;
}

/**
 * Privacy-safe input processor.
 * Computes typing cadence (CPM), mouse velocity, gamepad activity, and matches InputBindings
 * without storing keycodes, characters, or input history.
 */
export class InputProcessor {
  private keyTimestamps: number[] = [];
  private lastTriggerByBindingId = new Map<string, number>();
  private fastTypingThresholdCpm: number;
  private fastMouseSpeedThreshold: number;
  private keyboardSensitivity: number;
  private mouseSensitivity: number;
  private gamepadSensitivity: number;
  private specificKeyBindingsEnabled: boolean;
  private lastMouseSpeed = 0;

  constructor(options?: InputProcessorOptions) {
    this.fastTypingThresholdCpm = options?.fastTypingThresholdCpm ?? 210;
    this.fastMouseSpeedThreshold = options?.fastMouseSpeedThreshold ?? 1.4;
    this.keyboardSensitivity = options?.keyboardSensitivity ?? 1;
    this.mouseSensitivity = options?.mouseSensitivity ?? 1;
    this.gamepadSensitivity = options?.gamepadSensitivity ?? 1;
    this.specificKeyBindingsEnabled = options?.specificKeyBindingsEnabled ?? true;
  }

  public configure(options: InputProcessorOptions): void {
    if (typeof options.fastTypingThresholdCpm === 'number') {
      this.fastTypingThresholdCpm = options.fastTypingThresholdCpm;
    }
    if (typeof options.fastMouseSpeedThreshold === 'number') {
      this.fastMouseSpeedThreshold = options.fastMouseSpeedThreshold;
    }
    if (typeof options.keyboardSensitivity === 'number') {
      this.keyboardSensitivity = options.keyboardSensitivity;
    }
    if (typeof options.mouseSensitivity === 'number') {
      this.mouseSensitivity = options.mouseSensitivity;
    }
    if (typeof options.gamepadSensitivity === 'number') {
      this.gamepadSensitivity = options.gamepadSensitivity;
    }
    if (typeof options.specificKeyBindingsEnabled === 'boolean') {
      this.specificKeyBindingsEnabled = options.specificKeyBindingsEnabled;
    }
  }

  public getMetrics(nowMs: number): InputMetrics {
    this.pruneOldKeyTimestamps(nowMs);
    const cpm = Math.round(this.keyTimestamps.length * 12 * this.keyboardSensitivity);
    return {
      typingCpm: cpm,
      isFastTyping: cpm >= this.fastTypingThresholdCpm,
      lastMouseSpeed: this.lastMouseSpeed,
    };
  }

  public processSignal(signal: SafeInputSignal, bindings: InputBinding[]): ProcessedTrigger[] {
    const now = signal.timestamp;
    const triggeredEvents: InputTriggerEventType[] = [];
    let speedMultiplier = 1;
    let cursorNx: number | undefined;
    let cursorNy: number | undefined;
    let keyGroup: 'alpha' | 'modifier' | 'space' | 'nav' | undefined;
    let handHint: 'left' | 'right' | undefined;
    let gamepadButton: GamepadButtonId | undefined;

    if (signal.kind === 'key_down') {
      this.keyTimestamps.push(now);
      keyGroup = signal.keyGroup;
      handHint = signal.handHint;
      const metrics = this.getMetrics(now);
      triggeredEvents.push('key_press');
      if (metrics.isFastTyping) {
        triggeredEvents.push('fast_typing');
        speedMultiplier = clamp((metrics.typingCpm / 180) * this.keyboardSensitivity, 1.1, 2.5);
      } else {
        speedMultiplier = clamp((0.9 + metrics.typingCpm / 400) * this.keyboardSensitivity, 0.8, 1.6);
      }
    } else if (signal.kind === 'mouse_move' || signal.kind === 'drag_move') {
      const scaledSpeed = signal.speed * this.mouseSensitivity;
      this.lastMouseSpeed = scaledSpeed;
      cursorNx = clamp(signal.nx * this.mouseSensitivity, -1, 1);
      cursorNy = clamp(signal.ny * this.mouseSensitivity, -1, 1);
      triggeredEvents.push(signal.kind === 'drag_move' ? 'drag_start' : 'mouse_move');
      if (signal.kind === 'drag_move') {
        triggeredEvents.push('mouse_move');
      }
      if (scaledSpeed >= this.fastMouseSpeedThreshold) {
        triggeredEvents.push('mouse_fast_move');
        speedMultiplier = clamp(scaledSpeed, 1.1, 2.2);
      }
    } else if (signal.kind === 'mouse_down') {
      if (signal.button === 'left') triggeredEvents.push('mouse_left_click');
      if (signal.button === 'right') triggeredEvents.push('mouse_right_click');
      if (signal.button === 'middle') triggeredEvents.push('mouse_middle_click');
    } else if (signal.kind === 'gamepad_button' && signal.pressed) {
      gamepadButton = signal.button;
      triggeredEvents.push('gamepad_button');
      speedMultiplier = clamp(this.gamepadSensitivity, 0.5, 2);
    } else if (signal.kind === 'gamepad_axis') {
      cursorNx = clamp((signal.lx + signal.rx * 0.5) * this.gamepadSensitivity, -1, 1);
      cursorNy = clamp((signal.ly + signal.ry * 0.5) * this.gamepadSensitivity, -1, 1);
      triggeredEvents.push('gamepad_axis');
    }

    if (triggeredEvents.length === 0) return [];

    const results: ProcessedTrigger[] = [];
    for (const binding of bindings) {
      if (!binding.enabled) continue;
      if (!triggeredEvents.includes(binding.eventType)) continue;
      if (!binding.targetStateId) continue;

      if (
        signal.kind === 'key_down' &&
        this.specificKeyBindingsEnabled &&
        binding.keyGroupFilter &&
        binding.keyGroupFilter !== 'any'
      ) {
        if (binding.keyGroupFilter === 'left' || binding.keyGroupFilter === 'right') {
          if (binding.keyGroupFilter !== handHint) continue;
        } else if (binding.keyGroupFilter !== keyGroup) {
          continue;
        }
      }

      if (
        signal.kind === 'gamepad_button' &&
        binding.gamepadButtonFilter &&
        binding.gamepadButtonFilter !== 'any' &&
        binding.gamepadButtonFilter !== gamepadButton
      ) {
        continue;
      }

      const lastAt = this.lastTriggerByBindingId.get(binding.id) ?? -Infinity;
      if (now - lastAt < binding.cooldownMs) continue;

      this.lastTriggerByBindingId.set(binding.id, now);
      results.push({
        eventType: binding.eventType,
        targetStateId: binding.targetStateId,
        targetLayer: binding.targetLayer,
        speedMultiplier,
        cursorNx,
        cursorNy,
        gamepadButton,
      });
    }

    return results;
  }

  public reset(): void {
    this.keyTimestamps = [];
    this.lastTriggerByBindingId.clear();
    this.lastMouseSpeed = 0;
  }

  private pruneOldKeyTimestamps(nowMs: number): void {
    const cutoff = nowMs - 5000;
    while (this.keyTimestamps.length > 0 && this.keyTimestamps[0] < cutoff) {
      this.keyTimestamps.shift();
    }
  }
}
