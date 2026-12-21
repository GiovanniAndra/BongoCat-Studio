"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GamepadInputService = exports.STANDARD_BUTTON_MAP = void 0;
exports.STANDARD_BUTTON_MAP = [
    'A',
    'B',
    'X',
    'Y',
    'LB',
    'RB',
    'LT',
    'RT',
    'Back',
    'Start',
    'LStick',
    'RStick',
    'DPadUp',
    'DPadDown',
    'DPadLeft',
    'DPadRight',
];
/**
 * Cross-controller Windows Gamepad service built on top of Chromium's W3C Gamepad API
 * (XInput / DirectInput). Emits privacy-safe SafeInputSignal events without polling overhead when disabled.
 */
class GamepadInputService {
    enabled = true;
    deadzone = 0.18;
    sensitivity = 1;
    rafId = null;
    prevPressed = new Map();
    lastButton = null;
    lastInputAt = null;
    lastAxisEmitAt = 0;
    callbacks;
    constructor(callbacks) {
        this.callbacks = callbacks;
    }
    configure(opts) {
        if (typeof opts.enabled === 'boolean')
            this.enabled = opts.enabled;
        if (typeof opts.deadzone === 'number')
            this.deadzone = Math.max(0.05, Math.min(0.5, opts.deadzone));
        if (typeof opts.sensitivity === 'number')
            this.sensitivity = opts.sensitivity;
        this.emitTelemetry();
    }
    start() {
        if (typeof window === 'undefined' || typeof navigator === 'undefined')
            return;
        window.addEventListener('gamepadconnected', this.handleConnectionChange);
        window.addEventListener('gamepaddisconnected', this.handleConnectionChange);
        if (this.rafId === null) {
            const loop = () => {
                this.pollOnce(Date.now());
                this.rafId = window.requestAnimationFrame(loop);
            };
            this.rafId = window.requestAnimationFrame(loop);
        }
        this.emitTelemetry();
    }
    stop() {
        if (typeof window !== 'undefined') {
            window.removeEventListener('gamepadconnected', this.handleConnectionChange);
            window.removeEventListener('gamepaddisconnected', this.handleConnectionChange);
            if (this.rafId !== null) {
                window.cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
        }
        this.prevPressed.clear();
    }
    getTelemetry() {
        const gamepads = this.readConnectedGamepads();
        return {
            enabled: this.enabled,
            connected: gamepads.length > 0,
            gamepads,
            lastButton: this.lastButton,
            lastInputAt: this.lastInputAt,
        };
    }
    pollOnce(nowMs, injectedPads) {
        if (!this.enabled)
            return;
        const pads = injectedPads ?? this.getRawGamepads();
        if (!pads || pads.length === 0)
            return;
        for (const pad of pads) {
            if (!pad || !pad.connected)
                continue;
            pad.buttons.forEach((btn, idx) => {
                const buttonId = exports.STANDARD_BUTTON_MAP[idx];
                if (!buttonId)
                    return;
                const key = `${pad.index}:${buttonId}`;
                const wasPressed = this.prevPressed.get(key) ?? false;
                const isPressed = Boolean(btn.pressed || btn.value > 0.5);
                if (isPressed !== wasPressed) {
                    this.prevPressed.set(key, isPressed);
                    if (isPressed) {
                        this.lastButton = buttonId;
                        this.lastInputAt = nowMs;
                        this.emitTelemetry();
                    }
                    this.callbacks.onSignal({
                        kind: 'gamepad_button',
                        button: buttonId,
                        pressed: isPressed,
                        timestamp: nowMs,
                    });
                }
            });
            const lx = this.applyDeadzone(pad.axes[0] ?? 0);
            const ly = this.applyDeadzone(pad.axes[1] ?? 0);
            const rx = this.applyDeadzone(pad.axes[2] ?? 0);
            const ry = this.applyDeadzone(pad.axes[3] ?? 0);
            if ((lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0) && nowMs - this.lastAxisEmitAt >= 32) {
                this.lastAxisEmitAt = nowMs;
                this.lastInputAt = nowMs;
                this.callbacks.onSignal({
                    kind: 'gamepad_axis',
                    lx,
                    ly,
                    rx,
                    ry,
                    timestamp: nowMs,
                });
            }
        }
    }
    applyDeadzone(raw) {
        if (Math.abs(raw) < this.deadzone)
            return 0;
        const sign = raw >= 0 ? 1 : -1;
        const normalized = (Math.abs(raw) - this.deadzone) / Math.max(0.01, 1 - this.deadzone);
        return Math.max(-1, Math.min(1, sign * normalized * this.sensitivity));
    }
    getRawGamepads() {
        if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
            return [];
        }
        return Array.from(navigator.getGamepads());
    }
    readConnectedGamepads() {
        return this.getRawGamepads()
            .filter((p) => Boolean(p && p.connected))
            .map((p) => ({
            index: p.index,
            id: p.id,
            buttonsCount: p.buttons.length,
            axesCount: p.axes.length,
        }));
    }
    handleConnectionChange = () => {
        this.prevPressed.clear();
        this.emitTelemetry();
    };
    emitTelemetry() {
        this.callbacks.onTelemetry?.(this.getTelemetry());
    }
}
exports.GamepadInputService = GamepadInputService;
//# sourceMappingURL=gamepad-service.js.map