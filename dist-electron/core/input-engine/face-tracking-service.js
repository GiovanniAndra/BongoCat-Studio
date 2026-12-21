"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FaceTrackingService = void 0;
/**
 * 100% local webcam optical face tracking service.
 * Uses Chromium's local FaceDetector when available or optical luminance-centroid tracking
 * in an offscreen canvas without saving or transmitting any camera frames.
 */
class FaceTrackingService {
    stream = null;
    video = null;
    canvas = null;
    ctx = null;
    rafId = null;
    enabled = false;
    cameraId = '';
    sensitivity = 1;
    smoothing = 0.35;
    baseCenterX = 0.5;
    baseCenterY = 0.5;
    currentSample = {
        headX: 0,
        headY: 0,
        headTilt: 0,
        eyeOpen: 1,
        mouthOpen: 0,
    };
    lastRawX = 0.5;
    lastRawY = 0.5;
    prevLowerRegionEnergy = 0;
    callbacks;
    constructor(callbacks) {
        this.callbacks = callbacks;
    }
    configure(opts) {
        const prevEnabled = this.enabled;
        const prevCam = this.cameraId;
        if (typeof opts.enabled === 'boolean')
            this.enabled = opts.enabled;
        if (typeof opts.cameraId === 'string')
            this.cameraId = opts.cameraId;
        if (typeof opts.sensitivity === 'number')
            this.sensitivity = opts.sensitivity;
        if (typeof opts.smoothing === 'number')
            this.smoothing = Math.max(0.05, Math.min(0.9, opts.smoothing));
        if (this.enabled && (!prevEnabled || prevCam !== this.cameraId)) {
            void this.start();
        }
        else if (!this.enabled && prevEnabled) {
            this.stop();
        }
    }
    calibrate() {
        this.baseCenterX = this.lastRawX;
        this.baseCenterY = this.lastRawY;
    }
    attachPreviewVideo(el) {
        if (el && this.stream) {
            el.srcObject = this.stream;
            void el.play().catch(() => undefined);
        }
    }
    async start() {
        this.stop();
        if (!this.enabled || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: this.cameraId
                    ? { deviceId: { exact: this.cameraId }, width: 160, height: 120 }
                    : { width: 160, height: 120 },
                audio: false,
            });
            const video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.srcObject = stream;
            await video.play();
            const canvas = document.createElement('canvas');
            canvas.width = 80;
            canvas.height = 60;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            this.stream = stream;
            this.video = video;
            this.canvas = canvas;
            this.ctx = ctx;
            const FaceDetectorCtor = window.FaceDetector;
            const detector = FaceDetectorCtor
                ? new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 1 })
                : null;
            this.callbacks.onStatus?.({
                running: true,
                backend: detector ? 'Local FaceDetector API' : 'Local Optical Centroid',
                error: null,
            });
            let lastProcessAt = 0;
            const loop = async () => {
                if (!this.video || !this.ctx || !this.canvas)
                    return;
                const now = performance.now();
                if (now - lastProcessAt >= 45 && this.video.readyState >= 2) {
                    lastProcessAt = now;
                    this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
                    let cx = 0.5;
                    let cy = 0.5;
                    let mouthDelta = 0;
                    if (detector) {
                        try {
                            const faces = await detector.detect(this.canvas);
                            if (faces[0]) {
                                const b = faces[0].boundingBox;
                                cx = (b.x + b.width * 0.5) / this.canvas.width;
                                cy = (b.y + b.height * 0.5) / this.canvas.height;
                            }
                        }
                        catch {
                            // fallback to optical below
                        }
                    }
                    else {
                        const img = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
                        const data = img.data;
                        let weightSum = 0;
                        let wx = 0;
                        let wy = 0;
                        let lowerSum = 0;
                        for (let y = 6; y < this.canvas.height - 6; y++) {
                            for (let x = 10; x < this.canvas.width - 10; x++) {
                                const idx = (y * this.canvas.width + x) * 4;
                                const r = data[idx];
                                const g = data[idx + 1];
                                const b = data[idx + 2];
                                // Center-weighted skin/luminance salience
                                const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
                                const warmBoost = r > g && g > b ? 1.4 : 0.6;
                                const w = lum * warmBoost;
                                weightSum += w;
                                wx += x * w;
                                wy += y * w;
                                if (y > this.canvas.height * 0.55) {
                                    lowerSum += Math.abs(r - g);
                                }
                            }
                        }
                        if (weightSum > 0.1) {
                            cx = wx / weightSum / this.canvas.width;
                            cy = wy / weightSum / this.canvas.height;
                        }
                        const energyDiff = Math.abs(lowerSum - this.prevLowerRegionEnergy);
                        this.prevLowerRegionEnergy = lowerSum;
                        mouthDelta = Math.min(1, energyDiff / 3500);
                    }
                    this.lastRawX = cx;
                    this.lastRawY = cy;
                    // Mirror horizontally for natural webcam feel
                    const targetX = Math.max(-1, Math.min(1, -(cx - this.baseCenterX) * 5.2 * this.sensitivity));
                    const targetY = Math.max(-1, Math.min(1, (cy - this.baseCenterY) * 5.2 * this.sensitivity));
                    const targetTilt = Math.max(-1, Math.min(1, targetX * 0.45));
                    const s = this.smoothing;
                    this.currentSample = {
                        headX: this.currentSample.headX * s + targetX * (1 - s),
                        headY: this.currentSample.headY * s + targetY * (1 - s),
                        headTilt: this.currentSample.headTilt * s + targetTilt * (1 - s),
                        eyeOpen: 1,
                        mouthOpen: this.currentSample.mouthOpen * 0.5 + mouthDelta * 0.5,
                    };
                    this.callbacks.onSample(this.currentSample);
                }
                if (this.enabled) {
                    this.rafId = window.requestAnimationFrame(() => void loop());
                }
            };
            this.rafId = window.requestAnimationFrame(() => void loop());
        }
        catch (err) {
            this.callbacks.onStatus?.({
                running: false,
                backend: 'Indisponível',
                error: err.message,
            });
            this.stop();
        }
    }
    stop() {
        if (this.rafId !== null && typeof window !== 'undefined') {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        if (this.stream) {
            this.stream.getTracks().forEach((t) => t.stop());
            this.stream = null;
        }
        if (this.video) {
            this.video.srcObject = null;
            this.video = null;
        }
        this.canvas = null;
        this.ctx = null;
        this.currentSample = { headX: 0, headY: 0, headTilt: 0, eyeOpen: 1, mouthOpen: 0 };
        this.callbacks.onSample(this.currentSample);
        this.callbacks.onStatus?.({ running: false, backend: 'Desativado', error: null });
    }
}
exports.FaceTrackingService = FaceTrackingService;
//# sourceMappingURL=face-tracking-service.js.map