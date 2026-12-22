export const PROJECT_SCHEMA_VERSION = 2;

export type AnimationMode = 'sprite' | 'live2d';

export type CharacterModelType =
  | 'png'
  | 'jpg'
  | 'svg'
  | 'gif'
  | 'apng'
  | 'webp'
  | 'spritesheet'
  | 'sequence'
  | 'live2d';

export type PartCategory =
  | 'head'
  | 'eyes'
  | 'mouth'
  | 'hair'
  | 'ears'
  | 'body'
  | 'leftArm'
  | 'rightArm'
  | 'leftHand'
  | 'rightHand'
  | 'legs'
  | 'tail'
  | 'accessory'
  | 'effect';

export interface PartMotionConfig {
  swayAmpDeg?: number;
  swaySpeed?: number;
  phaseOffset?: number;
  followCursorX?: number;
  followCursorY?: number;
  blinkHide?: boolean;
  mouthSyncScaleY?: number;
  typingBounceY?: number;
  clickBounceY?: number;
  lagFactor?: number;
}

export interface CharacterPart {
  id: string;
  name: string;
  category: PartCategory;
  assetId: string;
  parentPartId?: string | null;
  zIndex: number;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  scaleX: number;
  scaleY: number;
  rotationDeg: number;
  opacity: number;
  visible: boolean;
  motion?: PartMotionConfig;
}

export interface CharacterPreset {
  id: string;
  name: string;
  description?: string;
  activeExpressionId?: string | null;
  physicsEnabled?: boolean;
  manualParameters: Record<string, number>;
  scale?: number;
  motionIntensity?: number;
}

export type AnimationStateType =
  | 'Idle'
  | 'Blink'
  | 'Typing'
  | 'FastTyping'
  | 'MouseMovement'
  | 'MouseClick'
  | 'LeftClick'
  | 'RightClick'
  | 'MiddleClick'
  | 'Dragging'
  | 'Gamepad'
  | 'Happy'
  | 'Sad'
  | 'Sleep'
  | 'Dance'
  | 'Expression'
  | 'Motion'
  | 'CustomAnimation';

export type AnimationLayer = 'body' | 'leftHand' | 'rightHand' | 'expression' | 'secondary';

export type EasingKind = 'linear' | 'easeOut' | 'easeInOut' | 'spring';

export type InputTriggerEventType =
  | 'key_press'
  | 'fast_typing'
  | 'mouse_move'
  | 'mouse_fast_move'
  | 'mouse_left_click'
  | 'mouse_right_click'
  | 'mouse_middle_click'
  | 'drag_start'
  | 'gamepad_button'
  | 'gamepad_axis'
  | 'idle';

export type GamepadButtonId =
  | 'A'
  | 'B'
  | 'X'
  | 'Y'
  | 'LB'
  | 'RB'
  | 'LT'
  | 'RT'
  | 'Back'
  | 'Start'
  | 'LStick'
  | 'RStick'
  | 'DPadUp'
  | 'DPadDown'
  | 'DPadLeft'
  | 'DPadRight';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpritesheetGridConfig {
  columns: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  spacingX: number;
  spacingY: number;
  marginX: number;
  marginY: number;
  reverseOrder?: boolean;
  loop?: boolean;
}

export type CharacterAssetKind =
  | 'sprite'
  | 'spritesheet'
  | 'gif-frame'
  | 'apng-frame'
  | 'webp-frame'
  | 'sequence-frame'
  | 'live2d-model'
  | 'live2d-texture'
  | 'live2d-moc'
  | 'live2d-motion'
  | 'live2d-expression'
  | 'live2d-physics'
  | 'live2d-pose'
  | 'live2d-audio'
  | 'part';

export interface CharacterAsset {
  id: string;
  name: string;
  kind: CharacterAssetKind;
  relativePath: string;
  mimeType: string;
  width: number;
  height: number;
  sha256?: string;
  spritesheetConfig?: SpritesheetGridConfig;
}

export interface AnimationFrame {
  id: string;
  assetId: string;
  durationMs: number;
  cropRect?: CropRect;
  offsetX?: number;
  offsetY?: number;
  rotationDeg?: number;
  scaleX?: number;
  scaleY?: number;
}

export interface ActivationConditions {
  minTypingCpm?: number;
  mouseButton?: 'left' | 'right' | 'middle' | 'any';
  minMouseSpeed?: number;
  keyGroup?: 'any' | 'left' | 'right' | 'space' | 'alpha' | 'modifier' | 'nav';
  gamepadButton?: GamepadButtonId | 'any';
  followCursor?: boolean;
  cursorTrackStrength?: number;
}

export interface TransitionInConfig {
  durationMs: number;
  easing: EasingKind;
  interruptible: boolean;
}

export interface TransitionOutConfig {
  durationMs: number;
  easing: EasingKind;
  returnToIdle: boolean;
  holdMs: number;
}

export interface ProceduralMotionConfig {
  breatheAmpY?: number;
  breatheSpeed?: number;
  headTiltDeg?: number;
  blinkIntervalMs?: number;
  bounceOnTrigger?: number;
  cursorFollowX?: number;
  cursorFollowY?: number;
}

export interface AnimationStateDefinition {
  id: string;
  name: string;
  stateType: AnimationStateType;
  layer: AnimationLayer;
  frames: AnimationFrame[];
  durationMs: number;
  speed: number;
  loop: boolean;
  priority: number;
  shortcut?: string;
  activationConditions: ActivationConditions;
  transitionIn: TransitionInConfig;
  transitionOut: TransitionOutConfig;
  proceduralMotion?: ProceduralMotionConfig;
}

export interface InputBinding {
  id: string;
  enabled: boolean;
  eventType: InputTriggerEventType;
  targetStateId: string;
  targetLayer: AnimationLayer;
  cooldownMs: number;
  keyGroupFilter?: 'any' | 'left' | 'right' | 'alpha' | 'modifier' | 'space' | 'nav';
  gamepadButtonFilter?: GamepadButtonId | 'any';
}

export interface RenderConfig {
  scale: number;
  offsetX: number;
  offsetY: number;
  originX: number;
  originY: number;
  rotationDeg?: number;
  crop: CropRect | null;
  opacity: number;
  smoothing: boolean;
  interpolationSpeed: number;
}

export interface CharacterBehaviorConfig {
  allowCombinedLayers: boolean;
  globalSpeed: number;
  motionIntensity: number;
  enableSecondaryMotion: boolean;
}

export interface Live2DExpressionRef {
  id: string;
  name: string;
  file: string;
  shortcut?: string;
}

export interface Live2DMotionRef {
  id: string;
  group: string;
  index: number;
  name: string;
  file: string;
  sound?: string;
  shortcut?: string;
}

export interface Live2DParameterMapping {
  mouseXParam: string;
  mouseYParam: string;
  eyeXParam: string;
  eyeYParam: string;
  bodyXParam: string;
  typingMouthParam: string;
  clickBounceParam: string;
}

export interface Live2DValidationResult {
  valid: boolean;
  sdkDetected: boolean;
  sdkStatus: 'ready' | 'sdk-missing' | 'invalid-model';
  modelName: string;
  mocFile: string | null;
  textures: string[];
  physicsFile: string | null;
  poseFile: string | null;
  expressions: Array<{ name: string; file: string }>;
  motions: Array<{ group: string; index: number; name: string; file: string; sound?: string }>;
  audioFiles: string[];
  motionsCount: number;
  expressionsCount: number;
  missingFiles: string[];
  errors: string[];
  warnings: string[];
}

export interface Live2DConfig {
  entryModelJsonPath: string;
  fallbackToSprites: boolean;
  physicsEnabled: boolean;
  expressions: Live2DExpressionRef[];
  motions: Live2DMotionRef[];
  parameterMappings: Live2DParameterMapping;
  manualParameters: Record<string, number>;
  activeExpressionId?: string | null;
  lastValidation?: Live2DValidationResult;
}

export interface CharacterProject {
  id: string;
  schemaVersion: number;
  name: string;
  description: string;
  author: string;
  version: string;
  modelType: CharacterModelType;
  animationMode?: AnimationMode;
  category?: string;
  isFavorite?: boolean;
  createdAt: string;
  updatedAt: string;
  previewAssetId: string | null;
  initialStateId?: string | null;
  favoriteAnimationIds?: string[];
  behavior?: CharacterBehaviorConfig;
  renderConfig: RenderConfig;
  assets: CharacterAsset[];
  parts?: CharacterPart[];
  presets?: CharacterPreset[];
  animations: AnimationStateDefinition[];
  inputBindings: InputBinding[];
  live2dConfig?: Live2DConfig;
}

export interface CharacterSummary {
  id: string;
  name: string;
  description: string;
  modelType: CharacterModelType;
  animationMode: AnimationMode;
  category: string;
  isFavorite: boolean;
  animationsCount: number;
  createdAt: string;
  updatedAt: string;
  previewDataUrl?: string | null;
  isDemo?: boolean;
}

export type FpsMode = '30' | '60' | 'auto';
export type AppLanguage = 'pt-BR' | 'en-US';
export type AppTheme = 'studio-dark' | 'midnight-cyan';
export type CloseBehavior = 'minimize-to-tray' | 'quit';
export type RenderQuality = 'high' | 'balanced' | 'low';

export interface AppSettings {
  activeCharacterId: string | null;
  lastUsedCharacterId: string | null;
  // 4.1 Aplicativo e sistema
  launchOnWindowsStartup: boolean;
  minimizeToTray: boolean;
  startMinimized: boolean;
  closeBehavior: CloseBehavior;
  language: AppLanguage;
  theme: AppTheme;
  autoCheckUpdates: boolean;
  // 4.2 Janela do mascote
  mascotAlwaysOnTop: boolean;
  mascotOpacity: number;
  mascotScale: number;
  mascotRotationDeg: number;
  mascotPosition: {
    x: number;
    y: number;
    displayId?: number;
  };
  mascotSize: {
    width: number;
    height: number;
  };
  mascotVisible: boolean;
  mascotPassThrough: boolean;
  lockMascotPosition: boolean;
  allowMascotDragging: boolean;
  hideWhenIdle: boolean;
  idleHideDelaySec: number;
  autoHideOnFullscreen: boolean;
  // 4.4 Comportamento global
  allowCombinedLayers: boolean;
  animationSpeedMultiplier: number;
  motionIntensity: number;
  transitionDurationScale: number;
  enableSecondaryMotion: boolean;
  // Comportamento automático (vlaina-inspired)
  autoBehaviorEnabled: boolean;
  autoRandomAnimation: boolean;
  autoRandomExpression: boolean;
  autoRandomMotion: boolean;
  autoBehaviorIntervalSec: number;
  autoBehaviorChance: number;
  // 4.5 Teclado
  globalInputCaptureEnabled: boolean;
  keyboardSensitivity: number;
  fastTypingThresholdCpm: number;
  keyboardReturnToIdleMs: number;
  specificKeyBindingsEnabled: boolean;
  // 4.6 Mouse
  mouseFollowCursor: boolean;
  mouseSensitivity: number;
  mouseHeadFollowStrength: number;
  mouseEyeFollowStrength: number;
  mouseHandFollowStrength: number;
  mouseFastSpeedThreshold: number;
  mouseReturnToIdleMs: number;
  // Gamepad
  gamepadEnabled: boolean;
  gamepadDeadzone: number;
  gamepadSensitivity: number;
  // Face Tracking & Audio Lip Sync (100% local)
  faceTrackingEnabled: boolean;
  faceTrackingCameraId: string;
  faceTrackingSensitivity: number;
  faceTrackingSmoothing: number;
  audioLipSyncEnabled: boolean;
  audioLipSyncDeviceId: string;
  audioLipSyncSensitivity: number;
  audioLipSyncSmoothing: number;
  audioLipSyncThreshold: number;
  // 4.7 Desempenho
  fpsMode: FpsMode;
  idleThrottleFps: number;
  renderQuality: RenderQuality;
  resolutionScale: number;
  suspendAnimationsWhenIdle: boolean;
  reduceRenderWhenHidden: boolean;
  enableVisualEffects: boolean;
  // Atalhos globais
  globalShortcuts: {
    togglePassThrough: string;
    showMascotContextMenu: string;
    toggleMascotVisibility: string;
    toggleInputCapture: string;
    triggerNextExpression: string;
    triggerRandomMotion: string;
  };
}

export interface SettingsLoadResult {
  settings: AppSettings;
  corrupted: boolean;
  warning: string | null;
}

export interface AppSystemInfo {
  version: string;
  platform: string;
  arch: string;
  isPackaged: boolean;
  userDataDir: string;
  charactersDir: string;
  dbFilePath: string;
  sdkDir: string;
  updateCheckNote: string;
}

/**
 * Privacy-safe input signal emitted by the input module.
 * Never includes character codes, key names, passwords, or text buffers.
 */
export type SafeInputSignal =
  | {
      kind: 'key_down' | 'key_up';
      handHint: 'left' | 'right';
      keyGroup: 'alpha' | 'modifier' | 'space' | 'nav';
      timestamp: number;
    }
  | {
      kind: 'mouse_move' | 'drag_move';
      nx: number;
      ny: number;
      speed: number;
      timestamp: number;
    }
  | {
      kind: 'mouse_down' | 'mouse_up';
      button: 'left' | 'right' | 'middle';
      timestamp: number;
    }
  | {
      kind: 'gamepad_button';
      button: GamepadButtonId;
      pressed: boolean;
      timestamp: number;
    }
  | {
      kind: 'gamepad_axis';
      lx: number;
      ly: number;
      rx: number;
      ry: number;
      timestamp: number;
    };

export interface InputTelemetrySnapshot {
  captureEnabled: boolean;
  hookBackend: 'uiohook-napi' | 'unavailable' | 'disabled';
  hookRunning: boolean;
  lastError: string | null;
  typingCpm: number;
  isFastTyping: boolean;
  lastSignalKind: string | null;
  lastSignalAt: number | null;
}

export interface GamepadDeviceInfo {
  index: number;
  id: string;
  buttonsCount: number;
  axesCount: number;
}

export interface GamepadTelemetrySnapshot {
  enabled: boolean;
  connected: boolean;
  gamepads: GamepadDeviceInfo[];
  lastButton: GamepadButtonId | null;
  lastInputAt: number | null;
}

export interface Live2DBundleData {
  modelJson: Record<string, unknown>;
  mocBase64: string;
  textures: Array<{ relativePath: string; dataUrl: string }>;
  physicsJson: Record<string, unknown> | null;
  expressions: Array<{ id: string; name: string; json: Record<string, unknown> }>;
  motions: Array<{ id: string; group: string; name: string; json: Record<string, unknown>; soundDataUrl?: string | null }>;
  coreScriptSource: string | null;
}

export interface Live2DActionTrigger {
  characterId: string;
  actionType: 'expression' | 'motion' | 'state';
  targetId: string;
  label: string;
}

export interface InspectImportPathResult {
  detectedKind:
    | 'png'
    | 'jpg'
    | 'svg'
    | 'gif'
    | 'apng'
    | 'webp'
    | 'spritesheet'
    | 'sequence'
    | 'live2d'
    | 'package'
    | 'unknown';
  primaryPath: string;
  filePaths: string[];
  suggestedName: string;
  summary: string;
  width?: number;
  height?: number;
  isDirectory: boolean;
  previewDataUrl?: string;
}

export interface ImportPngRequest {
  name: string;
  description?: string;
  filePath: string;
  renderConfig?: Partial<RenderConfig>;
}

export interface ImportGifRequest {
  name: string;
  description?: string;
  filePath: string;
}

export interface DecodedAnimatedFramePayload {
  pngBase64: string;
  durationMs: number;
  width: number;
  height: number;
}

export interface ImportAnimatedFramesRequest {
  name: string;
  description?: string;
  format: 'apng' | 'webp';
  frames: DecodedAnimatedFramePayload[];
  loop?: boolean;
}

export interface ImportSpritesheetRequest {
  name: string;
  description?: string;
  filePath: string;
  grid: SpritesheetGridConfig;
  frameDurationMs: number;
  selectedFrameIndices?: number[];
}

export interface ImportSequenceRequest {
  name: string;
  description?: string;
  filePaths: string[];
  frameDurationMs: number;
  frameDurations?: number[];
}

export interface ImportLive2DRequest {
  name: string;
  description?: string;
  modelJsonPath: string;
  fallbackSpritePath?: string;
}

export interface PackageImportResult {
  project: CharacterProject;
  warnings: string[];
  verifiedFiles: number;
}

export interface PackageManifest {
  format: 'bongocat-studio-package';
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  characterId: string;
  characterName: string;
  checksums: Record<string, string>;
}
