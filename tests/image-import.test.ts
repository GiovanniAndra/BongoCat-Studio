import { describe, expect, it } from 'vitest';
import {
  decodeGifToPngFrames,
  encodeRgbaToPng,
  validateImageBuffer,
} from '../src/core/asset-manager';

function buildMinimalAnimatedGif(): Buffer {
  // Minimal valid 2x2 GIF89a with 2 frames, GCE transparent index + distinct delays (10cs=100ms, 20cs=200ms)
  const bytes = [
    // Header: GIF89a
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
    // LSD: width=2, height=2, GCT flag=1 (size 2 colors), bg=0, aspect=0
    0x02, 0x00, 0x02, 0x00, 0x80, 0x00, 0x00,
    // Global Color Table: color 0 = transparent/black, color 1 = cyan (34, 211, 238)
    0x00, 0x00, 0x00, 0x22, 0xd3, 0xee,
    // Frame 1 Graphic Control Extension: disposal=2, transparent=1, delay=10 (100ms), transIdx=0
    0x21, 0xf9, 0x04, 0x09, 0x0a, 0x00, 0x00, 0x00,
    // Image Descriptor 1: 0,0, 2x2
    0x2c, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00,
    // LZW min code size=2, data: [1, 0, 1, 0]
    0x02, 0x02, 0x4c, 0x01, 0x00,
    // Frame 2 Graphic Control Extension: disposal=2, transparent=1, delay=20 (200ms), transIdx=0
    0x21, 0xf9, 0x04, 0x09, 0x14, 0x00, 0x00, 0x00,
    // Image Descriptor 2: 0,0, 2x2
    0x2c, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00,
    0x02, 0x02, 0x44, 0x01, 0x00,
    // Trailer
    0x3b,
  ];
  return Buffer.from(bytes);
}

describe('Image & GIF Importers', () => {
  it('validates a PNG buffer with RGBA transparency', () => {
    const rgba = new Uint8ClampedArray(4 * 4 * 4);
    rgba[0] = 124;
    rgba[1] = 58;
    rgba[2] = 237;
    rgba[3] = 255;
    const png = encodeRgbaToPng(rgba, 4, 4);

    const info = validateImageBuffer(png, 'png');
    expect(info.format).toBe('png');
    expect(info.width).toBe(4);
    expect(info.height).toBe(4);
    expect(info.sha256).toHaveLength(64);
  });

  it('rejects invalid image data', () => {
    expect(() => validateImageBuffer(Buffer.from('not-an-image'))).toThrow();
  });

  it('validates a minimal JPEG buffer with SOF0 dimensions', () => {
    // Minimal JPEG SOI + SOF0 (width=64, height=48) + EOI
    const jpeg = Buffer.from([
      0xff, 0xd8,
      0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x30, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00,
      0xff, 0xd9,
    ]);
    const info = validateImageBuffer(jpeg, 'jpg');
    expect(info.format).toBe('jpg');
    expect(info.mimeType).toBe('image/jpeg');
    expect(info.width).toBe(64);
    expect(info.height).toBe(48);
  });

  it('validates clean SVG and rejects SVG containing scripts', () => {
    const cleanSvg = Buffer.from('<svg width="128" height="128" xmlns="http://www.w3.org/2000/svg"><circle cx="64" cy="64" r="40"/></svg>');
    const info = validateImageBuffer(cleanSvg, 'svg');
    expect(info.format).toBe('svg');
    expect(info.mimeType).toBe('image/svg+xml');
    expect(info.width).toBe(128);

    const maliciousSvg = Buffer.from('<svg><script>alert(1)</script></svg>');
    expect(() => validateImageBuffer(maliciousSvg, 'svg')).toThrow();
  });

  it('decodes animated GIF frames preserving frame count, order, and delays', () => {
    const gifBuf = buildMinimalAnimatedGif();
    const decoded = decodeGifToPngFrames(gifBuf);

    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(2);
    expect(decoded.frameCount).toBe(2);
    expect(decoded.frames[0].index).toBe(0);
    expect(decoded.frames[1].index).toBe(1);
    expect(decoded.frames[0].delayMs).toBe(100);
    expect(decoded.frames[1].delayMs).toBe(200);

    const frame0Png = validateImageBuffer(decoded.frames[0].pngBuffer, 'png');
    expect(frame0Png.width).toBe(2);
    expect(frame0Png.height).toBe(2);
  });
});
