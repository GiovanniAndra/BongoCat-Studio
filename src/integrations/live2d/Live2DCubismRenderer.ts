import type { Live2DBundleData, Live2DParameterMapping } from '../../shared/types';
import { DEFAULT_LIVE2D_PARAMETER_MAPPINGS } from '../../shared/schemas';

interface CubismCoreGlobal {
  Version: { csmGetVersion(): number };
  Moc: {
    fromArrayBuffer(buffer: ArrayBuffer): unknown;
  };
  Model: {
    fromMoc(moc: unknown): CubismModelInstance;
  };
}

interface CubismModelInstance {
  canvasinfo: {
    CanvasWidth: number;
    CanvasHeight: number;
    PixelsPerUnit: number;
    OriginX: number;
    OriginY: number;
  };
  parameters: {
    count: number;
    ids: string[];
    minimumValues: Float32Array;
    maximumValues: Float32Array;
    defaultValues: Float32Array;
    values: Float32Array;
  };
  drawables: {
    count: number;
    ids: string[];
    constantFlags: Uint8Array;
    dynamicFlags: Uint8Array;
    textureIndices: Int32Array;
    drawOrders: Int32Array;
    renderOrders: Int32Array;
    opacities: Float32Array;
    vertexCounts: Int32Array;
    vertexPositions: Float32Array[];
    vertexUvs: Float32Array[];
    indexCounts: Int32Array;
    indices: Uint16Array[];
  };
  update(): void;
  release?(): void;
}

export interface Live2DRuntimeParameter {
  id: string;
  value: number;
  min: number;
  max: number;
  defaultValue: number;
}

interface MotionCurve {
  Target: string;
  Id: string;
  Segments: number[];
}

interface MotionJson {
  Meta?: {
    Duration?: number;
    Fps?: number;
    Loop?: boolean;
    FadeInTime?: number;
    FadeOutTime?: number;
  };
  Curves?: MotionCurve[];
}

interface ExpressionParam {
  Id: string;
  Value: number;
  Blend?: 'Add' | 'Multiply' | 'Overwrite';
}

interface ExpressionJson {
  FadeInTime?: number;
  FadeOutTime?: number;
  Parameters?: ExpressionParam[];
}

interface ActiveMotionPlayback {
  id: string;
  name: string;
  json: MotionJson;
  startedAt: number;
  durationSec: number;
  loop: boolean;
}

let sdkLoadPromise: Promise<boolean> | null = null;

export async function ensureCubismCoreLoaded(coreScriptSource: string | null): Promise<boolean> {
  const win = window as unknown as { Live2DCubismCore?: CubismCoreGlobal };
  if (win.Live2DCubismCore) return true;
  if (!coreScriptSource) return false;
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise<boolean>((resolve) => {
    try {
      const blob = new Blob([coreScriptSource], { type: 'text/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      const script = document.createElement('script');
      script.src = blobUrl;
      script.onload = () => {
        URL.revokeObjectURL(blobUrl);
        const ok = Boolean(win.Live2DCubismCore);
        if (!ok) sdkLoadPromise = null;
        resolve(ok);
      };
      script.onerror = () => {
        URL.revokeObjectURL(blobUrl);
        sdkLoadPromise = null;
        resolve(false);
      };
      document.head.appendChild(script);
    } catch {
      sdkLoadPromise = null;
      resolve(false);
    }
  });

  return sdkLoadPromise;
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function evaluateMotionCurve(segments: number[], timeSec: number): number | null {
  if (!Array.isArray(segments) || segments.length < 2) return null;
  let t0 = segments[0];
  let v0 = segments[1];
  if (timeSec <= t0) return v0;

  let i = 2;
  while (i < segments.length) {
    const segType = segments[i];
    if (segType === 0 && i + 2 < segments.length) {
      // Linear: [0, t1, v1]
      const t1 = segments[i + 1];
      const v1 = segments[i + 2];
      if (timeSec <= t1) {
        const u = t1 === t0 ? 1 : (timeSec - t0) / (t1 - t0);
        return v0 + (v1 - v0) * u;
      }
      t0 = t1;
      v0 = v1;
      i += 3;
    } else if (segType === 1 && i + 6 < segments.length) {
      // Bezier: [1, cx1, cy1, cx2, cy2, t1, v1]
      const cx1 = segments[i + 1];
      const cy1 = segments[i + 2];
      const cx2 = segments[i + 3];
      const cy2 = segments[i + 4];
      const t1 = segments[i + 5];
      const v1 = segments[i + 6];
      if (timeSec <= t1) {
        const u = t1 === t0 ? 1 : Math.max(0, Math.min(1, (timeSec - t0) / (t1 - t0)));
        const inv = 1 - u;
        return (
          inv * inv * inv * v0 +
          3 * inv * inv * u * cy1 +
          3 * inv * u * u * cy2 +
          u * u * u * v1
        );
      }
      void cx1;
      void cx2;
      t0 = t1;
      v0 = v1;
      i += 7;
    } else if ((segType === 2 || segType === 3) && i + 2 < segments.length) {
      // Stepped / InverseStepped: [type, t1, v1]
      const t1 = segments[i + 1];
      const v1 = segments[i + 2];
      if (timeSec < t1) {
        return segType === 2 ? v0 : v1;
      }
      t0 = t1;
      v0 = v1;
      i += 3;
    } else {
      break;
    }
  }
  return v0;
}

const VERTEX_SHADER_SRC = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  uniform mat4 u_mvp;
  varying vec2 v_texCoord;
  void main() {
    gl_Position = u_mvp * vec4(a_position, 0.0, 1.0);
    v_texCoord = vec2(a_texCoord.x, 1.0 - a_texCoord.y);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision mediump float;
  varying vec2 v_texCoord;
  uniform sampler2D u_texture;
  uniform float u_opacity;
  void main() {
    vec4 color = texture2D(u_texture, v_texCoord);
    gl_FragColor = vec4(color.rgb, color.a * u_opacity);
  }
`;

export class Live2DCubismRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private posBuffer: WebGLBuffer | null = null;
  private uvBuffer: WebGLBuffer | null = null;
  private idxBuffer: WebGLBuffer | null = null;
  private textures: WebGLTexture[] = [];

  private model: CubismModelInstance | null = null;
  private paramIndexById = new Map<string, number>();
  private bundle: Live2DBundleData | null = null;
  private activeExpression: { id: string; json: ExpressionJson } | null = null;
  private activeMotion: ActiveMotionPlayback | null = null;

  private mappings: Live2DParameterMapping = { ...DEFAULT_LIVE2D_PARAMETER_MAPPINGS };
  private manualParameters: Record<string, number> = {};
  private physicsEnabled = true;
  private physicsVel = new Map<string, number>();
  private physicsVal = new Map<string, number>();

  private targetMouseX = 0;
  private targetMouseY = 0;
  private smoothMouseX = 0;
  private smoothMouseY = 0;
  private typingPulse = 0;
  private clickPulse = 0;
  private audioMouthOpen = 0;
  private faceSample: {
    headX: number;
    headY: number;
    headTilt: number;
    eyeOpen: number;
    mouthOpen: number;
  } | null = null;

  private scale = 1;
  private rotationDeg = 0;
  private opacity = 1;
  private offsetX = 0;
  private offsetY = 0;
  private elapsedSec = 0;
  private activeAudio: HTMLAudioElement | null = null;

  constructor(container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.display = 'none';
    container.appendChild(this.canvas);
    this.initWebGL();
  }

  public setVisible(visible: boolean): void {
    this.canvas.style.display = visible ? 'block' : 'none';
  }

  public async loadBundle(bundle: Live2DBundleData): Promise<boolean> {
    if (!this.gl || !this.program || !this.posBuffer || !this.uvBuffer || !this.idxBuffer) {
      console.error('[overlay] Live2D WebGL renderer is unavailable; trying sprite fallback');
      this.unloadModel();
      return false;
    }

    const sdkReady = await ensureCubismCoreLoaded(bundle.coreScriptSource);
    const win = window as unknown as { Live2DCubismCore?: CubismCoreGlobal };
    if (!sdkReady || !win.Live2DCubismCore) {
      this.unloadModel();
      return false;
    }

    this.unloadModel();
    this.bundle = bundle;

    const mocBuf = base64ToArrayBuffer(bundle.mocBase64);
    const moc = win.Live2DCubismCore.Moc.fromArrayBuffer(mocBuf);
    const model = win.Live2DCubismCore.Model.fromMoc(moc);
    this.model = model;

    this.paramIndexById.clear();
    for (let i = 0; i < model.parameters.count; i++) {
      this.paramIndexById.set(model.parameters.ids[i], i);
    }

    await this.loadTextures(bundle.textures);
    if (bundle.textures.length === 0 || this.textures.length < bundle.textures.length) {
      console.error(
        `[overlay] Live2D textures incomplete: loaded ${this.textures.length}/${bundle.textures.length}`
      );
      this.unloadModel();
      return false;
    }
    return true;
  }

  public unloadModel(): void {
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio = null;
    }
    this.activeMotion = null;
    this.activeExpression = null;
    this.model = null;
    this.bundle = null;
    this.paramIndexById.clear();
    this.clearGlTextures();
  }

  public setConfig(opts: {
    scale?: number;
    rotationDeg?: number;
    opacity?: number;
    offsetX?: number;
    offsetY?: number;
    physicsEnabled?: boolean;
    mappings?: Live2DParameterMapping;
    manualParameters?: Record<string, number>;
  }): void {
    if (typeof opts.scale === 'number') this.scale = opts.scale;
    if (typeof opts.rotationDeg === 'number') this.rotationDeg = opts.rotationDeg;
    if (typeof opts.opacity === 'number') this.opacity = opts.opacity;
    if (typeof opts.offsetX === 'number') this.offsetX = opts.offsetX;
    if (typeof opts.offsetY === 'number') this.offsetY = opts.offsetY;
    if (typeof opts.physicsEnabled === 'boolean') this.physicsEnabled = opts.physicsEnabled;
    if (opts.mappings) this.mappings = opts.mappings;
    if (opts.manualParameters) this.manualParameters = opts.manualParameters;
  }

  public setCursorTarget(nx: number, ny: number): void {
    this.targetMouseX = Math.max(-1, Math.min(1, nx));
    this.targetMouseY = Math.max(-1, Math.min(1, ny));
  }

  public pulseTyping(): void {
    this.typingPulse = 1;
  }

  public pulseClick(): void {
    this.clickPulse = 1;
  }

  public setAudioMouthOpen(level: number): void {
    this.audioMouthOpen = Math.max(0, Math.min(1, level));
  }

  public setFaceTrackingSample(
    sample: {
      headX: number;
      headY: number;
      headTilt: number;
      eyeOpen: number;
      mouthOpen: number;
    } | null
  ): void {
    this.faceSample = sample;
  }

  public setExpression(expressionId: string | null): boolean {
    if (!expressionId) {
      this.activeExpression = null;
      return true;
    }
    const found = this.bundle?.expressions.find((e) => e.id === expressionId);
    if (!found) return false;
    this.activeExpression = { id: found.id, json: found.json as unknown as ExpressionJson };
    return true;
  }

  public playMotion(motionId: string): boolean {
    const found = this.bundle?.motions.find((m) => m.id === motionId);
    if (!found) return false;
    const json = found.json as unknown as MotionJson;
    const durationSec = Math.max(0.2, json.Meta?.Duration ?? 1.8);
    const loop = Boolean(json.Meta?.Loop ?? false);

    this.activeMotion = {
      id: found.id,
      name: found.name,
      json,
      startedAt: this.elapsedSec,
      durationSec,
      loop,
    };

    if (found.soundDataUrl) {
      try {
        if (this.activeAudio) this.activeAudio.pause();
        const audio = new Audio(found.soundDataUrl);
        audio.volume = 0.6;
        void audio.play().catch(() => undefined);
        this.activeAudio = audio;
      } catch {
        // ignore audio decode restrictions
      }
    }
    return true;
  }

  public getParameters(): Live2DRuntimeParameter[] {
    if (!this.model) return [];
    const { count, ids, values, minimumValues, maximumValues, defaultValues } = this.model.parameters;
    const list: Live2DRuntimeParameter[] = [];
    for (let i = 0; i < count; i++) {
      list.push({
        id: ids[i],
        value: values[i],
        min: minimumValues[i],
        max: maximumValues[i],
        defaultValue: defaultValues[i],
      });
    }
    return list;
  }

  public stepAndRender(deltaMs: number): void {
    if (!this.model || !this.gl || !this.program) return;

    const dt = Math.max(0.001, Math.min(0.05, deltaMs / 1000));
    this.elapsedSec += dt;
    this.typingPulse = Math.max(0, this.typingPulse - dt * 5);
    this.clickPulse = Math.max(0, this.clickPulse - dt * 6);

    const lerp = Math.min(1, dt * 10);
    this.smoothMouseX += (this.targetMouseX - this.smoothMouseX) * lerp;
    this.smoothMouseY += (this.targetMouseY - this.smoothMouseY) * lerp;

    const params = this.model.parameters;
    // Reset to defaults
    for (let i = 0; i < params.count; i++) {
      params.values[i] = params.defaultValues[i];
    }

    // Procedural idle breathing & blinking
    this.addParamValue('ParamBreath', (Math.sin(this.elapsedSec * 2.2) + 1) * 0.5);
    const blinkCycle = this.elapsedSec % 3.6;
    if (blinkCycle < 0.14) {
      const blinkVal = Math.abs(Math.cos((blinkCycle / 0.14) * Math.PI));
      this.setParamValue('ParamEyeLOpen', blinkVal);
      this.setParamValue('ParamEyeROpen', blinkVal);
    }

    // Input mappings (Mouse, Eye, Body, Typing, Click, Face Tracking, Audio Lip Sync)
    const headX = this.faceSample ? this.faceSample.headX : this.smoothMouseX;
    const headY = this.faceSample ? this.faceSample.headY : this.smoothMouseY;
    this.addParamValue(this.mappings.mouseXParam, headX * 26);
    this.addParamValue(this.mappings.mouseYParam, -headY * 22);
    this.addParamValue(this.mappings.eyeXParam, this.smoothMouseX * 0.9);
    this.addParamValue(this.mappings.eyeYParam, -this.smoothMouseY * 0.9);
    this.addParamValue(this.mappings.bodyXParam, headX * 8);
    if (this.faceSample) {
      this.addParamValue('ParamAngleZ', this.faceSample.headTilt * 22);
      if (this.faceSample.eyeOpen < 0.95) {
        this.setParamValue('ParamEyeLOpen', this.faceSample.eyeOpen);
        this.setParamValue('ParamEyeROpen', this.faceSample.eyeOpen);
      }
    }
    const mouthVal = Math.max(
      this.audioMouthOpen,
      this.faceSample?.mouthOpen ?? 0,
      this.typingPulse * 0.6
    );
    if (mouthVal > 0.01) {
      this.addParamValue(this.mappings.typingMouthParam, mouthVal);
      if (this.typingPulse > 0) {
        this.addParamValue('ParamBodyAngleY', -this.typingPulse * 3);
      }
    }
    if (this.clickPulse > 0) {
      this.addParamValue(this.mappings.clickBounceParam, Math.sin(this.clickPulse * Math.PI) * 8);
    }

    // Active Motion (.motion3.json)
    if (this.activeMotion) {
      const mTime = this.elapsedSec - this.activeMotion.startedAt;
      if (!this.activeMotion.loop && mTime > this.activeMotion.durationSec) {
        this.activeMotion = null;
      } else {
        const evalTime = this.activeMotion.loop
          ? mTime % this.activeMotion.durationSec
          : mTime;
        for (const curve of this.activeMotion.json.Curves ?? []) {
          if (curve.Target !== 'Parameter') continue;
          const v = evaluateMotionCurve(curve.Segments, evalTime);
          if (v !== null) {
            this.setParamValue(curve.Id, v);
          }
        }
      }
    }

    // Active Expression (.exp3.json)
    if (this.activeExpression) {
      for (const p of this.activeExpression.json.Parameters ?? []) {
        const idx = this.paramIndexById.get(p.Id);
        if (idx === undefined) continue;
        if (p.Blend === 'Multiply') {
          params.values[idx] *= p.Value;
        } else if (p.Blend === 'Overwrite') {
          params.values[idx] = p.Value;
        } else {
          params.values[idx] += p.Value;
        }
      }
    }

    // Simple spring-damper physics on hair/ribbon parameters if enabled
    if (this.physicsEnabled) {
      const springTargets = ['ParamHairFront', 'ParamHairSide', 'ParamHairBack', 'ParamSkirt', 'ParamRibbon'];
      for (const id of springTargets) {
        const idx = this.paramIndexById.get(id);
        if (idx === undefined) continue;
        const target = this.smoothMouseX * 0.7 + Math.sin(this.elapsedSec * 3.1) * 0.15;
        const cur = this.physicsVal.get(id) ?? 0;
        const vel = this.physicsVel.get(id) ?? 0;
        const acc = (target - cur) * 28 - vel * 6;
        const nextVel = vel + acc * dt;
        const nextVal = cur + nextVel * dt;
        this.physicsVel.set(id, nextVel);
        this.physicsVal.set(id, nextVal);
        params.values[idx] += nextVal;
      }
    }

    // Manual parameter overrides from Live2D Manager
    for (const [paramId, val] of Object.entries(this.manualParameters)) {
      this.setParamValue(paramId, val);
    }

    // Clamp parameters
    for (let i = 0; i < params.count; i++) {
      params.values[i] = Math.max(
        params.minimumValues[i],
        Math.min(params.maximumValues[i], params.values[i])
      );
    }

    this.model.update();
    this.renderDrawables();
  }

  public destroy(): void {
    this.unloadModel();
    const gl = this.gl;
    if (gl) {
      if (this.posBuffer) gl.deleteBuffer(this.posBuffer);
      if (this.uvBuffer) gl.deleteBuffer(this.uvBuffer);
      if (this.idxBuffer) gl.deleteBuffer(this.idxBuffer);
      if (this.program) gl.deleteProgram(this.program);
    }
    this.canvas.remove();
  }

  private setParamValue(id: string, value: number): void {
    if (!this.model) return;
    const idx = this.paramIndexById.get(id);
    if (idx !== undefined) {
      this.model.parameters.values[idx] = value;
    }
  }

  private addParamValue(id: string, delta: number): void {
    if (!this.model) return;
    const idx = this.paramIndexById.get(id);
    if (idx !== undefined) {
      this.model.parameters.values[idx] += delta;
    }
  }

  private initWebGL(): void {
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
    });
    if (!gl) return;
    this.gl = gl;

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(prog) ?? 'unknown program link error';
      console.error(`[overlay] Live2D shader program link failed: ${error}`);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    this.program = prog;
    this.posBuffer = gl.createBuffer();
    this.uvBuffer = gl.createBuffer();
    this.idxBuffer = gl.createBuffer();
  }

  private compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  private clearGlTextures(): void {
    const gl = this.gl;
    if (!gl) return;
    for (const tex of this.textures) {
      gl.deleteTexture(tex);
    }
    this.textures = [];
  }

  private async loadTextures(texList: Array<{ relativePath: string; dataUrl: string }>): Promise<void> {
    const gl = this.gl;
    if (!gl) return;
    this.clearGlTextures();

    for (const item of texList) {
      const img = new Image();
      img.src = item.dataUrl;
      await img.decode();
      const tex = gl.createTexture();
      if (!tex) continue;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      this.textures.push(tex);
    }
  }

  private renderDrawables(): void {
    const gl = this.gl;
    const model = this.model;
    const prog = this.program;
    if (!gl || !model || !prog) return;

    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.useProgram(prog);

    const aspect = w / Math.max(1, h);
    const canvasW = model.canvasinfo.CanvasWidth || 1000;
    const ppu = model.canvasinfo.PixelsPerUnit || 1000;
    const modelUnitsW = canvasW / ppu;
    const fit = (1.6 / Math.max(0.2, modelUnitsW)) * this.scale;
    const sx = fit / Math.max(0.2, aspect);
    const sy = fit;
    const rad = (this.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const tx = (this.offsetX / Math.max(1, w)) * 2;
    const ty = -(this.offsetY / Math.max(1, h)) * 2;

    const mvp = new Float32Array([
      sx * cos, sy * sin, 0, 0,
      -sx * sin, sy * cos, 0, 0,
      0, 0, 1, 0,
      tx, ty, 0, 1,
    ]);

    const mvpLoc = gl.getUniformLocation(prog, 'u_mvp');
    const texLoc = gl.getUniformLocation(prog, 'u_texture');
    const opLoc = gl.getUniformLocation(prog, 'u_opacity');
    const posAttr = gl.getAttribLocation(prog, 'a_position');
    const uvAttr = gl.getAttribLocation(prog, 'a_texCoord');

    gl.uniformMatrix4fv(mvpLoc, false, mvp);
    gl.uniform1i(texLoc, 0);

    const { drawables } = model;
    const order = Array.from({ length: drawables.count }, (_, idx) => idx);
    order.sort((a, b) => drawables.renderOrders[a] - drawables.renderOrders[b]);

    for (const i of order) {
      // bit 0 of dynamicFlags = IsVisible
      if ((drawables.dynamicFlags[i] & 0x01) === 0) continue;
      const drawableOpacity = drawables.opacities[i] * this.opacity;
      if (drawableOpacity <= 0.01) continue;

      const texIdx = drawables.textureIndices[i];
      const tex = this.textures[texIdx];
      if (!tex) continue;

      const flags = drawables.constantFlags[i];
      if ((flags & 0x01) !== 0) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Additive
      } else if ((flags & 0x02) !== 0) {
        gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA); // Multiplicative
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); // Normal
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1f(opLoc, Math.max(0, Math.min(1, drawableOpacity)));

      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, drawables.vertexPositions[i], gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(posAttr);
      gl.vertexAttribPointer(posAttr, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, drawables.vertexUvs[i], gl.STATIC_DRAW);
      gl.enableVertexAttribArray(uvAttr);
      gl.vertexAttribPointer(uvAttr, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, drawables.indices[i], gl.STATIC_DRAW);

      gl.drawElements(gl.TRIANGLES, drawables.indexCounts[i], gl.UNSIGNED_SHORT, 0);
    }
  }
}
