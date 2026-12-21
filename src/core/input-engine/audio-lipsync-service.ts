export interface AudioLipSyncCallbacks {
  onLevel: (mouthOpen: number, rawRms: number) => void;
  onStatus?: (status: { running: boolean; error: string | null }) => void;
}

/**
 * 100% local Web Audio API amplitude Lip Sync service.
 * Analyzes microphone RMS energy in memory to drive mouth openness without recording or transmitting audio.
 */
export class AudioLipSyncService {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private rafId: number | null = null;
  private timeData: Float32Array<ArrayBuffer> | null = null;

  private enabled = false;
  private deviceId = '';
  private sensitivity = 1.5;
  private smoothing = 0.45;
  private threshold = 0.04;
  private smoothedLevel = 0;
  private callbacks: AudioLipSyncCallbacks;

  constructor(callbacks: AudioLipSyncCallbacks) {
    this.callbacks = callbacks;
  }

  public configure(opts: {
    enabled?: boolean;
    deviceId?: string;
    sensitivity?: number;
    smoothing?: number;
    threshold?: number;
  }): void {
    const prevEnabled = this.enabled;
    const prevDevice = this.deviceId;
    if (typeof opts.enabled === 'boolean') this.enabled = opts.enabled;
    if (typeof opts.deviceId === 'string') this.deviceId = opts.deviceId;
    if (typeof opts.sensitivity === 'number') this.sensitivity = opts.sensitivity;
    if (typeof opts.smoothing === 'number') this.smoothing = Math.max(0.05, Math.min(0.95, opts.smoothing));
    if (typeof opts.threshold === 'number') this.threshold = Math.max(0.005, Math.min(0.5, opts.threshold));

    if (this.enabled && (!prevEnabled || prevDevice !== this.deviceId)) {
      void this.start();
    } else if (!this.enabled && prevEnabled) {
      this.stop();
    }
  }

  public async start(): Promise<void> {
    this.stop();
    if (!this.enabled || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: this.deviceId ? { deviceId: { exact: this.deviceId } } : true,
        video: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      this.stream = stream;
      this.ctx = ctx;
      this.analyser = analyser;
      this.timeData = new Float32Array(analyser.fftSize);
      this.callbacks.onStatus?.({ running: true, error: null });

      const tick = () => {
        if (!this.analyser || !this.timeData) return;
        this.analyser.getFloatTimeDomainData(this.timeData);
        let sumSq = 0;
        for (let i = 0; i < this.timeData.length; i++) {
          const s = this.timeData[i];
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / this.timeData.length);
        const gated = rms <= this.threshold ? 0 : (rms - this.threshold) * this.sensitivity * 4.5;
        const target = Math.max(0, Math.min(1, gated));
        this.smoothedLevel = this.smoothedLevel * this.smoothing + target * (1 - this.smoothing);
        this.callbacks.onLevel(this.smoothedLevel, rms);
        this.rafId = window.requestAnimationFrame(tick);
      };
      this.rafId = window.requestAnimationFrame(tick);
    } catch (err) {
      this.callbacks.onStatus?.({ running: false, error: (err as Error).message });
      this.stop();
    }
  }

  public stop(): void {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.analyser = null;
    this.timeData = null;
    this.smoothedLevel = 0;
    this.callbacks.onLevel(0, 0);
    this.callbacks.onStatus?.({ running: false, error: null });
  }
}
