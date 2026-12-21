"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_APP_SETTINGS = exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS = exports.DEFAULT_RENDER_CONFIG = void 0;
exports.isRecord = isRecord;
exports.sanitizeAppSettings = sanitizeAppSettings;
exports.validateAndMigrateProject = validateAndMigrateProject;
exports.defaultPriorityForState = defaultPriorityForState;
exports.assertSafeRelativeAssetPath = assertSafeRelativeAssetPath;
exports.clamp = clamp;
const types_1 = require("./types");
exports.DEFAULT_RENDER_CONFIG = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    originX: 0.5,
    originY: 0.5,
    rotationDeg: 0,
    crop: null,
    opacity: 1,
    smoothing: true,
    interpolationSpeed: 0.22,
};
exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS = {
    mouseXParam: 'ParamAngleX',
    mouseYParam: 'ParamAngleY',
    eyeXParam: 'ParamEyeBallX',
    eyeYParam: 'ParamEyeBallY',
    bodyXParam: 'ParamBodyAngleX',
    typingMouthParam: 'ParamMouthOpenY',
    clickBounceParam: 'ParamAngleZ',
};
exports.DEFAULT_APP_SETTINGS = {
    activeCharacterId: null,
    lastUsedCharacterId: null,
    // 4.1 Aplicativo e sistema
    launchOnWindowsStartup: false,
    minimizeToTray: true,
    startMinimized: false,
    closeBehavior: 'minimize-to-tray',
    language: 'pt-BR',
    theme: 'studio-dark',
    autoCheckUpdates: false,
    // 4.2 Janela do mascote
    mascotAlwaysOnTop: true,
    mascotOpacity: 1,
    mascotScale: 1,
    mascotRotationDeg: 0,
    mascotPosition: { x: 80, y: 80 },
    mascotSize: { width: 320, height: 320 },
    mascotVisible: false,
    mascotPassThrough: false,
    lockMascotPosition: false,
    allowMascotDragging: true,
    hideWhenIdle: false,
    idleHideDelaySec: 30,
    autoHideOnFullscreen: false,
    // 4.4 Comportamento
    allowCombinedLayers: true,
    animationSpeedMultiplier: 1,
    motionIntensity: 1,
    transitionDurationScale: 1,
    enableSecondaryMotion: true,
    // Comportamento automático (vlaina-inspired)
    autoBehaviorEnabled: false,
    autoRandomAnimation: true,
    autoRandomExpression: true,
    autoRandomMotion: true,
    autoBehaviorIntervalSec: 18,
    autoBehaviorChance: 0.55,
    // 4.5 Teclado
    globalInputCaptureEnabled: true,
    keyboardSensitivity: 1,
    fastTypingThresholdCpm: 210,
    keyboardReturnToIdleMs: 220,
    specificKeyBindingsEnabled: true,
    // 4.6 Mouse
    mouseFollowCursor: true,
    mouseSensitivity: 1,
    mouseHeadFollowStrength: 1,
    mouseEyeFollowStrength: 1,
    mouseHandFollowStrength: 1,
    mouseFastSpeedThreshold: 1.4,
    mouseReturnToIdleMs: 260,
    // Gamepad
    gamepadEnabled: true,
    gamepadDeadzone: 0.18,
    gamepadSensitivity: 1,
    // Face Tracking & Audio Lip Sync
    faceTrackingEnabled: false,
    faceTrackingCameraId: '',
    faceTrackingSensitivity: 1,
    faceTrackingSmoothing: 0.35,
    audioLipSyncEnabled: false,
    audioLipSyncDeviceId: '',
    audioLipSyncSensitivity: 1.5,
    audioLipSyncSmoothing: 0.45,
    audioLipSyncThreshold: 0.04,
    // 4.7 Desempenho (60 FPS padrão)
    fpsMode: '60',
    idleThrottleFps: 15,
    renderQuality: 'high',
    resolutionScale: 1,
    suspendAnimationsWhenIdle: false,
    reduceRenderWhenHidden: true,
    enableVisualEffects: true,
    // Atalhos
    globalShortcuts: {
        togglePassThrough: 'CommandOrControl+Shift+B',
        toggleMascotVisibility: 'CommandOrControl+Shift+M',
        toggleInputCapture: 'CommandOrControl+Shift+I',
        triggerNextExpression: 'CommandOrControl+Shift+E',
        triggerRandomMotion: 'CommandOrControl+Shift+R',
    },
};
const VALID_MODEL_TYPES = [
    'png',
    'jpg',
    'svg',
    'gif',
    'apng',
    'webp',
    'spritesheet',
    'sequence',
    'live2d',
];
const VALID_STATE_TYPES = [
    'Idle',
    'Blink',
    'Typing',
    'FastTyping',
    'MouseMovement',
    'MouseClick',
    'LeftClick',
    'RightClick',
    'MiddleClick',
    'Dragging',
    'Gamepad',
    'Happy',
    'Sad',
    'Sleep',
    'Dance',
    'Expression',
    'Motion',
    'CustomAnimation',
];
const VALID_LAYERS = ['body', 'leftHand', 'rightHand', 'expression', 'secondary'];
function isRecord(val) {
    return typeof val === 'object' && val !== null && !Array.isArray(val);
}
function sanitizeAppSettings(raw) {
    if (!isRecord(raw)) {
        return { ...exports.DEFAULT_APP_SETTINGS };
    }
    const pos = isRecord(raw.mascotPosition) ? raw.mascotPosition : {};
    const size = isRecord(raw.mascotSize) ? raw.mascotSize : {};
    const shortcuts = isRecord(raw.globalShortcuts) ? raw.globalShortcuts : {};
    return {
        activeCharacterId: typeof raw.activeCharacterId === 'string' && raw.activeCharacterId.trim()
            ? raw.activeCharacterId
            : null,
        lastUsedCharacterId: typeof raw.lastUsedCharacterId === 'string' && raw.lastUsedCharacterId.trim()
            ? raw.lastUsedCharacterId
            : null,
        launchOnWindowsStartup: Boolean(raw.launchOnWindowsStartup ?? exports.DEFAULT_APP_SETTINGS.launchOnWindowsStartup),
        minimizeToTray: raw.minimizeToTray !== false,
        startMinimized: Boolean(raw.startMinimized ?? false),
        closeBehavior: raw.closeBehavior === 'quit' ? 'quit' : 'minimize-to-tray',
        language: raw.language === 'en-US' ? 'en-US' : 'pt-BR',
        theme: raw.theme === 'midnight-cyan' ? 'midnight-cyan' : 'studio-dark',
        autoCheckUpdates: Boolean(raw.autoCheckUpdates ?? false),
        mascotAlwaysOnTop: raw.mascotAlwaysOnTop !== false,
        mascotOpacity: clamp(Number(raw.mascotOpacity ?? 1) || 1, 0.2, 1),
        mascotScale: clamp(Number(raw.mascotScale ?? 1) || 1, 0.25, 3),
        mascotRotationDeg: Number.isFinite(Number(raw.mascotRotationDeg))
            ? clamp(Number(raw.mascotRotationDeg), -180, 180)
            : 0,
        mascotPosition: {
            x: Number.isFinite(Number(pos.x)) ? Number(pos.x) : exports.DEFAULT_APP_SETTINGS.mascotPosition.x,
            y: Number.isFinite(Number(pos.y)) ? Number(pos.y) : exports.DEFAULT_APP_SETTINGS.mascotPosition.y,
            displayId: typeof pos.displayId === 'number' ? pos.displayId : undefined,
        },
        mascotSize: {
            width: clamp(Number(size.width ?? 320) || 320, 140, 900),
            height: clamp(Number(size.height ?? 320) || 320, 140, 900),
        },
        mascotVisible: Boolean(raw.mascotVisible ?? false),
        mascotPassThrough: Boolean(raw.mascotPassThrough ?? false),
        lockMascotPosition: Boolean(raw.lockMascotPosition ?? false),
        allowMascotDragging: raw.allowMascotDragging !== false,
        hideWhenIdle: Boolean(raw.hideWhenIdle ?? false),
        idleHideDelaySec: clamp(Number(raw.idleHideDelaySec ?? 30) || 30, 5, 3600),
        autoHideOnFullscreen: Boolean(raw.autoHideOnFullscreen ?? false),
        allowCombinedLayers: raw.allowCombinedLayers !== false,
        animationSpeedMultiplier: clamp(Number(raw.animationSpeedMultiplier ?? 1) || 1, 0.25, 3),
        motionIntensity: clamp(Number(raw.motionIntensity ?? 1) || 1, 0, 2.5),
        transitionDurationScale: clamp(Number(raw.transitionDurationScale ?? 1) || 1, 0.2, 3),
        enableSecondaryMotion: raw.enableSecondaryMotion !== false,
        autoBehaviorEnabled: Boolean(raw.autoBehaviorEnabled ?? false),
        autoRandomAnimation: raw.autoRandomAnimation !== false,
        autoRandomExpression: raw.autoRandomExpression !== false,
        autoRandomMotion: raw.autoRandomMotion !== false,
        autoBehaviorIntervalSec: clamp(Number(raw.autoBehaviorIntervalSec ?? 18) || 18, 3, 300),
        autoBehaviorChance: clamp(Number(raw.autoBehaviorChance ?? 0.55) || 0.55, 0.1, 1),
        globalInputCaptureEnabled: raw.globalInputCaptureEnabled !== false,
        keyboardSensitivity: clamp(Number(raw.keyboardSensitivity ?? 1) || 1, 0.25, 2.5),
        fastTypingThresholdCpm: clamp(Number(raw.fastTypingThresholdCpm ?? 210) || 210, 60, 600),
        keyboardReturnToIdleMs: clamp(Number(raw.keyboardReturnToIdleMs ?? 220) || 220, 50, 2000),
        specificKeyBindingsEnabled: raw.specificKeyBindingsEnabled !== false,
        mouseFollowCursor: raw.mouseFollowCursor !== false,
        mouseSensitivity: clamp(Number(raw.mouseSensitivity ?? 1) || 1, 0.2, 2.5),
        mouseHeadFollowStrength: clamp(Number(raw.mouseHeadFollowStrength ?? 1) || 1, 0, 2.5),
        mouseEyeFollowStrength: clamp(Number(raw.mouseEyeFollowStrength ?? 1) || 1, 0, 2.5),
        mouseHandFollowStrength: clamp(Number(raw.mouseHandFollowStrength ?? 1) || 1, 0, 2.5),
        mouseFastSpeedThreshold: clamp(Number(raw.mouseFastSpeedThreshold ?? 1.4) || 1.4, 0.3, 5),
        mouseReturnToIdleMs: clamp(Number(raw.mouseReturnToIdleMs ?? 260) || 260, 50, 2500),
        gamepadEnabled: raw.gamepadEnabled !== false,
        gamepadDeadzone: clamp(Number(raw.gamepadDeadzone ?? 0.18) || 0.18, 0.05, 0.5),
        gamepadSensitivity: clamp(Number(raw.gamepadSensitivity ?? 1) || 1, 0.25, 2.5),
        faceTrackingEnabled: Boolean(raw.faceTrackingEnabled ?? false),
        faceTrackingCameraId: typeof raw.faceTrackingCameraId === 'string' ? raw.faceTrackingCameraId : '',
        faceTrackingSensitivity: clamp(Number(raw.faceTrackingSensitivity ?? 1) || 1, 0.2, 3),
        faceTrackingSmoothing: clamp(Number(raw.faceTrackingSmoothing ?? 0.35) || 0.35, 0.05, 0.9),
        audioLipSyncEnabled: Boolean(raw.audioLipSyncEnabled ?? false),
        audioLipSyncDeviceId: typeof raw.audioLipSyncDeviceId === 'string' ? raw.audioLipSyncDeviceId : '',
        audioLipSyncSensitivity: clamp(Number(raw.audioLipSyncSensitivity ?? 1.5) || 1.5, 0.2, 4),
        audioLipSyncSmoothing: clamp(Number(raw.audioLipSyncSmoothing ?? 0.45) || 0.45, 0.05, 0.95),
        audioLipSyncThreshold: clamp(Number(raw.audioLipSyncThreshold ?? 0.04) || 0.04, 0.005, 0.5),
        fpsMode: raw.fpsMode === '30' || raw.fpsMode === 'auto' ? raw.fpsMode : '60',
        idleThrottleFps: clamp(Number(raw.idleThrottleFps ?? 15) || 15, 5, 30),
        renderQuality: raw.renderQuality === 'balanced' || raw.renderQuality === 'low' ? raw.renderQuality : 'high',
        resolutionScale: clamp(Number(raw.resolutionScale ?? 1) || 1, 0.5, 2),
        suspendAnimationsWhenIdle: Boolean(raw.suspendAnimationsWhenIdle ?? false),
        reduceRenderWhenHidden: raw.reduceRenderWhenHidden !== false,
        enableVisualEffects: raw.enableVisualEffects !== false,
        globalShortcuts: {
            togglePassThrough: typeof shortcuts.togglePassThrough === 'string' && shortcuts.togglePassThrough.trim()
                ? shortcuts.togglePassThrough
                : exports.DEFAULT_APP_SETTINGS.globalShortcuts.togglePassThrough,
            toggleMascotVisibility: typeof shortcuts.toggleMascotVisibility === 'string' && shortcuts.toggleMascotVisibility.trim()
                ? shortcuts.toggleMascotVisibility
                : exports.DEFAULT_APP_SETTINGS.globalShortcuts.toggleMascotVisibility,
            toggleInputCapture: typeof shortcuts.toggleInputCapture === 'string' && shortcuts.toggleInputCapture.trim()
                ? shortcuts.toggleInputCapture
                : exports.DEFAULT_APP_SETTINGS.globalShortcuts.toggleInputCapture,
            triggerNextExpression: typeof shortcuts.triggerNextExpression === 'string' && shortcuts.triggerNextExpression.trim()
                ? shortcuts.triggerNextExpression
                : exports.DEFAULT_APP_SETTINGS.globalShortcuts.triggerNextExpression,
            triggerRandomMotion: typeof shortcuts.triggerRandomMotion === 'string' && shortcuts.triggerRandomMotion.trim()
                ? shortcuts.triggerRandomMotion
                : exports.DEFAULT_APP_SETTINGS.globalShortcuts.triggerRandomMotion,
        },
    };
}
/**
 * Validates and migrates a project JSON object (supporting v1 -> v2 migration).
 * Rejects malformed payloads or suspicious paths before loading.
 */
function validateAndMigrateProject(raw) {
    if (!isRecord(raw)) {
        throw new Error('Projeto inválido: conteúdo raiz deve ser um objeto JSON.');
    }
    const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;
    if (version > types_1.PROJECT_SCHEMA_VERSION) {
        throw new Error(`Versão de esquema não suportada (v${version}). Versão máxima suportada: v${types_1.PROJECT_SCHEMA_VERSION}.`);
    }
    const migrated = { ...raw };
    if (version === 1) {
        migrated.schemaVersion = types_1.PROJECT_SCHEMA_VERSION;
        if (!migrated.author)
            migrated.author = 'Criador Local';
        if (!migrated.version)
            migrated.version = '1.0.1';
        if (Array.isArray(migrated.animations)) {
            migrated.animations = migrated.animations.map((anim) => {
                if (!isRecord(anim))
                    return anim;
                return {
                    ...anim,
                    layer: anim.layer ?? 'body',
                    proceduralMotion: anim.proceduralMotion ?? {
                        breatheAmpY: anim.stateType === 'Idle' ? 4 : 0,
                        breatheSpeed: 2.2,
                    },
                };
            });
        }
        if (!Array.isArray(migrated.inputBindings)) {
            migrated.inputBindings = [];
        }
    }
    const id = typeof migrated.id === 'string' && migrated.id.trim().length > 0 ? migrated.id.trim() : '';
    const name = typeof migrated.name === 'string' && migrated.name.trim().length > 0 ? migrated.name.trim() : '';
    if (!id || !name) {
        throw new Error('Projeto inválido: campos obrigatórios "id" e "name" ausentes.');
    }
    const modelType = migrated.modelType;
    if (!VALID_MODEL_TYPES.includes(modelType)) {
        throw new Error(`Tipo de modelo inválido: "${String(migrated.modelType)}".`);
    }
    const rawRender = isRecord(migrated.renderConfig) ? migrated.renderConfig : {};
    const renderConfig = {
        scale: typeof rawRender.scale === 'number' ? clamp(rawRender.scale, 0.1, 5) : 1,
        offsetX: typeof rawRender.offsetX === 'number' ? rawRender.offsetX : 0,
        offsetY: typeof rawRender.offsetY === 'number' ? rawRender.offsetY : 0,
        originX: typeof rawRender.originX === 'number' ? clamp(rawRender.originX, 0, 1) : 0.5,
        originY: typeof rawRender.originY === 'number' ? clamp(rawRender.originY, 0, 1) : 0.5,
        rotationDeg: typeof rawRender.rotationDeg === 'number' ? clamp(rawRender.rotationDeg, -180, 180) : 0,
        crop: isRecord(rawRender.crop)
            ? {
                x: Math.max(0, Number(rawRender.crop.x) || 0),
                y: Math.max(0, Number(rawRender.crop.y) || 0),
                width: Math.max(1, Number(rawRender.crop.width) || 1),
                height: Math.max(1, Number(rawRender.crop.height) || 1),
            }
            : null,
        opacity: typeof rawRender.opacity === 'number' ? clamp(rawRender.opacity, 0.05, 1) : 1,
        smoothing: typeof rawRender.smoothing === 'boolean' ? rawRender.smoothing : true,
        interpolationSpeed: typeof rawRender.interpolationSpeed === 'number'
            ? clamp(rawRender.interpolationSpeed, 0.01, 1)
            : 0.22,
    };
    if (!Array.isArray(migrated.assets)) {
        throw new Error('Projeto inválido: lista de assets ausente.');
    }
    const assets = migrated.assets.map((asset, idx) => {
        if (!isRecord(asset) || typeof asset.id !== 'string' || typeof asset.relativePath !== 'string') {
            throw new Error(`Asset inválido no índice ${idx}.`);
        }
        assertSafeRelativeAssetPath(asset.relativePath);
        return {
            id: asset.id,
            name: typeof asset.name === 'string' ? asset.name : asset.id,
            kind: asset.kind ?? 'sprite',
            relativePath: asset.relativePath.replace(/\\/g, '/'),
            mimeType: typeof asset.mimeType === 'string' ? asset.mimeType : 'image/png',
            width: typeof asset.width === 'number' ? asset.width : 256,
            height: typeof asset.height === 'number' ? asset.height : 256,
            sha256: typeof asset.sha256 === 'string' ? asset.sha256 : undefined,
            spritesheetConfig: isRecord(asset.spritesheetConfig)
                ? asset.spritesheetConfig
                : undefined,
        };
    });
    const animations = Array.isArray(migrated.animations)
        ? migrated.animations.map((anim, idx) => normalizeAnimationState(anim, idx))
        : [];
    const inputBindings = Array.isArray(migrated.inputBindings)
        ? migrated.inputBindings.map((binding, idx) => {
            if (!isRecord(binding)) {
                throw new Error(`Associação de entrada inválida no índice ${idx}.`);
            }
            return {
                id: typeof binding.id === 'string' ? binding.id : `bind-${idx}`,
                enabled: typeof binding.enabled === 'boolean' ? binding.enabled : true,
                eventType: binding.eventType ?? 'key_press',
                targetStateId: typeof binding.targetStateId === 'string' ? binding.targetStateId : '',
                targetLayer: VALID_LAYERS.includes(binding.targetLayer)
                    ? binding.targetLayer
                    : 'body',
                cooldownMs: typeof binding.cooldownMs === 'number' ? Math.max(0, binding.cooldownMs) : 0,
                keyGroupFilter: typeof binding.keyGroupFilter === 'string'
                    ? binding.keyGroupFilter
                    : 'any',
                gamepadButtonFilter: typeof binding.gamepadButtonFilter === 'string'
                    ? binding.gamepadButtonFilter
                    : 'any',
            };
        })
        : [];
    const now = new Date().toISOString();
    const rawBehavior = isRecord(migrated.behavior) ? migrated.behavior : null;
    const rawLive2d = isRecord(migrated.live2dConfig) ? migrated.live2dConfig : null;
    const rawMappings = rawLive2d && isRecord(rawLive2d.parameterMappings) ? rawLive2d.parameterMappings : {};
    return {
        id,
        schemaVersion: types_1.PROJECT_SCHEMA_VERSION,
        name,
        description: typeof migrated.description === 'string' ? migrated.description : '',
        author: typeof migrated.author === 'string' ? migrated.author : 'Criador Local',
        version: typeof migrated.version === 'string' ? migrated.version : '1.0.1',
        modelType,
        animationMode: migrated.animationMode === 'live2d' || migrated.animationMode === 'sprite'
            ? migrated.animationMode
            : modelType === 'live2d'
                ? 'live2d'
                : 'sprite',
        category: typeof migrated.category === 'string' && migrated.category.trim() ? migrated.category.trim() : 'Geral',
        isFavorite: Boolean(migrated.isFavorite ?? false),
        createdAt: typeof migrated.createdAt === 'string' ? migrated.createdAt : now,
        updatedAt: typeof migrated.updatedAt === 'string' ? migrated.updatedAt : now,
        previewAssetId: typeof migrated.previewAssetId === 'string' ? migrated.previewAssetId : assets[0]?.id ?? null,
        initialStateId: typeof migrated.initialStateId === 'string' ? migrated.initialStateId : null,
        favoriteAnimationIds: Array.isArray(migrated.favoriteAnimationIds)
            ? migrated.favoriteAnimationIds.filter((x) => typeof x === 'string')
            : [],
        behavior: rawBehavior
            ? {
                allowCombinedLayers: rawBehavior.allowCombinedLayers !== false,
                globalSpeed: clamp(Number(rawBehavior.globalSpeed ?? 1) || 1, 0.2, 3),
                motionIntensity: clamp(Number(rawBehavior.motionIntensity ?? 1) || 1, 0, 2.5),
                enableSecondaryMotion: rawBehavior.enableSecondaryMotion !== false,
            }
            : {
                allowCombinedLayers: true,
                globalSpeed: 1,
                motionIntensity: 1,
                enableSecondaryMotion: true,
            },
        renderConfig,
        assets,
        parts: Array.isArray(migrated.parts)
            ? migrated.parts
            : undefined,
        presets: Array.isArray(migrated.presets)
            ? migrated.presets
            : undefined,
        animations,
        inputBindings,
        live2dConfig: rawLive2d
            ? {
                entryModelJsonPath: String(rawLive2d.entryModelJsonPath ?? ''),
                fallbackToSprites: rawLive2d.fallbackToSprites !== false,
                physicsEnabled: rawLive2d.physicsEnabled !== false,
                expressions: Array.isArray(rawLive2d.expressions)
                    ? rawLive2d.expressions.filter(isRecord).map((e, i) => ({
                        id: typeof e.id === 'string' ? e.id : `exp-${i}`,
                        name: typeof e.name === 'string' ? e.name : `Expressão ${i + 1}`,
                        file: typeof e.file === 'string' ? e.file : '',
                        shortcut: typeof e.shortcut === 'string' ? e.shortcut : undefined,
                    }))
                    : [],
                motions: Array.isArray(rawLive2d.motions)
                    ? rawLive2d.motions.filter(isRecord).map((m, i) => ({
                        id: typeof m.id === 'string' ? m.id : `mot-${i}`,
                        group: typeof m.group === 'string' ? m.group : 'Idle',
                        index: typeof m.index === 'number' ? m.index : i,
                        name: typeof m.name === 'string' ? m.name : `Motion ${i + 1}`,
                        file: typeof m.file === 'string' ? m.file : '',
                        sound: typeof m.sound === 'string' ? m.sound : undefined,
                        shortcut: typeof m.shortcut === 'string' ? m.shortcut : undefined,
                    }))
                    : [],
                parameterMappings: {
                    mouseXParam: typeof rawMappings.mouseXParam === 'string'
                        ? rawMappings.mouseXParam
                        : exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS.mouseXParam,
                    mouseYParam: typeof rawMappings.mouseYParam === 'string'
                        ? rawMappings.mouseYParam
                        : exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS.mouseYParam,
                    eyeXParam: typeof rawMappings.eyeXParam === 'string'
                        ? rawMappings.eyeXParam
                        : exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS.eyeXParam,
                    eyeYParam: typeof rawMappings.eyeYParam === 'string'
                        ? rawMappings.eyeYParam
                        : exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS.eyeYParam,
                    bodyXParam: typeof rawMappings.bodyXParam === 'string'
                        ? rawMappings.bodyXParam
                        : exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS.bodyXParam,
                    typingMouthParam: typeof rawMappings.typingMouthParam === 'string'
                        ? rawMappings.typingMouthParam
                        : exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS.typingMouthParam,
                    clickBounceParam: typeof rawMappings.clickBounceParam === 'string'
                        ? rawMappings.clickBounceParam
                        : exports.DEFAULT_LIVE2D_PARAMETER_MAPPINGS.clickBounceParam,
                },
                manualParameters: isRecord(rawLive2d.manualParameters)
                    ? rawLive2d.manualParameters
                    : {},
                activeExpressionId: typeof rawLive2d.activeExpressionId === 'string' ? rawLive2d.activeExpressionId : null,
                lastValidation: rawLive2d.lastValidation,
            }
            : undefined,
    };
}
function normalizeAnimationState(raw, idx) {
    if (!isRecord(raw)) {
        throw new Error(`Estado de animação inválido no índice ${idx}.`);
    }
    const stateType = VALID_STATE_TYPES.includes(raw.stateType)
        ? raw.stateType
        : 'CustomAnimation';
    const layer = VALID_LAYERS.includes(raw.layer)
        ? raw.layer
        : 'body';
    const frames = Array.isArray(raw.frames)
        ? raw.frames
            .filter(isRecord)
            .map((f, fIdx) => ({
            id: typeof f.id === 'string' ? f.id : `frame-${idx}-${fIdx}`,
            assetId: typeof f.assetId === 'string' ? f.assetId : '',
            durationMs: typeof f.durationMs === 'number' ? Math.max(16, f.durationMs) : 120,
            cropRect: isRecord(f.cropRect)
                ? {
                    x: Math.max(0, Number(f.cropRect.x) || 0),
                    y: Math.max(0, Number(f.cropRect.y) || 0),
                    width: Math.max(1, Number(f.cropRect.width) || 1),
                    height: Math.max(1, Number(f.cropRect.height) || 1),
                }
                : undefined,
            offsetX: typeof f.offsetX === 'number' ? f.offsetX : 0,
            offsetY: typeof f.offsetY === 'number' ? f.offsetY : 0,
            rotationDeg: typeof f.rotationDeg === 'number' ? f.rotationDeg : 0,
            scaleX: typeof f.scaleX === 'number' ? f.scaleX : 1,
            scaleY: typeof f.scaleY === 'number' ? f.scaleY : 1,
        }))
        : [];
    const totalDuration = frames.reduce((acc, f) => acc + f.durationMs, 0);
    return {
        id: typeof raw.id === 'string' ? raw.id : `state-${idx}`,
        name: typeof raw.name === 'string' ? raw.name : stateType,
        stateType,
        layer,
        frames,
        durationMs: typeof raw.durationMs === 'number' && raw.durationMs > 0
            ? raw.durationMs
            : Math.max(120, totalDuration),
        speed: typeof raw.speed === 'number' ? clamp(raw.speed, 0.1, 5) : 1,
        loop: typeof raw.loop === 'boolean' ? raw.loop : stateType === 'Idle',
        priority: typeof raw.priority === 'number' ? raw.priority : defaultPriorityForState(stateType),
        shortcut: typeof raw.shortcut === 'string' && raw.shortcut.trim() ? raw.shortcut.trim() : undefined,
        activationConditions: isRecord(raw.activationConditions)
            ? raw.activationConditions
            : {},
        transitionIn: isRecord(raw.transitionIn)
            ? {
                durationMs: Math.max(0, Number(raw.transitionIn.durationMs) || 80),
                easing: raw.transitionIn.easing ??
                    'easeOut',
                interruptible: raw.transitionIn.interruptible !== false,
            }
            : { durationMs: 80, easing: 'easeOut', interruptible: true },
        transitionOut: isRecord(raw.transitionOut)
            ? {
                durationMs: Math.max(0, Number(raw.transitionOut.durationMs) || 140),
                easing: raw.transitionOut.easing ??
                    'easeInOut',
                returnToIdle: raw.transitionOut.returnToIdle !== false,
                holdMs: Math.max(0, Number(raw.transitionOut.holdMs) || 160),
            }
            : { durationMs: 140, easing: 'easeInOut', returnToIdle: true, holdMs: 160 },
        proceduralMotion: isRecord(raw.proceduralMotion)
            ? raw.proceduralMotion
            : undefined,
    };
}
function defaultPriorityForState(stateType) {
    switch (stateType) {
        case 'Idle':
        case 'Blink':
            return 10;
        case 'MouseMovement':
            return 20;
        case 'Typing':
            return 30;
        case 'FastTyping':
            return 45;
        case 'MouseClick':
        case 'LeftClick':
        case 'RightClick':
        case 'MiddleClick':
            return 55;
        case 'Gamepad':
            return 60;
        case 'Dragging':
            return 65;
        case 'Happy':
        case 'Sad':
        case 'Sleep':
        case 'Dance':
        case 'Expression':
        case 'Motion':
        case 'CustomAnimation':
            return 70;
    }
}
function assertSafeRelativeAssetPath(relPath) {
    const normalized = relPath.replace(/\\/g, '/').trim();
    if (!normalized) {
        throw new Error('Caminho de recurso vazio não é permitido.');
    }
    if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
        throw new Error(`Caminho absoluto não permitido em projeto portátil: "${relPath}".`);
    }
    const segments = normalized.split('/');
    if (segments.some((seg) => seg === '..' || seg === '.')) {
        throw new Error(`Travessia de diretório não permitida: "${relPath}".`);
    }
}
function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}
//# sourceMappingURL=schemas.js.map