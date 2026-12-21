"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GlobalInputService = void 0;
const node_events_1 = require("node:events");
const electron_1 = require("electron");
const input_engine_1 = require("../../core/input-engine");
class GlobalInputService extends node_events_1.EventEmitter {
    hook = null;
    enabled = true;
    hookRunning = false;
    backend = 'unavailable';
    lastError = null;
    metricsProcessor = new input_engine_1.InputProcessor();
    lastSignalKind = null;
    lastSignalAt = null;
    lastMouseX = 0;
    lastMouseY = 0;
    lastMouseTime = 0;
    lastMoveEmitAt = 0;
    pressedMouseButtons = new Set();
    start() {
        if (!this.enabled) {
            this.backend = 'disabled';
            this.hookRunning = false;
            this.emitStatus();
            return;
        }
        if (this.hookRunning && this.hook)
            return;
        try {
            // Dynamic require so Electron tests/environments without native prebuild degrade cleanly
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const mod = require('uiohook-napi');
            if (!mod || !mod.uIOhook) {
                throw new Error('Módulo uiohook-napi não expôs uIOhook.');
            }
            if (!this.hook) {
                this.hook = mod.uIOhook;
                this.attachHookListeners(this.hook);
            }
            this.hook.start();
            this.backend = 'uiohook-napi';
            this.hookRunning = true;
            this.lastError = null;
        }
        catch (err) {
            this.backend = 'unavailable';
            this.hookRunning = false;
            this.lastError = err.message;
        }
        this.emitStatus();
    }
    stop() {
        if (this.hook && this.hookRunning) {
            try {
                this.hook.stop();
            }
            catch {
                // ignore stop errors on shutdown
            }
        }
        this.hookRunning = false;
        this.backend = this.enabled ? 'unavailable' : 'disabled';
        this.emitStatus();
    }
    setEnabled(enabled) {
        this.enabled = enabled;
        if (enabled) {
            this.start();
        }
        else {
            this.stop();
        }
    }
    emitSimulatedSignal(signal) {
        this.dispatchSafeSignal(signal);
    }
    getTelemetry() {
        const metrics = this.metricsProcessor.getMetrics(Date.now());
        return {
            captureEnabled: this.enabled,
            hookBackend: this.backend,
            hookRunning: this.hookRunning,
            lastError: this.lastError,
            typingCpm: metrics.typingCpm,
            isFastTyping: metrics.isFastTyping,
            lastSignalKind: this.lastSignalKind,
            lastSignalAt: this.lastSignalAt,
        };
    }
    attachHookListeners(hook) {
        // IMPORTANT: Never read, log, or forward keychar/text/raw keycodes.
        hook.on('keydown', (e) => {
            if (!this.enabled)
                return;
            const rawCode = typeof e.keycode === 'number' ? e.keycode : 0;
            this.dispatchSafeSignal({
                kind: 'key_down',
                handHint: classifyHandSide(rawCode),
                keyGroup: classifyKeyGroup(rawCode),
                timestamp: Date.now(),
            });
        });
        hook.on('keyup', (e) => {
            if (!this.enabled)
                return;
            const rawCode = typeof e.keycode === 'number' ? e.keycode : 0;
            this.dispatchSafeSignal({
                kind: 'key_up',
                handHint: classifyHandSide(rawCode),
                keyGroup: classifyKeyGroup(rawCode),
                timestamp: Date.now(),
            });
        });
        hook.on('mousemove', (e) => {
            if (!this.enabled)
                return;
            const now = Date.now();
            if (now - this.lastMoveEmitAt < 28)
                return; // throttle CPU usage
            const x = typeof e.x === 'number' ? e.x : 0;
            const y = typeof e.y === 'number' ? e.y : 0;
            const dt = Math.max(1, now - this.lastMouseTime);
            const dist = Math.hypot(x - this.lastMouseX, y - this.lastMouseY);
            const speed = dist / dt; // px per ms
            this.lastMouseX = x;
            this.lastMouseY = y;
            this.lastMouseTime = now;
            this.lastMoveEmitAt = now;
            const { nx, ny } = normalizeCursorAcrossDisplays(x, y);
            this.dispatchSafeSignal({
                kind: this.pressedMouseButtons.size > 0 ? 'drag_move' : 'mouse_move',
                nx,
                ny,
                speed,
                timestamp: now,
            });
        });
        hook.on('mousedown', (e) => {
            if (!this.enabled)
                return;
            const btnNum = typeof e.button === 'number' ? e.button : 1;
            this.pressedMouseButtons.add(btnNum);
            this.dispatchSafeSignal({
                kind: 'mouse_down',
                button: mapMouseButton(e.button),
                timestamp: Date.now(),
            });
        });
        hook.on('mouseup', (e) => {
            if (!this.enabled)
                return;
            const btnNum = typeof e.button === 'number' ? e.button : 1;
            this.pressedMouseButtons.delete(btnNum);
            this.dispatchSafeSignal({
                kind: 'mouse_up',
                button: mapMouseButton(e.button),
                timestamp: Date.now(),
            });
        });
    }
    dispatchSafeSignal(signal) {
        this.lastSignalKind = signal.kind;
        this.lastSignalAt = signal.timestamp;
        this.metricsProcessor.processSignal(signal, []);
        this.emit('signal', signal);
    }
    emitStatus() {
        this.emit('status', this.getTelemetry());
    }
}
exports.GlobalInputService = GlobalInputService;
// Physical left-half scan codes (libuiohook) mapped strictly to left/right hand animation hints
const LEFT_HAND_KEYCODES = new Set([
    1, 2, 3, 4, 5, 6, 15, 16, 17, 18, 19, 20, 29, 30, 31, 32, 33, 34, 41, 42, 44, 45, 46, 47, 48, 56, 58, 59, 60, 61, 62, 63,
]);
function classifyHandSide(keycode) {
    return LEFT_HAND_KEYCODES.has(keycode) ? 'left' : 'right';
}
function classifyKeyGroup(keycode) {
    if (keycode === 57)
        return 'space';
    if (keycode === 29 || keycode === 42 || keycode === 54 || keycode === 56)
        return 'modifier';
    if (keycode >= 57416)
        return 'nav';
    return 'alpha';
}
function mapMouseButton(btn) {
    if (btn === 2)
        return 'right';
    if (btn === 3)
        return 'middle';
    return 'left';
}
function normalizeCursorAcrossDisplays(x, y) {
    try {
        const display = electron_1.screen.getDisplayNearestPoint({ x, y });
        const { bounds } = display;
        const nx = ((x - bounds.x) / Math.max(1, bounds.width)) * 2 - 1;
        const ny = ((y - bounds.y) / Math.max(1, bounds.height)) * 2 - 1;
        return {
            nx: Math.max(-1, Math.min(1, nx)),
            ny: Math.max(-1, Math.min(1, ny)),
        };
    }
    catch {
        return { nx: 0, ny: 0 };
    }
}
//# sourceMappingURL=global-input.js.map