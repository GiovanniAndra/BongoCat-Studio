import {
  AnimationFrame,
  AnimationLayer,
  AnimationStateDefinition,
  EasingKind,
} from '../../shared/types';
import { clamp } from '../../shared/schemas';

export interface BehaviorTuning {
  allowCombinedLayers: boolean;
  animationSpeedMultiplier: number;
  motionIntensity: number;
  transitionDurationScale: number;
  enableSecondaryMotion: boolean;
  keyboardReturnToIdleMs: number;
  mouseReturnToIdleMs: number;
  mouseFollowCursor: boolean;
  mouseHeadFollowStrength: number;
  mouseEyeFollowStrength: number;
  mouseHandFollowStrength: number;
}

export const DEFAULT_BEHAVIOR_TUNING: BehaviorTuning = {
  allowCombinedLayers: true,
  animationSpeedMultiplier: 1,
  motionIntensity: 1,
  transitionDurationScale: 1,
  enableSecondaryMotion: true,
  keyboardReturnToIdleMs: 220,
  mouseReturnToIdleMs: 260,
  mouseFollowCursor: true,
  mouseHeadFollowStrength: 1,
  mouseEyeFollowStrength: 1,
  mouseHandFollowStrength: 1,
};

export interface LayerPlaybackSnapshot {
  layer: AnimationLayer;
  stateId: string;
  stateName: string;
  stateType: AnimationStateDefinition['stateType'];
  activeFrame: AnimationFrame | null;
  frameIndex: number;
  transitionProgress: number; // 0..1
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
}

export interface EvaluatedPose {
  timestamp: number;
  isIdleOnly: boolean;
  idleDurationMs: number;
  compositeOffsetX: number;
  compositeOffsetY: number;
  compositeRotationDeg: number;
  compositeScaleX: number;
  compositeScaleY: number;
  eyeOffsetX: number;
  eyeOffsetY: number;
  blinkActive: boolean;
  cursorNormalizedX: number;
  cursorNormalizedY: number;
  layers: Record<AnimationLayer, LayerPlaybackSnapshot | null>;
}

interface ActiveLayerRuntime {
  state: AnimationStateDefinition;
  startedAt: number;
  lastTriggeredAt: number;
  elapsedMs: number;
  frameIndex: number;
  frameElapsedMs: number;
  dynamicSpeedMultiplier: number;
  transitionPhase: 'in' | 'active' | 'out';
  transitionElapsedMs: number;
  triggerBounce: number;
}

const ALL_LAYERS: AnimationLayer[] = ['body', 'leftHand', 'rightHand', 'expression', 'secondary'];

export function evaluateEasing(t: number, easing: EasingKind): number {
  const x = clamp(t, 0, 1);
  switch (easing) {
    case 'linear':
      return x;
    case 'easeOut':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'spring': {
      const c4 = (2 * Math.PI) / 3;
      if (x === 0 || x === 1) return x;
      return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
    }
  }
}

export class AnimationStateMachine {
  private statesById = new Map<string, AnimationStateDefinition>();
  private idleStatesByLayer = new Map<AnimationLayer, AnimationStateDefinition>();
  private layerRuntime = new Map<AnimationLayer, ActiveLayerRuntime>();
  private tuning: BehaviorTuning = { ...DEFAULT_BEHAVIOR_TUNING };
  private cursorX = 0;
  private cursorY = 0;
  private targetCursorX = 0;
  private targetCursorY = 0;
  private totalTimeMs = 0;
  private lastNonIdleAt = 0;

  constructor(states: AnimationStateDefinition[] = [], initialStateId?: string | null) {
    this.setStates(states, initialStateId);
  }

  public setTuning(partial: Partial<BehaviorTuning>): void {
    this.tuning = { ...this.tuning, ...partial };
  }

  public setStates(states: AnimationStateDefinition[], initialStateId?: string | null): void {
    this.statesById.clear();
    this.idleStatesByLayer.clear();
    this.layerRuntime.clear();

    for (const state of states) {
      this.statesById.set(state.id, state);
      if (state.stateType === 'Idle' && !this.idleStatesByLayer.has(state.layer)) {
        this.idleStatesByLayer.set(state.layer, state);
      }
    }

    for (const [layer, idleState] of this.idleStatesByLayer.entries()) {
      this.activateState(idleState, 0, 1, layer);
    }

    if (initialStateId) {
      const initial = this.statesById.get(initialStateId);
      if (initial) {
        this.activateState(initial, 0, 1, initial.layer);
      }
    }
  }

  public getStates(): AnimationStateDefinition[] {
    return Array.from(this.statesById.values());
  }

  public setCursorTarget(nx: number, ny: number): void {
    if (!this.tuning.mouseFollowCursor) {
      this.targetCursorX = 0;
      this.targetCursorY = 0;
      return;
    }
    this.targetCursorX = clamp(nx, -1, 1);
    this.targetCursorY = clamp(ny, -1, 1);
  }

  public triggerStateById(
    stateId: string,
    nowMs: number,
    options?: { speedMultiplier?: number; layerOverride?: AnimationLayer }
  ): boolean {
    const state = this.statesById.get(stateId);
    if (!state) return false;
    const layer = options?.layerOverride ?? state.layer;

    if (!this.tuning.allowCombinedLayers && state.stateType !== 'Idle') {
      // Exclusive mode: clear other non-idle layers
      for (const otherLayer of ALL_LAYERS) {
        if (otherLayer !== layer && otherLayer !== 'body') {
          this.forceReturnToIdle(otherLayer, nowMs);
        }
      }
    }

    const current = this.layerRuntime.get(layer);
    if (current) {
      if (current.state.id === state.id) {
        current.lastTriggeredAt = nowMs;
        current.dynamicSpeedMultiplier = options?.speedMultiplier ?? 1;
        current.transitionPhase = 'active';
        current.triggerBounce = 1;
        if (state.stateType !== 'Idle') {
          this.lastNonIdleAt = nowMs;
        }
        if (!state.loop && current.elapsedMs >= state.durationMs) {
          current.elapsedMs = 0;
          current.frameIndex = 0;
          current.frameElapsedMs = 0;
        }
        return true;
      }

      const canInterrupt =
        current.state.stateType === 'Idle' ||
        (current.state.transitionIn.interruptible && state.priority >= current.state.priority) ||
        state.priority > current.state.priority;

      if (!canInterrupt) {
        return false;
      }
    }

    if (state.stateType !== 'Idle') {
      this.lastNonIdleAt = nowMs;
    }
    this.activateState(state, nowMs, options?.speedMultiplier ?? 1, layer);
    return true;
  }

  public forceReturnToIdle(layer: AnimationLayer, nowMs: number): void {
    const idleState = this.idleStatesByLayer.get(layer);
    if (idleState) {
      this.activateState(idleState, nowMs, 1, layer);
    } else {
      this.layerRuntime.delete(layer);
    }
  }

  public step(deltaMs: number, nowMs: number): EvaluatedPose {
    const safeDelta = clamp(deltaMs, 0, 100);
    this.totalTimeMs += safeDelta;
    if (this.lastNonIdleAt === 0) {
      this.lastNonIdleAt = nowMs;
    }

    const cursorLerp = clamp(safeDelta / 85, 0.05, 0.45);
    this.cursorX += (this.targetCursorX - this.cursorX) * cursorLerp;
    this.cursorY += (this.targetCursorY - this.cursorY) * cursorLerp;

    const layerSnapshots: Record<AnimationLayer, LayerPlaybackSnapshot | null> = {
      body: null,
      leftHand: null,
      rightHand: null,
      expression: null,
      secondary: null,
    };

    let compositeOffsetX = 0;
    let compositeOffsetY = 0;
    let compositeRotationDeg = 0;
    let compositeScaleX = 1;
    let compositeScaleY = 1;
    let blinkActive = false;

    const intensity = this.tuning.motionIntensity;
    const transitionScale = this.tuning.transitionDurationScale;

    for (const layer of ALL_LAYERS) {
      const runtime = this.layerRuntime.get(layer);
      if (!runtime) continue;

      const { state } = runtime;
      if (layer === 'secondary' && !this.tuning.enableSecondaryMotion && state.stateType === 'Idle') {
        continue;
      }

      const effectiveSpeed =
        state.speed * runtime.dynamicSpeedMultiplier * this.tuning.animationSpeedMultiplier;
      const scaledDelta = safeDelta * effectiveSpeed;
      runtime.elapsedMs += scaledDelta;
      runtime.triggerBounce = Math.max(0, runtime.triggerBounce - safeDelta / 160);

      if (state.frames.length > 0) {
        runtime.frameElapsedMs += scaledDelta;
        let safetyCounter = 0;
        while (safetyCounter < state.frames.length + 2) {
          safetyCounter++;
          const currentFrame = state.frames[runtime.frameIndex];
          if (!currentFrame) break;
          if (runtime.frameElapsedMs < currentFrame.durationMs) break;
          runtime.frameElapsedMs -= currentFrame.durationMs;
          if (runtime.frameIndex + 1 < state.frames.length) {
            runtime.frameIndex++;
          } else if (state.loop) {
            runtime.frameIndex = 0;
          } else {
            runtime.frameIndex = state.frames.length - 1;
            runtime.frameElapsedMs = currentFrame.durationMs;
            break;
          }
        }
      }

      const transInMs = state.transitionIn.durationMs * transitionScale;
      if (runtime.transitionPhase === 'in') {
        runtime.transitionElapsedMs += safeDelta;
        if (runtime.transitionElapsedMs >= transInMs) {
          runtime.transitionPhase = 'active';
          runtime.transitionElapsedMs = 0;
        }
      }

      if (state.stateType !== 'Idle' && state.transitionOut.returnToIdle) {
        const defaultHold =
          state.stateType === 'Typing' || state.stateType === 'FastTyping'
            ? this.tuning.keyboardReturnToIdleMs
            : state.stateType === 'MouseMovement' || state.stateType === 'MouseClick'
              ? this.tuning.mouseReturnToIdleMs
              : state.transitionOut.holdMs;

        const holdWindow = Math.max(
          state.transitionOut.holdMs > 0 ? Math.min(defaultHold, state.transitionOut.holdMs + 60) : defaultHold,
          state.loop ? 0 : state.durationMs
        );
        const sinceTrigger = nowMs - runtime.lastTriggeredAt;

        if (sinceTrigger >= holdWindow && runtime.transitionPhase !== 'out') {
          runtime.transitionPhase = 'out';
          runtime.transitionElapsedMs = 0;
        }

        const transOutMs = state.transitionOut.durationMs * transitionScale;
        if (runtime.transitionPhase === 'out') {
          runtime.transitionElapsedMs += safeDelta;
          if (runtime.transitionElapsedMs >= transOutMs) {
            this.forceReturnToIdle(layer, nowMs);
            const fallback = this.layerRuntime.get(layer);
            if (fallback) {
              layerSnapshots[layer] = this.buildSnapshot(layer, fallback, transitionScale);
            }
            continue;
          }
        }
      }

      const snapshot = this.buildSnapshot(layer, runtime, transitionScale);
      layerSnapshots[layer] = snapshot;

      const proc = state.proceduralMotion;
      if (proc && this.tuning.enableSecondaryMotion) {
        const sec = this.totalTimeMs / 1000;
        if (proc.breatheAmpY && proc.breatheSpeed) {
          const breathe = Math.sin(sec * proc.breatheSpeed) * proc.breatheAmpY * intensity;
          snapshot.offsetY += breathe;
          compositeOffsetY += breathe;
        }
        if (proc.headTiltDeg) {
          const tilt =
            Math.sin(sec * (proc.breatheSpeed ?? 1.6) * 0.7) *
            proc.headTiltDeg *
            intensity *
            this.tuning.mouseHeadFollowStrength;
          snapshot.rotationDeg += tilt;
          compositeRotationDeg += tilt;
        }
        if (proc.blinkIntervalMs && proc.blinkIntervalMs > 400) {
          const cyclePos = this.totalTimeMs % proc.blinkIntervalMs;
          if (cyclePos < 130) {
            blinkActive = true;
          }
        }
        if (proc.cursorFollowX && this.tuning.mouseFollowCursor) {
          const followX =
            this.cursorX * proc.cursorFollowX * intensity * this.tuning.mouseHandFollowStrength;
          snapshot.offsetX += followX;
          compositeOffsetX += followX;
        }
        if (proc.cursorFollowY && this.tuning.mouseFollowCursor) {
          const followY =
            this.cursorY * proc.cursorFollowY * intensity * this.tuning.mouseHandFollowStrength;
          snapshot.offsetY += followY;
          compositeOffsetY += followY;
        }
        if (proc.bounceOnTrigger && runtime.triggerBounce > 0) {
          const bounce = Math.sin(runtime.triggerBounce * Math.PI) * proc.bounceOnTrigger * intensity;
          snapshot.offsetY -= bounce;
          compositeOffsetY -= bounce;
        }
      } else if (state.activationConditions.followCursor && this.tuning.mouseFollowCursor) {
        const strength =
          (state.activationConditions.cursorTrackStrength ?? 14) *
          intensity *
          this.tuning.mouseHandFollowStrength;
        snapshot.offsetX += this.cursorX * strength;
        snapshot.offsetY += this.cursorY * (strength * 0.65);
        compositeOffsetX += this.cursorX * strength;
        compositeOffsetY += this.cursorY * (strength * 0.65);
      }

      if (state.stateType !== 'Idle') {
        this.lastNonIdleAt = nowMs;
      }

      compositeOffsetX += snapshot.offsetX * (layer === 'body' ? 1 : 0.35);
      compositeOffsetY += snapshot.offsetY * (layer === 'body' ? 1 : 0.35);
      compositeRotationDeg += snapshot.rotationDeg * (layer === 'body' ? 1 : 0.5);
      if (layer === 'body') {
        compositeScaleX *= snapshot.scaleX;
        compositeScaleY *= snapshot.scaleY;
      }
    }

    const isIdleOnly = ALL_LAYERS.every(
      (l) => !layerSnapshots[l] || layerSnapshots[l]!.stateType === 'Idle'
    );

    const eyeOffsetX = this.tuning.mouseFollowCursor
      ? this.cursorX * 6 * this.tuning.mouseEyeFollowStrength * intensity
      : 0;
    const eyeOffsetY = this.tuning.mouseFollowCursor
      ? this.cursorY * 4 * this.tuning.mouseEyeFollowStrength * intensity
      : 0;

    return {
      timestamp: nowMs,
      isIdleOnly,
      idleDurationMs: isIdleOnly ? Math.max(0, nowMs - this.lastNonIdleAt) : 0,
      compositeOffsetX,
      compositeOffsetY,
      compositeRotationDeg,
      compositeScaleX,
      compositeScaleY,
      eyeOffsetX,
      eyeOffsetY,
      blinkActive,
      cursorNormalizedX: this.cursorX,
      cursorNormalizedY: this.cursorY,
      layers: layerSnapshots,
    };
  }

  private activateState(
    state: AnimationStateDefinition,
    nowMs: number,
    speedMultiplier: number,
    layer: AnimationLayer
  ): void {
    this.layerRuntime.set(layer, {
      state,
      startedAt: nowMs,
      lastTriggeredAt: nowMs,
      elapsedMs: 0,
      frameIndex: 0,
      frameElapsedMs: 0,
      dynamicSpeedMultiplier: speedMultiplier,
      transitionPhase: state.transitionIn.durationMs > 0 ? 'in' : 'active',
      transitionElapsedMs: 0,
      triggerBounce: state.stateType === 'Idle' ? 0 : 1,
    });
  }

  private buildSnapshot(
    layer: AnimationLayer,
    runtime: ActiveLayerRuntime,
    transitionScale: number
  ): LayerPlaybackSnapshot {
    const { state } = runtime;
    const frame = state.frames[runtime.frameIndex] ?? null;

    let transitionProgress = 1;
    const transInMs = state.transitionIn.durationMs * transitionScale;
    const transOutMs = state.transitionOut.durationMs * transitionScale;

    if (runtime.transitionPhase === 'in' && transInMs > 0) {
      transitionProgress = evaluateEasing(
        runtime.transitionElapsedMs / transInMs,
        state.transitionIn.easing
      );
    } else if (runtime.transitionPhase === 'out' && transOutMs > 0) {
      transitionProgress =
        1 -
        evaluateEasing(
          runtime.transitionElapsedMs / transOutMs,
          state.transitionOut.easing
        );
    }

    return {
      layer,
      stateId: state.id,
      stateName: state.name,
      stateType: state.stateType,
      activeFrame: frame,
      frameIndex: runtime.frameIndex,
      transitionProgress,
      offsetX: (frame?.offsetX ?? 0) * transitionProgress,
      offsetY: (frame?.offsetY ?? 0) * transitionProgress,
      rotationDeg: (frame?.rotationDeg ?? 0) * transitionProgress,
      scaleX: frame?.scaleX ?? 1,
      scaleY: frame?.scaleY ?? 1,
      opacity: clamp(transitionProgress, 0.15, 1),
    };
  }
}
