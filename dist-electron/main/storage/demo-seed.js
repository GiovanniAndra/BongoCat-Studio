"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEMO_CHARACTER_ID = void 0;
exports.ensureDemoCharacterSeeded = ensureDemoCharacterSeeded;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const png_encoder_1 = require("../../core/asset-manager/png-encoder");
const types_1 = require("../../shared/types");
const schemas_1 = require("../../shared/schemas");
exports.DEMO_CHARACTER_ID = 'demo-astra-cat';
function blendPixel(buf, w, h, x, y, r, g, b, a = 255) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= w || iy >= h || a <= 0)
        return;
    const idx = (iy * w + ix) * 4;
    const srcA = a / 255;
    const dstA = buf[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0)
        return;
    buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
    buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
    buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
    buf[idx + 3] = Math.round(outA * 255);
}
function drawFilledEllipse(buf, w, h, cx, cy, rx, ry, color, outline) {
    const minX = Math.max(0, Math.floor(cx - rx - 3));
    const maxX = Math.min(w - 1, Math.ceil(cx + rx + 3));
    const minY = Math.max(0, Math.floor(cy - ry - 3));
    const maxY = Math.min(h - 1, Math.ceil(cy + ry + 3));
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const dx = (x - cx) / rx;
            const dy = (y - cy) / ry;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist <= 1.0) {
                blendPixel(buf, w, h, x, y, color[0], color[1], color[2], color[3]);
            }
            else if (outline && dist <= 1.08) {
                blendPixel(buf, w, h, x, y, outline[0], outline[1], outline[2], outline[3]);
            }
        }
    }
}
function drawTriangle(buf, w, h, p1, p2, p3, color) {
    const minX = Math.max(0, Math.floor(Math.min(p1[0], p2[0], p3[0])));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(p1[0], p2[0], p3[0])));
    const minY = Math.max(0, Math.floor(Math.min(p1[1], p2[1], p3[1])));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(p1[1], p2[1], p3[1])));
    const sign = (ax, ay, bx, by, cx, cy) => (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const d1 = sign(x, y, p1[0], p1[1], p2[0], p2[1]);
            const d2 = sign(x, y, p2[0], p2[1], p3[0], p3[1]);
            const d3 = sign(x, y, p3[0], p3[1], p1[0], p1[1]);
            const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
            const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
            if (!(hasNeg && hasPos)) {
                blendPixel(buf, w, h, x, y, color[0], color[1], color[2], color[3]);
            }
        }
    }
}
function drawLine(buf, w, h, x0, y0, x1, y1, thickness, color) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    for (let i = 0; i <= steps; i++) {
        const t = steps === 0 ? 0 : i / steps;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        drawFilledEllipse(buf, w, h, x, y, thickness, thickness, color);
    }
}
function renderOriginalAstraCatPng(pose) {
    const w = 256;
    const h = 256;
    const buf = new Uint8ClampedArray(w * h * 4);
    const outline = [18, 24, 42, 255];
    const furBase = [242, 246, 255, 255];
    const furShadow = [212, 222, 244, 255];
    const neonPurple = [124, 58, 237, 255];
    const neonCyan = [34, 211, 238, 255];
    const blushPink = [244, 114, 182, 160];
    const deskDark = [21, 28, 44, 245];
    // Ears (outer + inner cyan/violet glow)
    drawTriangle(buf, w, h, [60, 108], [76, 36], [112, 82], outline);
    drawTriangle(buf, w, h, [64, 106], [78, 44], [108, 84], furBase);
    drawTriangle(buf, w, h, [72, 98], [80, 58], [100, 86], neonPurple);
    drawTriangle(buf, w, h, [196, 108], [180, 36], [144, 82], outline);
    drawTriangle(buf, w, h, [192, 106], [178, 44], [148, 84], furBase);
    drawTriangle(buf, w, h, [184, 98], [176, 58], [156, 86], neonCyan);
    // Body & Head silhouette
    drawFilledEllipse(buf, w, h, 128, 174, 68, 52, furShadow, outline);
    drawFilledEllipse(buf, w, h, 128, 124, 72, 58, furBase, outline);
    // Studio collar + cyan gem
    drawLine(buf, w, h, 86, 170, 170, 170, 4, neonPurple);
    drawFilledEllipse(buf, w, h, 128, 175, 8, 8, neonCyan, outline);
    // Blush cheeks
    drawFilledEllipse(buf, w, h, 86, 134, 11, 6, blushPink);
    drawFilledEllipse(buf, w, h, 170, 134, 11, 6, blushPink);
    // Eyes
    if (pose.eyesClosed) {
        drawLine(buf, w, h, 88, 120, 106, 120, 2.5, outline);
        drawLine(buf, w, h, 150, 120, 168, 120, 2.5, outline);
    }
    else {
        drawFilledEllipse(buf, w, h, 98, 118, 10, 12, outline);
        drawFilledEllipse(buf, w, h, 158, 118, 10, 12, outline);
        drawFilledEllipse(buf, w, h, 95, 114, 3.5, 4, neonCyan);
        drawFilledEllipse(buf, w, h, 155, 114, 3.5, 4, neonCyan);
        drawFilledEllipse(buf, w, h, 101, 122, 2, 2, [255, 255, 255, 230]);
        drawFilledEllipse(buf, w, h, 161, 122, 2, 2, [255, 255, 255, 230]);
    }
    // Cute cat ":3" mouth
    drawLine(buf, w, h, 118, 133, 128, 138, 2, outline);
    drawLine(buf, w, h, 128, 138, 138, 133, 2, outline);
    if (pose.happyMouth) {
        drawFilledEllipse(buf, w, h, 128, 142, 5, 4, [244, 114, 182, 230]);
    }
    // Whiskers
    drawLine(buf, w, h, 50, 124, 72, 127, 1.5, outline);
    drawLine(buf, w, h, 48, 134, 72, 134, 1.5, outline);
    drawLine(buf, w, h, 184, 127, 206, 124, 1.5, outline);
    drawLine(buf, w, h, 184, 134, 208, 134, 1.5, outline);
    // Subtle floating studio desk bar
    drawFilledEllipse(buf, w, h, 128, 214, 96, 14, deskDark, neonPurple);
    // Left Paw
    if (pose.leftPawDown) {
        drawFilledEllipse(buf, w, h, 84, 202, 18, 14, furBase, outline);
        drawFilledEllipse(buf, w, h, 84, 205, 7, 5, neonCyan);
    }
    else {
        drawFilledEllipse(buf, w, h, 78, 168, 17, 15, furBase, outline);
        drawFilledEllipse(buf, w, h, 78, 170, 6, 5, blushPink);
    }
    // Right Paw
    if (pose.rightPawDown) {
        drawFilledEllipse(buf, w, h, 172, 202, 18, 14, furBase, outline);
        drawFilledEllipse(buf, w, h, 172, 205, 7, 5, neonPurple);
    }
    else {
        drawFilledEllipse(buf, w, h, 178, 168, 17, 15, furBase, outline);
        drawFilledEllipse(buf, w, h, 178, 170, 6, 5, blushPink);
    }
    return (0, png_encoder_1.encodeRgbaToPng)(buf, w, h);
}
async function ensureDemoCharacterSeeded(store) {
    const existing = store.getCharacter(exports.DEMO_CHARACTER_ID);
    if (existing) {
        return existing;
    }
    const charDir = store.getCharacterDir(exports.DEMO_CHARACTER_ID);
    const assetsDir = node_path_1.default.join(charDir, 'assets');
    await promises_1.default.mkdir(assetsDir, { recursive: true });
    const frameSpecs = [
        {
            id: 'asset-idle',
            name: 'Astra Idle',
            file: 'astra_idle.png',
            pose: { leftPawDown: false, rightPawDown: false, eyesClosed: false, happyMouth: false },
        },
        {
            id: 'asset-blink',
            name: 'Astra Blink',
            file: 'astra_blink.png',
            pose: { leftPawDown: false, rightPawDown: false, eyesClosed: true, happyMouth: false },
        },
        {
            id: 'asset-tap-left',
            name: 'Astra Tap Left',
            file: 'astra_tap_left.png',
            pose: { leftPawDown: true, rightPawDown: false, eyesClosed: false, happyMouth: true },
        },
        {
            id: 'asset-tap-right',
            name: 'Astra Tap Right',
            file: 'astra_tap_right.png',
            pose: { leftPawDown: false, rightPawDown: true, eyesClosed: false, happyMouth: true },
        },
        {
            id: 'asset-both',
            name: 'Astra Both Paws',
            file: 'astra_both.png',
            pose: { leftPawDown: true, rightPawDown: true, eyesClosed: false, happyMouth: true },
        },
    ];
    const assets = [];
    for (const spec of frameSpecs) {
        const pngBuf = renderOriginalAstraCatPng(spec.pose);
        const outPath = node_path_1.default.join(assetsDir, spec.file);
        await promises_1.default.writeFile(outPath, pngBuf);
        assets.push({
            id: spec.id,
            name: spec.name,
            kind: 'sequence-frame',
            relativePath: `assets/${spec.file}`,
            mimeType: 'image/png',
            width: 256,
            height: 256,
            sha256: node_crypto_1.default.createHash('sha256').update(pngBuf).digest('hex'),
        });
    }
    const animations = [
        {
            id: 'demo-idle',
            name: 'Repouso & Piscada',
            stateType: 'Idle',
            layer: 'body',
            frames: [
                { id: 'f1', assetId: 'asset-idle', durationMs: 2600 },
                { id: 'f2', assetId: 'asset-blink', durationMs: 140 },
            ],
            durationMs: 2740,
            speed: 1,
            loop: true,
            priority: 10,
            activationConditions: {},
            transitionIn: { durationMs: 100, easing: 'easeOut', interruptible: true },
            transitionOut: { durationMs: 150, easing: 'easeInOut', returnToIdle: true, holdMs: 0 },
            proceduralMotion: {
                breatheAmpY: 4,
                breatheSpeed: 2.3,
                headTiltDeg: 1.5,
                blinkIntervalMs: 3200,
            },
        },
        {
            id: 'demo-typing',
            name: 'Digitação Alternada',
            stateType: 'Typing',
            layer: 'leftHand',
            frames: [
                { id: 't1', assetId: 'asset-tap-left', durationMs: 85, offsetY: 3, rotationDeg: -2 },
                { id: 't2', assetId: 'asset-tap-right', durationMs: 85, offsetY: 3, rotationDeg: 2 },
            ],
            durationMs: 170,
            speed: 1.1,
            loop: true,
            priority: 30,
            activationConditions: { keyGroup: 'any' },
            transitionIn: { durationMs: 40, easing: 'easeOut', interruptible: true },
            transitionOut: { durationMs: 140, easing: 'easeInOut', returnToIdle: true, holdMs: 220 },
            proceduralMotion: { bounceOnTrigger: 5 },
        },
        {
            id: 'demo-fast-typing',
            name: 'Digitação Turbo',
            stateType: 'FastTyping',
            layer: 'leftHand',
            frames: [
                { id: 'ft1', assetId: 'asset-tap-left', durationMs: 55, offsetY: 5, rotationDeg: -4 },
                { id: 'ft2', assetId: 'asset-both', durationMs: 55, offsetY: 6, scaleX: 1.03, scaleY: 0.96 },
                { id: 'ft3', assetId: 'asset-tap-right', durationMs: 55, offsetY: 5, rotationDeg: 4 },
            ],
            durationMs: 165,
            speed: 1.5,
            loop: true,
            priority: 45,
            activationConditions: { minTypingCpm: 210 },
            transitionIn: { durationMs: 30, easing: 'spring', interruptible: true },
            transitionOut: { durationMs: 160, easing: 'easeInOut', returnToIdle: true, holdMs: 260 },
            proceduralMotion: { bounceOnTrigger: 8 },
        },
        {
            id: 'demo-mouse-move',
            name: 'Acompanhar Cursor',
            stateType: 'MouseMovement',
            layer: 'rightHand',
            frames: [
                { id: 'mm1', assetId: 'asset-tap-right', durationMs: 140 },
            ],
            durationMs: 140,
            speed: 1,
            loop: true,
            priority: 22,
            activationConditions: { followCursor: true, cursorTrackStrength: 14 },
            transitionIn: { durationMs: 50, easing: 'easeOut', interruptible: true },
            transitionOut: { durationMs: 180, easing: 'easeInOut', returnToIdle: true, holdMs: 280 },
            proceduralMotion: { cursorFollowX: 14, cursorFollowY: 9 },
        },
        {
            id: 'demo-mouse-click',
            name: 'Clique do Mouse',
            stateType: 'MouseClick',
            layer: 'rightHand',
            frames: [
                { id: 'mc1', assetId: 'asset-both', durationMs: 110, offsetY: 6, scaleX: 1.04, scaleY: 0.94 },
            ],
            durationMs: 110,
            speed: 1,
            loop: false,
            priority: 55,
            activationConditions: { mouseButton: 'any' },
            transitionIn: { durationMs: 25, easing: 'easeOut', interruptible: true },
            transitionOut: { durationMs: 130, easing: 'easeInOut', returnToIdle: true, holdMs: 180 },
            proceduralMotion: { bounceOnTrigger: 6, cursorFollowX: 8, cursorFollowY: 5 },
        },
    ];
    const now = new Date().toISOString();
    const demoProject = {
        id: exports.DEMO_CHARACTER_ID,
        schemaVersion: types_1.PROJECT_SCHEMA_VERSION,
        name: 'Astra Cat (Demo)',
        description: 'Mascote original integrado do BongoCat Studio com animações de repouso, digitação, digitação rápida e reação ao mouse.',
        author: 'BongoCat Studio',
        version: '1.0.1',
        modelType: 'sequence',
        createdAt: now,
        updatedAt: now,
        previewAssetId: 'asset-idle',
        renderConfig: { ...schemas_1.DEFAULT_RENDER_CONFIG },
        assets,
        animations,
        inputBindings: [
            {
                id: 'demo-bind-key',
                enabled: true,
                eventType: 'key_press',
                targetStateId: 'demo-typing',
                targetLayer: 'leftHand',
                cooldownMs: 30,
            },
            {
                id: 'demo-bind-fast',
                enabled: true,
                eventType: 'fast_typing',
                targetStateId: 'demo-fast-typing',
                targetLayer: 'leftHand',
                cooldownMs: 25,
            },
            {
                id: 'demo-bind-move',
                enabled: true,
                eventType: 'mouse_move',
                targetStateId: 'demo-mouse-move',
                targetLayer: 'rightHand',
                cooldownMs: 24,
            },
            {
                id: 'demo-bind-lclick',
                enabled: true,
                eventType: 'mouse_left_click',
                targetStateId: 'demo-mouse-click',
                targetLayer: 'rightHand',
                cooldownMs: 35,
            },
            {
                id: 'demo-bind-rclick',
                enabled: true,
                eventType: 'mouse_right_click',
                targetStateId: 'demo-mouse-click',
                targetLayer: 'rightHand',
                cooldownMs: 35,
            },
        ],
    };
    return store.saveCharacter(demoProject, { isDemo: true });
}
//# sourceMappingURL=demo-seed.js.map