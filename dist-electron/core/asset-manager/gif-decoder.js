"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decodeGifToPngFrames = decodeGifToPngFrames;
const gifuct_js_1 = require("gifuct-js");
const image_validator_1 = require("./image-validator");
const png_encoder_1 = require("./png-encoder");
/**
 * Decodes an animated GIF into full-canvas RGBA PNG frames,
 * preserving transparency, disposal methods, frame order, and frame durations.
 */
function decodeGifToPngFrames(gifBuffer) {
    const info = (0, image_validator_1.validateImageBuffer)(gifBuffer, 'gif');
    const arrayBuf = Uint8Array.from(gifBuffer).buffer;
    const parsed = (0, gifuct_js_1.parseGIF)(arrayBuf);
    const rawFrames = (0, gifuct_js_1.decompressFrames)(parsed, true);
    if (!rawFrames || rawFrames.length === 0) {
        throw new Error('O arquivo GIF não contém frames decodificáveis.');
    }
    const width = parsed.lsd.width || info.width;
    const height = parsed.lsd.height || info.height;
    const canvas = new Uint8ClampedArray(width * height * 4);
    let previousCanvas = new Uint8ClampedArray(width * height * 4);
    const frames = [];
    for (let idx = 0; idx < rawFrames.length; idx++) {
        const frame = rawFrames[idx];
        if (frame.disposalType === 3) {
            previousCanvas = new Uint8ClampedArray(canvas);
        }
        const { left, top, width: patchW, height: patchH } = frame.dims;
        const patch = frame.patch;
        for (let py = 0; py < patchH; py++) {
            const destY = top + py;
            if (destY < 0 || destY >= height)
                continue;
            for (let px = 0; px < patchW; px++) {
                const destX = left + px;
                if (destX < 0 || destX >= width)
                    continue;
                const srcIdx = (py * patchW + px) * 4;
                const alpha = patch[srcIdx + 3];
                if (alpha === 0)
                    continue;
                const dstIdx = (destY * width + destX) * 4;
                canvas[dstIdx] = patch[srcIdx];
                canvas[dstIdx + 1] = patch[srcIdx + 1];
                canvas[dstIdx + 2] = patch[srcIdx + 2];
                canvas[dstIdx + 3] = alpha;
            }
        }
        const pngBuffer = (0, png_encoder_1.encodeRgbaToPng)(canvas, width, height);
        // gifuct-js returns delay already in ms in v2, or centiseconds depending on stream; handle both safely
        const rawDelay = typeof frame.delay === 'number' ? frame.delay : 100;
        const delayMs = rawDelay <= 0 ? 100 : rawDelay < 15 ? rawDelay * 10 : rawDelay;
        frames.push({
            index: idx,
            delayMs: Math.max(20, delayMs),
            width,
            height,
            pngBuffer,
        });
        // Apply disposal method for the next frame
        if (frame.disposalType === 2) {
            for (let py = 0; py < patchH; py++) {
                const destY = top + py;
                if (destY < 0 || destY >= height)
                    continue;
                for (let px = 0; px < patchW; px++) {
                    const destX = left + px;
                    if (destX < 0 || destX >= width)
                        continue;
                    const dstIdx = (destY * width + destX) * 4;
                    canvas[dstIdx] = 0;
                    canvas[dstIdx + 1] = 0;
                    canvas[dstIdx + 2] = 0;
                    canvas[dstIdx + 3] = 0;
                }
            }
        }
        else if (frame.disposalType === 3) {
            canvas.set(previousCanvas);
        }
    }
    return {
        width,
        height,
        frameCount: frames.length,
        frames,
    };
}
//# sourceMappingURL=gif-decoder.js.map