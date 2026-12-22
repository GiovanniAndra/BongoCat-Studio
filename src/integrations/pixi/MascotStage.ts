import 'pixi.js/unsafe-eval';
import { Application, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { AnimationStateMachine, EvaluatedPose } from '../../core/animation-engine';
import { FaceTrackingSample, InputProcessor } from '../../core/input-engine';
import {
  Live2DCubismRenderer,
  Live2DRuntimeParameter,
} from '../live2d/Live2DCubismRenderer';
import { resolveAnimationRenderPlan } from './render-policy';
import type {
  AnimationFrame,
  AnimationLayer,
  AppSettings,
  CharacterPart,
  CharacterProject,
  CropRect,
  FpsMode,
  Live2DBundleData,
  RenderQuality,
  SafeInputSignal,
} from '../../shared/types';

export interface MascotStageOptions {
  container: HTMLElement;
  transparent?: boolean;
  fpsMode?: FpsMode;
  idleThrottleFps?: number;
  globalOpacity?: number;
  globalScale?: number;
  onPoseEvaluated?: (pose: EvaluatedPose) => void;
  onLive2DStatusChanged?: (active: boolean) => void;
}

const LAYER_RENDER_ORDER: AnimationLayer[] = [
  'body',
  'secondary',
  'leftHand',
  'rightHand',
  'expression',
];

const LAYER_PRIORITY_VISUAL: AnimationLayer[] = [
  'expression',
  'rightHand',
  'leftHand',
  'secondary',
  'body',
];

async function loadTextureFromDataUrl(dataUrl: string): Promise<Texture> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  return Texture.from(img);
}

export class MascotStage {
  private container: HTMLElement;
  private app: Application | null = null;
  private live2dRenderer: Live2DCubismRenderer | null = null;
  private live2dActive = false;

  private rootContainer = new Container();
  private partsContainer = new Container();
  private partSprites = new Map<string, Sprite>();
  private onionSkinSprite = new Sprite();
  private layerSprites = new Map<AnimationLayer, Sprite>();
  private baseTextures = new Map<string, Texture>();
  private subTextureCache = new Map<string, Texture>();
  private bodyAssetIds = new Set<string>();
  private project: CharacterProject | null = null;
  private fullFrameSequence = false;
  private stateMachine = new AnimationStateMachine();
  private inputProcessor = new InputProcessor();

  private fpsMode: FpsMode = '60';
  private idleThrottleFps = 15;
  private renderQuality: RenderQuality = 'high';
  private resolutionScale = 1;
  private suspendAnimationsWhenIdle = false;
  private reduceRenderWhenHidden = true;
  private enableVisualEffects = true;
  private globalOpacity = 1;
  private globalScale = 1;
  private globalRotationDeg = 0;
  private previewZoom = 1;
  private previewPanX = 0;
  private previewPanY = 0;
  private onionSkinEnabled = false;
  private paused = false;
  private manualStateId: string | null = null;
  private manualFrameIndex: number | null = null;
  private onPoseEvaluated?: (pose: EvaluatedPose) => void;
  private onLive2DStatusChanged?: (active: boolean) => void;

  // Real-time Audio Lip Sync & Face Tracking state
  private audioMouthOpen = 0;
  private faceSample: FaceTrackingSample | null = null;
  private typingPulse = 0;
  private clickPulse = 0;
  private elapsedSec = 0;

  // Auto-behavior state
  private autoBehaviorEnabled = false;
  private autoRandomAnimation = true;
  private autoRandomExpression = true;
  private autoRandomMotion = true;
  private autoBehaviorIntervalMs = 18000;
  private autoBehaviorChance = 0.55;
  private lastAutoBehaviorAt = Date.now();

  private currentX = 0;
  private currentY = 0;
  private currentRot = 0;
  private currentScaleX = 1;
  private currentScaleY = 1;
  private loadGeneration = 0;
  private destroyed = false;
  private initPromise: Promise<void> | null = null;
  private firstCharacterFrameLogged = false;

  constructor(options: MascotStageOptions) {
    this.container = options.container;
    this.fpsMode = options.fpsMode ?? '60';
    this.idleThrottleFps = options.idleThrottleFps ?? 15;
    this.globalOpacity = options.globalOpacity ?? 1;
    this.globalScale = options.globalScale ?? 1;
    this.onPoseEvaluated = options.onPoseEvaluated;
    this.onLive2DStatusChanged = options.onLive2DStatusChanged;
  }

  public init(): Promise<void> {
    if (this.destroyed) {
      return Promise.reject(new Error('Cannot initialize a destroyed mascot renderer.'));
    }
    if (!this.initPromise) {
      this.initPromise = this.initialize();
    }
    return this.initPromise;
  }

  private async initialize(): Promise<void> {
    console.info('[overlay] Pixi renderer initialization started', {
      width: this.container.clientWidth,
      height: this.container.clientHeight,
      devicePixelRatio: window.devicePixelRatio || 1,
    });
    const app = new Application();
    await app.init({
      resizeTo: this.container,
      backgroundAlpha: 0,
      antialias: this.renderQuality !== 'low',
      autoDensity: true,
      resolution: (window.devicePixelRatio || 1) * this.resolutionScale,
      powerPreference: this.renderQuality === 'low' ? 'low-power' : 'high-performance',
      preference: 'webgl',
    });

    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    this.app = app;
    app.canvas.style.display = 'block';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    app.canvas.style.position = 'absolute';
    app.canvas.style.inset = '0';
    app.canvas.style.pointerEvents = 'none';
    this.container.appendChild(app.canvas);
    console.info('[overlay] Pixi canvas attached', {
      width: app.canvas.width,
      height: app.canvas.height,
      clientWidth: app.canvas.clientWidth,
      clientHeight: app.canvas.clientHeight,
    });
    app.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      console.error('[overlay] WebGL context lost');
    });
    app.canvas.addEventListener('webglcontextrestored', () => {
      console.info('[overlay] WebGL context restored');
      app.ticker.start();
    });

    this.live2dRenderer = new Live2DCubismRenderer(this.container);

    this.onionSkinSprite.visible = false;
    this.onionSkinSprite.alpha = 0.28;
    this.rootContainer.addChild(this.onionSkinSprite);

    for (const layer of LAYER_RENDER_ORDER) {
      const sp = new Sprite();
      sp.visible = false;
      this.layerSprites.set(layer, sp);
      this.rootContainer.addChild(sp);
    }

    this.partsContainer.visible = false;
    this.rootContainer.addChild(this.partsContainer);
    app.stage.addChild(this.rootContainer);

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.applyFpsCap(true);
    app.ticker.add(this.handleTick);
    console.info('[overlay] Pixi renderer initialized', {
      canvasWidth: app.canvas.width,
      canvasHeight: app.canvas.height,
      renderer: app.renderer.constructor.name,
    });
  }

  public async loadProject(
    project: CharacterProject,
    assetResolver: (characterId: string, relativePath: string) => Promise<string | null>,
    live2dBundleResolver?: (characterId: string) => Promise<Live2DBundleData | null>
  ): Promise<void> {
    const gen = ++this.loadGeneration;
    if (this.live2dActive) {
      this.onLive2DStatusChanged?.(false);
    }
    this.live2dActive = false;
    this.live2dRenderer?.unloadModel();
    this.live2dRenderer?.setVisible(false);
    if (this.app) {
      this.app.canvas.style.display = 'block';
    }
    this.hideProjectSprites();
    this.clearPartSprites();
    this.clearTextures();
    this.project = project;
    const renderPlan = resolveAnimationRenderPlan(
      project.modelType,
      Boolean(project.parts?.length),
      project.animations
    );
    this.fullFrameSequence = renderPlan.fullFrameSequence;
    this.firstCharacterFrameLogged = false;
    this.stateMachine.setStates(renderPlan.states, project.initialStateId);
    console.info('[overlay] Loading character project', {
      characterId: project.id,
      modelType: project.modelType,
      fullFrameSequence: this.fullFrameSequence,
      animationCount: project.animations.length,
      partCount: project.parts?.length ?? 0,
    });

    if (project.behavior) {
      this.stateMachine.setTuning({
        allowCombinedLayers: project.behavior.allowCombinedLayers,
        animationSpeedMultiplier: project.behavior.globalSpeed,
        motionIntensity: project.behavior.motionIntensity,
        enableSecondaryMotion: project.behavior.enableSecondaryMotion,
      });
    }

    this.bodyAssetIds.clear();
    for (const anim of project.animations) {
      if (anim.layer === 'body') {
        for (const f of anim.frames) {
          this.bodyAssetIds.add(f.assetId);
        }
      }
    }

    for (const asset of project.assets) {
      if (
        asset.kind === 'live2d-moc' ||
        asset.kind === 'live2d-motion' ||
        asset.kind === 'live2d-expression' ||
        asset.kind === 'live2d-physics' ||
        asset.kind === 'live2d-pose' ||
        asset.kind === 'live2d-audio' ||
        asset.kind === 'live2d-model'
      ) {
        continue;
      }
      const dataUrl = await assetResolver(project.id, asset.relativePath);
      if (gen !== this.loadGeneration || this.destroyed) return;
      if (dataUrl) {
        try {
          const tex = await loadTextureFromDataUrl(dataUrl);
          if (gen !== this.loadGeneration || this.destroyed) {
            tex.destroy(true);
            return;
          }
          this.baseTextures.set(asset.id, tex);
        } catch {
          console.error(
            `[overlay] Failed to decode asset "${asset.name}" (${asset.relativePath})`
          );
        }
      } else {
        console.error(
          `[overlay] Asset resolver returned no data for "${asset.name}" (${asset.relativePath})`
        );
      }
    }
    console.info('[overlay] Character assets loaded', {
      characterId: project.id,
      assetCount: project.assets.length,
      textureCount: this.baseTextures.size,
    });

    if (project.parts && project.parts.length > 0) {
      const sorted = [...project.parts].sort((a, b) => a.zIndex - b.zIndex);
      for (const part of sorted) {
        const sp = new Sprite();
        const tex = this.baseTextures.get(part.assetId);
        if (tex) sp.texture = tex;
        sp.anchor.set(part.anchorX, part.anchorY);
        sp.visible = part.visible;
        this.partSprites.set(part.id, sp);
        this.partsContainer.addChild(sp);
      }
    } else {
      const firstAsset = project.assets.find((a) => this.baseTextures.has(a.id));
      const bodySprite = this.layerSprites.get('body');
      if (firstAsset && bodySprite) {
        const tex = this.baseTextures.get(firstAsset.id);
        if (tex) {
          bodySprite.texture = this.resolveSubTexture(
            firstAsset.id,
            tex,
            project.renderConfig.crop ?? undefined
          );
          bodySprite.visible = true;
        }
      }
    }

    const wantsLive2D =
      project.modelType === 'live2d' && (project.animationMode ?? 'live2d') === 'live2d';
    if (wantsLive2D && this.live2dRenderer && live2dBundleResolver) {
      try {
        const bundle = await live2dBundleResolver(project.id);
        if (gen !== this.loadGeneration || this.destroyed) return;
        if (bundle && (await this.live2dRenderer.loadBundle(bundle))) {
          if (gen !== this.loadGeneration || this.destroyed) return;
          this.live2dActive = true;
          this.live2dRenderer.setVisible(true);
          this.syncLive2DConfig();
          if (project.live2dConfig?.activeExpressionId) {
            this.live2dRenderer.setExpression(project.live2dConfig.activeExpressionId);
          }
          if (this.app) {
            this.app.canvas.style.display = 'none';
          }
          this.onLive2DStatusChanged?.(true);
          console.info('[overlay] Live2D model renderer active', { characterId: project.id });
          return;
        }
      } catch {
        console.error(
          `[overlay] Live2D renderer failed for "${project.name}"; using the project's sprite assets`
        );
      }
    }

    this.live2dActive = false;
    this.live2dRenderer?.unloadModel();
    this.live2dRenderer?.setVisible(false);
    if (this.app) {
      this.app.canvas.style.display = 'block';
    }
    this.onLive2DStatusChanged?.(false);
    console.info('[overlay] Sprite renderer active', {
      characterId: project.id,
      frameCount: project.animations.reduce((count, state) => count + state.frames.length, 0),
    });
    const hasRenderablePart = (project.parts ?? []).some(
      (part) => part.visible && this.baseTextures.has(part.assetId)
    );
    const hasRenderableFrame = project.animations.some((state) =>
      state.frames.some((frame) => this.baseTextures.has(frame.assetId))
    );
    if (!hasRenderablePart && !hasRenderableFrame) {
      throw new Error('O personagem não possui sprites carregados para exibição no overlay.');
    }
  }

  public clearProject(): void {
    this.loadGeneration++;
    this.project = null;
    this.fullFrameSequence = false;
    this.bodyAssetIds.clear();
    this.stateMachine.setStates([]);
    this.hideProjectSprites();
    this.clearPartSprites();
    this.clearTextures();
    if (this.live2dActive) {
      this.onLive2DStatusChanged?.(false);
    }
    this.live2dActive = false;
    this.live2dRenderer?.unloadModel();
    this.live2dRenderer?.setVisible(false);
    if (this.app) {
      this.app.canvas.style.display = 'block';
    }
    console.info('[overlay] Character cleared');
  }

  public renderInitialFrame(): void {
    if (!this.app || !this.project) return;
    this.handleTick();
    if (!this.live2dActive) {
      this.app.renderer.render(this.app.stage);
    }
    this.logFirstCharacterFrame();
  }

  public isLive2DRendererActive(): boolean {
    return this.live2dActive;
  }

  public getLive2DParameters(): Live2DRuntimeParameter[] {
    return this.live2dRenderer?.getParameters() ?? [];
  }

  public triggerExpression(expressionId: string | null): boolean {
    if (this.live2dActive && this.live2dRenderer) {
      return this.live2dRenderer.setExpression(expressionId);
    }
    if (expressionId) {
      return this.stateMachine.triggerStateById(expressionId, Date.now());
    }
    return false;
  }

  public triggerMotion(motionId: string): boolean {
    if (this.live2dActive && this.live2dRenderer) {
      return this.live2dRenderer.playMotion(motionId);
    }
    return this.stateMachine.triggerStateById(motionId, Date.now());
  }

  public getCurrentFps(): number {
    return Math.round(this.app?.ticker.FPS ?? 0);
  }

  public setAudioMouthOpen(level: number): void {
    this.audioMouthOpen = Math.max(0, Math.min(1, level));
    this.live2dRenderer?.setAudioMouthOpen(this.audioMouthOpen);
  }

  public setFaceTrackingSample(sample: FaceTrackingSample | null): void {
    this.faceSample = sample;
    this.live2dRenderer?.setFaceTrackingSample(sample);
  }

  public setPreviewTransform(zoom: number, panX: number, panY: number): void {
    this.previewZoom = Math.max(0.4, Math.min(3, zoom));
    this.previewPanX = panX;
    this.previewPanY = panY;
    this.syncLive2DConfig();
  }

  public setOnionSkin(enabled: boolean): void {
    this.onionSkinEnabled = enabled;
  }

  public applyAppSettings(settings: AppSettings): void {
    this.fpsMode = settings.fpsMode;
    this.idleThrottleFps = settings.idleThrottleFps;
    this.renderQuality = settings.renderQuality;
    this.resolutionScale = settings.resolutionScale;
    this.suspendAnimationsWhenIdle = settings.suspendAnimationsWhenIdle;
    this.reduceRenderWhenHidden = settings.reduceRenderWhenHidden;
    this.enableVisualEffects = settings.enableVisualEffects;
    this.globalOpacity = settings.mascotOpacity;
    this.globalScale = settings.mascotScale;
    this.globalRotationDeg = settings.mascotRotationDeg ?? 0;

    this.autoBehaviorEnabled = settings.autoBehaviorEnabled;
    this.autoRandomAnimation = settings.autoRandomAnimation;
    this.autoRandomExpression = settings.autoRandomExpression;
    this.autoRandomMotion = settings.autoRandomMotion;
    this.autoBehaviorIntervalMs = Math.max(3000, (settings.autoBehaviorIntervalSec ?? 18) * 1000);
    this.autoBehaviorChance = settings.autoBehaviorChance ?? 0.55;

    this.inputProcessor.configure({
      fastTypingThresholdCpm: settings.fastTypingThresholdCpm,
      fastMouseSpeedThreshold: settings.mouseFastSpeedThreshold,
      keyboardSensitivity: settings.keyboardSensitivity,
      mouseSensitivity: settings.mouseSensitivity,
      gamepadSensitivity: settings.gamepadSensitivity,
      specificKeyBindingsEnabled: settings.specificKeyBindingsEnabled,
    });

    this.stateMachine.setTuning({
      allowCombinedLayers:
        this.project?.behavior?.allowCombinedLayers ?? settings.allowCombinedLayers,
      animationSpeedMultiplier:
        (this.project?.behavior?.globalSpeed ?? 1) * settings.animationSpeedMultiplier,
      motionIntensity:
        (this.project?.behavior?.motionIntensity ?? 1) * settings.motionIntensity,
      transitionDurationScale: settings.transitionDurationScale,
      enableSecondaryMotion:
        (this.project?.behavior?.enableSecondaryMotion ?? true) &&
        settings.enableSecondaryMotion,
      keyboardReturnToIdleMs: settings.keyboardReturnToIdleMs,
      mouseReturnToIdleMs: settings.mouseReturnToIdleMs,
      mouseFollowCursor: settings.mouseFollowCursor,
      mouseHeadFollowStrength: settings.mouseHeadFollowStrength,
      mouseEyeFollowStrength: settings.mouseEyeFollowStrength,
      mouseHandFollowStrength: settings.mouseHandFollowStrength,
    });

    this.syncLive2DConfig();

    if (this.app) {
      this.app.renderer.resolution = (window.devicePixelRatio || 1) * this.resolutionScale;
    }
    this.applyFpsCap(true);
  }

  public handleInputSignal(signal: SafeInputSignal): void {
    if (!this.project) return;
    if (this.app && !this.app.ticker.started) {
      this.app.ticker.start();
    }

    if (signal.kind === 'key_down') {
      this.typingPulse = 1;
    } else if (signal.kind === 'mouse_down' || (signal.kind === 'gamepad_button' && signal.pressed)) {
      this.clickPulse = 1;
    }

    if (this.live2dActive && this.live2dRenderer) {
      if (signal.kind === 'mouse_move' || signal.kind === 'drag_move') {
        this.live2dRenderer.setCursorTarget(signal.nx, signal.ny);
      } else if (signal.kind === 'gamepad_axis') {
        this.live2dRenderer.setCursorTarget(signal.lx, signal.ly);
      } else if (signal.kind === 'key_down') {
        this.live2dRenderer.pulseTyping();
      } else if (signal.kind === 'mouse_down' || (signal.kind === 'gamepad_button' && signal.pressed)) {
        this.live2dRenderer.pulseClick();
      }
    }

    const triggers = this.inputProcessor.processSignal(signal, this.project.inputBindings);
    for (const trig of triggers) {
      if (trig.cursorNx !== undefined && trig.cursorNy !== undefined) {
        this.stateMachine.setCursorTarget(trig.cursorNx, trig.cursorNy);
      }
      this.stateMachine.triggerStateById(trig.targetStateId, signal.timestamp, {
        speedMultiplier: trig.speedMultiplier,
        layerOverride: this.fullFrameSequence ? 'body' : trig.targetLayer,
      });
    }
  }

  public triggerState(stateId: string): void {
    this.stateMachine.triggerStateById(stateId, Date.now());
  }

  public setManualPreview(stateId: string | null, frameIndex: number | null, paused: boolean): void {
    this.manualStateId = stateId;
    this.manualFrameIndex = frameIndex;
    this.paused = paused;
    if (stateId) {
      this.stateMachine.triggerStateById(stateId, Date.now());
    }
  }

  public updateDisplaySettings(opts: {
    fpsMode?: FpsMode;
    idleThrottleFps?: number;
    globalOpacity?: number;
    globalScale?: number;
    globalRotationDeg?: number;
  }): void {
    if (opts.fpsMode) this.fpsMode = opts.fpsMode;
    if (typeof opts.idleThrottleFps === 'number') this.idleThrottleFps = opts.idleThrottleFps;
    if (typeof opts.globalOpacity === 'number') this.globalOpacity = opts.globalOpacity;
    if (typeof opts.globalScale === 'number') this.globalScale = opts.globalScale;
    if (typeof opts.globalRotationDeg === 'number') this.globalRotationDeg = opts.globalRotationDeg;
    this.syncLive2DConfig();
    this.applyFpsCap(true);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.app) {
      this.app.ticker.remove(this.handleTick);
      this.app.destroy(true);
      this.app = null;
    }
    this.live2dRenderer?.destroy();
    this.live2dRenderer = null;
    this.clearPartSprites();
    this.clearTextures();
  }

  private syncLive2DConfig(): void {
    if (!this.live2dRenderer || !this.project) return;
    const rc = this.project.renderConfig;
    this.live2dRenderer.setConfig({
      scale: rc.scale * this.globalScale * this.previewZoom,
      rotationDeg: (rc.rotationDeg ?? 0) + this.globalRotationDeg,
      opacity: Math.max(0.05, Math.min(1, rc.opacity * this.globalOpacity)),
      offsetX: rc.offsetX + this.previewPanX,
      offsetY: rc.offsetY + this.previewPanY,
      physicsEnabled: this.project.live2dConfig?.physicsEnabled ?? true,
      mappings: this.project.live2dConfig?.parameterMappings,
      manualParameters: this.project.live2dConfig?.manualParameters,
    });
  }

  private handleVisibilityChange = (): void => {
    if (!this.app || !this.reduceRenderWhenHidden) return;
    if (document.hidden) {
      this.app.ticker.stop();
    } else if (!this.app.ticker.started) {
      this.app.ticker.start();
    }
  };

  private clearPartSprites(): void {
    for (const sp of this.partSprites.values()) {
      sp.destroy();
    }
    this.partSprites.clear();
    this.partsContainer.removeChildren();
  }

  private hideProjectSprites(): void {
    this.onionSkinSprite.visible = false;
    this.onionSkinSprite.texture = Texture.EMPTY;
    this.partsContainer.visible = false;
    for (const sprite of this.layerSprites.values()) {
      sprite.visible = false;
      sprite.texture = Texture.EMPTY;
    }
  }

  private clearTextures(): void {
    for (const tex of this.subTextureCache.values()) {
      tex.destroy(false);
    }
    this.subTextureCache.clear();
    for (const tex of this.baseTextures.values()) {
      tex.destroy(true);
    }
    this.baseTextures.clear();
  }

  private resolveSubTexture(assetId: string, baseTex: Texture, crop?: CropRect): Texture {
    if (!crop) return baseTex;
    const key = `${assetId}:${crop.x},${crop.y},${crop.width},${crop.height}`;
    const existing = this.subTextureCache.get(key);
    if (existing) return existing;

    const safeX = Math.max(0, Math.min(baseTex.width - 1, crop.x));
    const safeY = Math.max(0, Math.min(baseTex.height - 1, crop.y));
    const safeW = Math.max(1, Math.min(baseTex.width - safeX, crop.width));
    const safeH = Math.max(1, Math.min(baseTex.height - safeY, crop.height));
    const sub = new Texture({
      source: baseTex.source,
      frame: new Rectangle(safeX, safeY, safeW, safeH),
    });
    this.subTextureCache.set(key, sub);
    return sub;
  }

  private applyFpsCap(isIdleOnly: boolean): void {
    if (!this.app) return;
    if (this.fpsMode === '30') {
      this.app.ticker.maxFPS = 30;
    } else if (this.fpsMode === '60') {
      this.app.ticker.maxFPS = 60;
    } else {
      this.app.ticker.maxFPS = isIdleOnly ? Math.max(5, Math.min(30, this.idleThrottleFps)) : 60;
    }
  }

  private maybeRunAutoBehavior(nowMs: number, isIdleOnly: boolean): void {
    if (!this.autoBehaviorEnabled || !this.project || !isIdleOnly) return;
    if (nowMs - this.lastAutoBehaviorAt < this.autoBehaviorIntervalMs) return;
    this.lastAutoBehaviorAt = nowMs;
    if (Math.random() > this.autoBehaviorChance) return;

    if (this.live2dActive && this.live2dRenderer) {
      const exps = this.project.live2dConfig?.expressions ?? [];
      const mots = this.project.live2dConfig?.motions ?? [];
      if (this.autoRandomExpression && exps.length > 0 && Math.random() < 0.5) {
        const pick = exps[Math.floor(Math.random() * exps.length)];
        this.live2dRenderer.setExpression(pick.id);
        return;
      }
      if (this.autoRandomMotion && mots.length > 0) {
        const pick = mots[Math.floor(Math.random() * mots.length)];
        this.live2dRenderer.playMotion(pick.id);
        return;
      }
    }

    if (this.autoRandomAnimation) {
      const candidates = this.project.animations.filter((a) => a.stateType !== 'Idle');
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        this.stateMachine.triggerStateById(pick.id, nowMs);
      }
    }
  }

  private handleTick = (): void => {
    if (!this.app || !this.project) return;

    const nowMs = Date.now();
    const effectiveDelta = this.paused ? 0 : this.app.ticker.deltaMS;
    const dtSec = effectiveDelta / 1000;
    this.elapsedSec += dtSec;
    this.typingPulse = Math.max(0, this.typingPulse - dtSec * 5);
    this.clickPulse = Math.max(0, this.clickPulse - dtSec * 6);

    const pose = this.stateMachine.step(effectiveDelta, nowMs);
    this.maybeRunAutoBehavior(nowMs, pose.isIdleOnly);

    if (this.suspendAnimationsWhenIdle && pose.isIdleOnly && pose.idleDurationMs > 3000) {
      this.app.ticker.maxFPS = 6;
    } else {
      this.applyFpsCap(pose.isIdleOnly);
    }

    if (this.live2dActive && this.live2dRenderer) {
      this.syncLive2DConfig();
      this.live2dRenderer.stepAndRender(effectiveDelta);
      this.onPoseEvaluated?.(pose);
      return;
    }

    const rc = this.project.renderConfig;
    const viewW = this.app.screen.width;
    const viewH = this.app.screen.height;

    if (this.project.parts && this.project.parts.length > 0 && !this.manualStateId) {
      this.onionSkinSprite.visible = false;
      for (const sp of this.layerSprites.values()) sp.visible = false;
      this.partsContainer.visible = true;
      this.renderLayeredPartsRig(this.project.parts, pose, rc, viewW, viewH);
      this.onPoseEvaluated?.(pose);
      return;
    }

    this.partsContainer.visible = false;

    if (this.manualStateId && this.manualFrameIndex !== null) {
      const manualState = this.project.animations.find((a) => a.id === this.manualStateId);
      const manualFrame = manualState?.frames[this.manualFrameIndex] ?? null;
      const prevFrame =
        this.onionSkinEnabled && manualState && this.manualFrameIndex > 0
          ? manualState.frames[this.manualFrameIndex - 1]
          : null;
      this.renderUnifiedFrame(manualFrame, pose, rc, viewW, viewH, prevFrame);
      this.onPoseEvaluated?.(pose);
      return;
    }

    this.onionSkinSprite.visible = false;

    let hasDedicatedOverlayLayer = false;
    for (const layer of LAYER_RENDER_ORDER) {
      if (layer === 'body') continue;
      const snap = pose.layers[layer];
      if (snap?.activeFrame && !this.bodyAssetIds.has(snap.activeFrame.assetId)) {
        hasDedicatedOverlayLayer = true;
        break;
      }
    }

    if (hasDedicatedOverlayLayer) {
      this.renderMultiLayerStack(pose, rc, viewW, viewH);
    } else {
      let chosenFrame: AnimationFrame | null = null;
      for (const layer of LAYER_PRIORITY_VISUAL) {
        const snap = pose.layers[layer];
        if (snap && snap.stateType !== 'Idle' && snap.activeFrame) {
          chosenFrame = snap.activeFrame;
          break;
        }
      }
      if (!chosenFrame) {
        chosenFrame = pose.layers.body?.activeFrame ?? null;
      }
      this.renderUnifiedFrame(chosenFrame, pose, rc, viewW, viewH);
    }

    this.onPoseEvaluated?.(pose);
  };

  private logFirstCharacterFrame(): void {
    if (this.firstCharacterFrameLogged || !this.project) return;
    this.firstCharacterFrameLogged = true;
    console.info('[overlay] First character frame rendered', {
      characterId: this.project.id,
      renderer: this.live2dActive ? 'live2d' : 'sprite',
      canvasWidth: this.app?.canvas.width ?? null,
      canvasHeight: this.app?.canvas.height ?? null,
    });
  }

  private renderLayeredPartsRig(
    parts: CharacterPart[],
    pose: EvaluatedPose,
    rc: CharacterProject['renderConfig'],
    viewW: number,
    viewH: number
  ): void {
    const cx = viewW * 0.5 + rc.offsetX + this.previewPanX;
    const cy = viewH * 0.5 + rc.offsetY + this.previewPanY;
    const baseFit = Math.min(viewW / 320, viewH / 320);
    const totalScale = baseFit * rc.scale * this.globalScale * this.previewZoom;

    const partMap = new Map<string, CharacterPart>();
    for (const p of parts) partMap.set(p.id, p);

    const computed = new Map<string, { x: number; y: number; rotDeg: number; sx: number; sy: number }>();

    const evalPart = (part: CharacterPart, depth = 0): { x: number; y: number; rotDeg: number; sx: number; sy: number } => {
      const existing = computed.get(part.id);
      if (existing) return existing;

      let parentTransform = { x: 0, y: 0, rotDeg: 0, sx: 1, sy: 1 };
      if (part.parentPartId && depth < 8) {
        const parent = partMap.get(part.parentPartId);
        if (parent) {
          parentTransform = evalPart(parent, depth + 1);
        }
      }

      const m = part.motion ?? {};
      let localX = part.x;
      let localY = part.y;
      let localRot = part.rotationDeg;
      let localSx = part.scaleX;
      let localSy = part.scaleY;

      // Secondary oscillation (e.g., individual tails, hair strands, ears)
      if (m.swayAmpDeg && m.swaySpeed) {
        const phase = m.phaseOffset ?? 0;
        localRot += Math.sin(this.elapsedSec * m.swaySpeed + phase) * m.swayAmpDeg;
      }

      // Cursor or Face tracking
      const trackX = this.faceSample ? this.faceSample.headX : pose.cursorNormalizedX;
      const trackY = this.faceSample ? this.faceSample.headY : pose.cursorNormalizedY;
      if (m.followCursorX) localX += trackX * m.followCursorX;
      if (m.followCursorY) localY += trackY * m.followCursorY;
      if (part.category === 'head' && this.faceSample) {
        localRot += this.faceSample.headTilt * 14;
      }

      // Typing & click reaction on hands/arms/ears
      if (m.typingBounceY && this.typingPulse > 0) {
        localY += Math.sin(this.typingPulse * Math.PI) * m.typingBounceY;
      }
      if (m.clickBounceY && this.clickPulse > 0) {
        localY += Math.sin(this.clickPulse * Math.PI) * m.clickBounceY;
      }

      // Audio Lip Sync or Face mouth open
      const mouthAmt = Math.max(this.audioMouthOpen, this.faceSample?.mouthOpen ?? 0);
      if (m.mouthSyncScaleY && mouthAmt > 0.01) {
        localSy *= 1 + mouthAmt * m.mouthSyncScaleY;
      }

      // Body breathing
      if (part.category === 'body') {
        localY += pose.compositeOffsetY * 0.4;
      }

      const rad = (parentTransform.rotDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = localX * parentTransform.sx;
      const ry = localY * parentTransform.sy;
      const worldX = parentTransform.x + rx * cos - ry * sin;
      const worldY = parentTransform.y + rx * sin + ry * cos;

      const result = {
        x: worldX,
        y: worldY,
        rotDeg: parentTransform.rotDeg + localRot,
        sx: parentTransform.sx * localSx,
        sy: parentTransform.sy * localSy,
      };
      computed.set(part.id, result);
      return result;
    };

    const baseRot = (rc.rotationDeg ?? 0) + this.globalRotationDeg;
    const baseRad = (baseRot * Math.PI) / 180;
    const bCos = Math.cos(baseRad);
    const bSin = Math.sin(baseRad);

    for (const part of parts) {
      const sp = this.partSprites.get(part.id);
      if (!sp) continue;
      const tex = this.baseTextures.get(part.assetId);
      if (!tex || !part.visible) {
        sp.visible = false;
        continue;
      }
      if (sp.texture !== tex) sp.texture = tex;

      const tf = evalPart(part);
      const px = tf.x * totalScale;
      const py = tf.y * totalScale;
      sp.position.set(cx + px * bCos - py * bSin, cy + px * bSin + py * bCos);
      sp.rotation = ((baseRot + tf.rotDeg) * Math.PI) / 180;

      const blinkClosed =
        (part.motion?.blinkHide && pose.blinkActive) ||
        (part.category === 'eyes' && this.faceSample && this.faceSample.eyeOpen < 0.35);
      sp.scale.set(tf.sx * totalScale, tf.sy * totalScale * (blinkClosed ? 0.08 : 1));
      sp.alpha = Math.max(0.05, Math.min(1, part.opacity * rc.opacity * this.globalOpacity));
      sp.visible = true;
    }
  }

  private renderUnifiedFrame(
    frame: AnimationFrame | null,
    pose: EvaluatedPose,
    rc: CharacterProject['renderConfig'],
    viewW: number,
    viewH: number,
    onionPrevFrame: AnimationFrame | null = null
  ): void {
    const bodySprite = this.layerSprites.get('body');
    if (!bodySprite) return;

    for (const [layer, sp] of this.layerSprites.entries()) {
      if (layer !== 'body') sp.visible = false;
    }

    if (frame) {
      const baseTex = this.baseTextures.get(frame.assetId);
      if (baseTex) {
        const crop = frame.cropRect ?? rc.crop ?? undefined;
        const resolved = this.resolveSubTexture(frame.assetId, baseTex, crop);
        if (bodySprite.texture !== resolved) {
          bodySprite.texture = resolved;
        }
      }
    }

    bodySprite.visible = true;
    const texW = Math.max(1, bodySprite.texture?.width ?? 256);
    const texH = Math.max(1, bodySprite.texture?.height ?? 256);
    const baseFit = Math.min((viewW * 0.78) / texW, (viewH * 0.78) / texH);
    const finalScale = baseFit * rc.scale * this.globalScale * this.previewZoom;

    bodySprite.anchor.set(rc.originX, rc.originY);
    const fxScale = this.enableVisualEffects ? 1 : 0;
    const faceX = this.faceSample ? this.faceSample.headX * 14 : 0;
    const faceY = this.faceSample ? this.faceSample.headY * 10 : 0;
    const faceTilt = this.faceSample ? this.faceSample.headTilt * 10 : 0;

    const targetX =
      viewW * 0.5 +
      rc.offsetX +
      this.previewPanX +
      faceX +
      (pose.compositeOffsetX + pose.eyeOffsetX * 0.3) * fxScale;
    const targetY =
      viewH * 0.5 +
      rc.offsetY +
      this.previewPanY +
      faceY +
      (pose.compositeOffsetY + pose.eyeOffsetY * 0.3) * fxScale;
    const baseRot = (rc.rotationDeg ?? 0) + this.globalRotationDeg + faceTilt;
    const targetRot = ((baseRot + pose.compositeRotationDeg * fxScale) * Math.PI) / 180;
    const blinkSquash = this.enableVisualEffects && pose.blinkActive ? 0.97 : 1;
    const lipScale = 1 + this.audioMouthOpen * 0.04;
    const targetScaleX = finalScale * pose.compositeScaleX;
    const targetScaleY = finalScale * pose.compositeScaleY * blinkSquash * lipScale;

    const lerpFactor = rc.smoothing ? rc.interpolationSpeed : 1;
    this.currentX += (targetX - this.currentX) * lerpFactor;
    this.currentY += (targetY - this.currentY) * lerpFactor;
    this.currentRot += (targetRot - this.currentRot) * lerpFactor;
    this.currentScaleX += (targetScaleX - this.currentScaleX) * lerpFactor;
    this.currentScaleY += (targetScaleY - this.currentScaleY) * lerpFactor;

    bodySprite.position.set(this.currentX, this.currentY);
    bodySprite.rotation = this.currentRot;
    bodySprite.scale.set(this.currentScaleX, this.currentScaleY);
    bodySprite.alpha = Math.max(0.05, Math.min(1, rc.opacity * this.globalOpacity));

    if (onionPrevFrame && this.onionSkinEnabled) {
      const prevBase = this.baseTextures.get(onionPrevFrame.assetId);
      if (prevBase) {
        const crop = onionPrevFrame.cropRect ?? rc.crop ?? undefined;
        this.onionSkinSprite.texture = this.resolveSubTexture(onionPrevFrame.assetId, prevBase, crop);
        this.onionSkinSprite.anchor.set(rc.originX, rc.originY);
        this.onionSkinSprite.position.set(this.currentX, this.currentY);
        this.onionSkinSprite.rotation = this.currentRot;
        this.onionSkinSprite.scale.set(this.currentScaleX, this.currentScaleY);
        this.onionSkinSprite.alpha = 0.28;
        this.onionSkinSprite.visible = true;
      } else {
        this.onionSkinSprite.visible = false;
      }
    } else {
      this.onionSkinSprite.visible = false;
    }
  }

  private renderMultiLayerStack(
    pose: EvaluatedPose,
    rc: CharacterProject['renderConfig'],
    viewW: number,
    viewH: number
  ): void {
    const bodySnap = pose.layers.body;
    const bodyBaseTex = bodySnap?.activeFrame
      ? this.baseTextures.get(bodySnap.activeFrame.assetId)
      : undefined;
    const refW = Math.max(1, bodyBaseTex?.width ?? 256);
    const refH = Math.max(1, bodyBaseTex?.height ?? 256);
    const baseFit = Math.min((viewW * 0.78) / refW, (viewH * 0.78) / refH);
    const finalScale = baseFit * rc.scale * this.globalScale * this.previewZoom;

    for (const layer of LAYER_RENDER_ORDER) {
      const sp = this.layerSprites.get(layer);
      const snap = pose.layers[layer];
      if (!sp || !snap?.activeFrame) {
        if (sp) sp.visible = false;
        continue;
      }

      const baseTex = this.baseTextures.get(snap.activeFrame.assetId);
      if (!baseTex) {
        sp.visible = false;
        continue;
      }

      const crop = snap.activeFrame.cropRect ?? rc.crop ?? undefined;
      const resolved = this.resolveSubTexture(snap.activeFrame.assetId, baseTex, crop);
      if (sp.texture !== resolved) {
        sp.texture = resolved;
      }

      sp.visible = true;
      sp.anchor.set(rc.originX, rc.originY);
      const extraEyeX = layer === 'expression' ? pose.eyeOffsetX : 0;
      const extraEyeY = layer === 'expression' ? pose.eyeOffsetY : 0;

      sp.position.set(
        viewW * 0.5 + rc.offsetX + this.previewPanX + snap.offsetX + extraEyeX,
        viewH * 0.5 + rc.offsetY + this.previewPanY + snap.offsetY + extraEyeY
      );
      sp.rotation = (((rc.rotationDeg ?? 0) + this.globalRotationDeg + snap.rotationDeg) * Math.PI) / 180;
      const blinkSquash =
        this.enableVisualEffects && pose.blinkActive && layer === 'expression' ? 0.92 : 1;
      sp.scale.set(finalScale * snap.scaleX, finalScale * snap.scaleY * blinkSquash);
      sp.alpha = Math.max(0.05, Math.min(1, rc.opacity * this.globalOpacity * snap.opacity));
    }
  }
}
