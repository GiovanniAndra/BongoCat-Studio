"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeId = makeId;
exports.createDefaultBindings = createDefaultBindings;
exports.createDefaultAnimationsForFrames = createDefaultAnimationsForFrames;
exports.buildCharacterProjectFromAssets = buildCharacterProjectFromAssets;
const types_1 = require("../../shared/types");
const schemas_1 = require("../../shared/schemas");
function makeId(prefix = 'id') {
    const uuid = typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    return `${prefix}-${uuid}`;
}
function createDefaultBindings(animations) {
    const byType = (t) => animations.find((a) => a.stateType === t);
    const bindings = [];
    const typing = byType('Typing');
    const fastTyping = byType('FastTyping');
    const mouseMove = byType('MouseMovement');
    const mouseClick = byType('MouseClick');
    const dragging = byType('Dragging');
    if (typing) {
        bindings.push({
            id: makeId('bind'),
            enabled: true,
            eventType: 'key_press',
            targetStateId: typing.id,
            targetLayer: typing.layer,
            cooldownMs: 35,
        });
    }
    if (fastTyping) {
        bindings.push({
            id: makeId('bind'),
            enabled: true,
            eventType: 'fast_typing',
            targetStateId: fastTyping.id,
            targetLayer: fastTyping.layer,
            cooldownMs: 30,
        });
    }
    if (mouseMove) {
        bindings.push({
            id: makeId('bind'),
            enabled: true,
            eventType: 'mouse_move',
            targetStateId: mouseMove.id,
            targetLayer: mouseMove.layer,
            cooldownMs: 24,
        });
    }
    if (mouseClick) {
        bindings.push({
            id: makeId('bind'),
            enabled: true,
            eventType: 'mouse_left_click',
            targetStateId: mouseClick.id,
            targetLayer: mouseClick.layer,
            cooldownMs: 40,
        });
        bindings.push({
            id: makeId('bind'),
            enabled: true,
            eventType: 'mouse_right_click',
            targetStateId: mouseClick.id,
            targetLayer: mouseClick.layer,
            cooldownMs: 40,
        });
    }
    if (dragging) {
        bindings.push({
            id: makeId('bind'),
            enabled: true,
            eventType: 'drag_start',
            targetStateId: dragging.id,
            targetLayer: dragging.layer,
            cooldownMs: 40,
        });
    }
    return bindings;
}
function createDefaultAnimationsForFrames(frames) {
    const safeFrames = frames.length > 0
        ? frames
        : [{ assetId: '', durationMs: 180 }];
    const first = safeFrames[0];
    const second = safeFrames[1] ?? first;
    const idle = {
        id: makeId('state'),
        name: 'Repouso (Respiração)',
        stateType: 'Idle',
        layer: 'body',
        frames: safeFrames.map((f, idx) => ({
            id: makeId(`f${idx}`),
            assetId: f.assetId,
            durationMs: f.durationMs,
            cropRect: f.cropRect,
            offsetX: 0,
            offsetY: 0,
            rotationDeg: 0,
            scaleX: 1,
            scaleY: 1,
        })),
        durationMs: safeFrames.reduce((a, b) => a + b.durationMs, 0),
        speed: 1,
        loop: true,
        priority: 10,
        activationConditions: {},
        transitionIn: { durationMs: 120, easing: 'easeOut', interruptible: true },
        transitionOut: { durationMs: 160, easing: 'easeInOut', returnToIdle: true, holdMs: 0 },
        proceduralMotion: {
            breatheAmpY: 4,
            breatheSpeed: 2.2,
            headTiltDeg: 1.5,
            blinkIntervalMs: 3600,
        },
    };
    const typing = {
        id: makeId('state'),
        name: 'Digitação',
        stateType: 'Typing',
        layer: 'leftHand',
        frames: [
            {
                id: makeId('tf0'),
                assetId: second.assetId,
                durationMs: 90,
                cropRect: second.cropRect,
                offsetX: -2,
                offsetY: 4,
                rotationDeg: -3,
                scaleX: 1.02,
                scaleY: 0.96,
            },
            {
                id: makeId('tf1'),
                assetId: first.assetId,
                durationMs: 90,
                cropRect: first.cropRect,
                offsetX: 2,
                offsetY: -2,
                rotationDeg: 3,
                scaleX: 0.99,
                scaleY: 1.02,
            },
        ],
        durationMs: 180,
        speed: 1.15,
        loop: true,
        priority: 30,
        activationConditions: { keyGroup: 'any' },
        transitionIn: { durationMs: 45, easing: 'easeOut', interruptible: true },
        transitionOut: { durationMs: 140, easing: 'easeInOut', returnToIdle: true, holdMs: 220 },
        proceduralMotion: { bounceOnTrigger: 5 },
    };
    const fastTyping = {
        id: makeId('state'),
        name: 'Digitação Rápida',
        stateType: 'FastTyping',
        layer: 'leftHand',
        frames: [
            {
                id: makeId('ft0'),
                assetId: second.assetId,
                durationMs: 60,
                cropRect: second.cropRect,
                offsetX: -4,
                offsetY: 6,
                rotationDeg: -5,
                scaleX: 1.04,
                scaleY: 0.94,
            },
            {
                id: makeId('ft1'),
                assetId: first.assetId,
                durationMs: 60,
                cropRect: first.cropRect,
                offsetX: 4,
                offsetY: -4,
                rotationDeg: 5,
                scaleX: 0.98,
                scaleY: 1.04,
            },
        ],
        durationMs: 120,
        speed: 1.6,
        loop: true,
        priority: 45,
        activationConditions: { minTypingCpm: 210 },
        transitionIn: { durationMs: 35, easing: 'spring', interruptible: true },
        transitionOut: { durationMs: 160, easing: 'easeInOut', returnToIdle: true, holdMs: 240 },
        proceduralMotion: { bounceOnTrigger: 8 },
    };
    const mouseMove = {
        id: makeId('state'),
        name: 'Movimento do Mouse',
        stateType: 'MouseMovement',
        layer: 'rightHand',
        frames: [
            {
                id: makeId('mm0'),
                assetId: first.assetId,
                durationMs: 120,
                cropRect: first.cropRect,
                offsetX: 0,
                offsetY: 0,
                rotationDeg: 2,
            },
        ],
        durationMs: 120,
        speed: 1,
        loop: true,
        priority: 22,
        activationConditions: { followCursor: true, cursorTrackStrength: 14 },
        transitionIn: { durationMs: 60, easing: 'easeOut', interruptible: true },
        transitionOut: { durationMs: 180, easing: 'easeInOut', returnToIdle: true, holdMs: 260 },
        proceduralMotion: { cursorFollowX: 14, cursorFollowY: 9 },
    };
    const mouseClick = {
        id: makeId('state'),
        name: 'Clique do Mouse',
        stateType: 'MouseClick',
        layer: 'rightHand',
        frames: [
            {
                id: makeId('mc0'),
                assetId: second.assetId,
                durationMs: 110,
                cropRect: second.cropRect,
                offsetX: 0,
                offsetY: 6,
                rotationDeg: 4,
                scaleX: 1.05,
                scaleY: 0.93,
            },
        ],
        durationMs: 110,
        speed: 1,
        loop: false,
        priority: 55,
        activationConditions: { mouseButton: 'any' },
        transitionIn: { durationMs: 30, easing: 'easeOut', interruptible: true },
        transitionOut: { durationMs: 130, easing: 'easeInOut', returnToIdle: true, holdMs: 180 },
        proceduralMotion: { bounceOnTrigger: 7, cursorFollowX: 8, cursorFollowY: 5 },
    };
    return [idle, typing, fastTyping, mouseMove, mouseClick];
}
function buildCharacterProjectFromAssets(params) {
    const now = new Date().toISOString();
    const animations = createDefaultAnimationsForFrames(params.framePlan);
    const inputBindings = createDefaultBindings(animations);
    return {
        id: params.id ?? makeId('char'),
        schemaVersion: types_1.PROJECT_SCHEMA_VERSION,
        name: params.name.trim() || 'Novo Mascote',
        description: params.description?.trim() ?? '',
        author: 'Usuário Local',
        version: '1.0.1',
        modelType: params.modelType,
        animationMode: params.modelType === 'live2d' ? 'live2d' : 'sprite',
        category: 'Geral',
        isFavorite: false,
        createdAt: now,
        updatedAt: now,
        previewAssetId: params.assets[0]?.id ?? null,
        renderConfig: {
            ...schemas_1.DEFAULT_RENDER_CONFIG,
            ...params.renderConfig,
        },
        assets: params.assets,
        animations,
        inputBindings,
        live2dConfig: params.modelType === 'live2d'
            ? {
                entryModelJsonPath: params.live2dEntryPath ?? '',
                fallbackToSprites: true,
                physicsEnabled: true,
                expressions: (params.live2dValidation?.expressions ?? []).map((exp, i) => ({
                    id: makeId(`exp${i}`),
                    name: exp.name,
                    file: `assets/live2d/${exp.file.replace(/\\/g, '/')}`,
                })),
                motions: (params.live2dValidation?.motions ?? []).map((mot, i) => ({
                    id: makeId(`mot${i}`),
                    group: mot.group,
                    index: mot.index,
                    name: mot.name,
                    file: `assets/live2d/${mot.file.replace(/\\/g, '/')}`,
                    sound: mot.sound ? `assets/live2d/${mot.sound.replace(/\\/g, '/')}` : undefined,
                })),
                parameterMappings: { ...schemas_1.DEFAULT_LIVE2D_PARAMETER_MAPPINGS },
                manualParameters: {},
                activeExpressionId: null,
                lastValidation: params.live2dValidation,
            }
            : undefined,
    };
}
//# sourceMappingURL=character-loader.js.map