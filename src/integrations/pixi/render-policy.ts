import type { AnimationStateDefinition, CharacterModelType } from '../../shared/types';

export interface AnimationRenderPlan {
  fullFrameSequence: boolean;
  states: AnimationStateDefinition[];
}

export function resolveAnimationRenderPlan(
  modelType: CharacterModelType,
  hasParts: boolean,
  states: AnimationStateDefinition[]
): AnimationRenderPlan {
  const fullFrameSequence = modelType === 'sequence' && !hasParts;
  return {
    fullFrameSequence,
    states: fullFrameSequence
      ? states.map((state) => ({ ...state, layer: 'body' }))
      : states,
  };
}
