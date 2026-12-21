import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([len, typeBytes, data, crc]);
}

function encodePng(rgba, width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    const srcOffset = y * stride;
    for (let i = 0; i < stride; i++) {
      raw[rowStart + 1 + i] = rgba[srcOffset + i];
    }
  }
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blend(buf, w, h, x, y, r, g, b, a) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= w || iy >= h || a <= 0) return;
  const idx = (iy * w + ix) * 4;
  const sa = a / 255;
  const da = buf[idx + 3] / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 0) return;
  buf[idx] = Math.round((r * sa + buf[idx] * da * (1 - sa)) / oa);
  buf[idx + 1] = Math.round((g * sa + buf[idx + 1] * da * (1 - sa)) / oa);
  buf[idx + 2] = Math.round((b * sa + buf[idx + 2] * da * (1 - sa)) / oa);
  buf[idx + 3] = Math.round(oa * 255);
}

function fillRoundedRect(buf, size, pad, radius, color) {
  const min = pad;
  const max = size - 1 - pad;
  for (let y = min; y <= max; y++) {
    for (let x = min; x <= max; x++) {
      const cx = Math.max(min + radius, Math.min(max - radius, x));
      const cy = Math.max(min + radius, Math.min(max - radius, y));
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= radius) {
        blend(buf, size, size, x, y, color[0], color[1], color[2], color[3]);
      }
    }
  }
}

function fillEllipse(buf, size, cx, cy, rx, ry, color) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) {
        blend(buf, size, size, x, y, color[0], color[1], color[2], color[3]);
      }
    }
  }
}

function fillTriangle(buf, size, p1, p2, p3, color) {
  const minX = Math.floor(Math.min(p1[0], p2[0], p3[0]));
  const maxX = Math.ceil(Math.max(p1[0], p2[0], p3[0]));
  const minY = Math.floor(Math.min(p1[1], p2[1], p3[1]));
  const maxY = Math.ceil(Math.max(p1[1], p2[1], p3[1]));
  const sign = (ax, ay, bx, by, cx, cy) => (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d1 = sign(x, y, p1[0], p1[1], p2[0], p2[1]);
      const d2 = sign(x, y, p2[0], p2[1], p3[0], p3[1]);
      const d3 = sign(x, y, p3[0], p3[1], p1[0], p1[1]);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) {
        blend(buf, size, size, x, y, color[0], color[1], color[2], color[3]);
      }
    }
  }
}

function drawLine(buf, size, x0, y0, x1, y1, thickness, color) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillEllipse(buf, size, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, thickness, thickness, color);
  }
}

function renderStudioIcon(size) {
  const buf = new Uint8ClampedArray(size * size * 4);
  const s = (v) => (v / 256) * size;

  // Rounded dark studio badge
  fillRoundedRect(buf, size, Math.round(s(8)), s(48), [124, 58, 237, 255]);
  fillRoundedRect(buf, size, Math.round(s(14)), s(44), [8, 11, 20, 255]);

  // Subtle cyan top glow ring
  fillEllipse(buf, size, s(128), s(136), s(88), s(78), [21, 28, 44, 255]);

  // Cat ears
  fillTriangle(buf, size, [s(52), s(112)], [s(72), s(36)], [s(110), s(84)], [248, 250, 252, 255]);
  fillTriangle(buf, size, [s(64), s(102)], [s(76), s(52)], [s(100), s(84)], [124, 58, 237, 255]);

  fillTriangle(buf, size, [s(204), s(112)], [s(184), s(36)], [s(146), s(84)], [248, 250, 252, 255]);
  fillTriangle(buf, size, [s(192), s(102)], [s(180), s(52)], [s(156), s(84)], [34, 211, 238, 255]);

  // Head
  fillEllipse(buf, size, s(128), s(134), s(78), s(60), [248, 250, 252, 255]);

  // Eyes
  fillEllipse(buf, size, s(96), s(128), s(11), s(14), [15, 23, 42, 255]);
  fillEllipse(buf, size, s(160), s(128), s(11), s(14), [15, 23, 42, 255]);
  fillEllipse(buf, size, s(93), s(124), s(4.5), s(5), [34, 211, 238, 255]);
  fillEllipse(buf, size, s(157), s(124), s(4.5), s(5), [34, 211, 238, 255]);

  // Mouth ":3"
  drawLine(buf, size, s(116), s(146), s(128), s(153), Math.max(1, s(2.5)), [15, 23, 42, 255]);
  drawLine(buf, size, s(128), s(153), s(140), s(146), Math.max(1, s(2.5)), [15, 23, 42, 255]);

  // Desk & paws
  fillRoundedRect(buf, size, Math.round(s(36)), s(10), [0, 0, 0, 0]);
  fillEllipse(buf, size, s(128), s(206), s(90), s(14), [124, 58, 237, 255]);
  fillEllipse(buf, size, s(78), s(192), s(22), s(16), [248, 250, 252, 255]);
  fillEllipse(buf, size, s(178), s(192), s(22), s(16), [248, 250, 252, 255]);
  fillEllipse(buf, size, s(78), s(194), s(8), s(6), [34, 211, 238, 255]);
  fillEllipse(buf, size, s(178), s(194), s(8), s(6), [124, 58, 237, 255]);

  return encodePng(buf, size, size);
}

function buildIcoFromPngs(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bpp
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

const outDir = path.resolve('assets');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.resolve('characters'), { recursive: true });
fs.writeFileSync(path.resolve('characters', '.gitkeep'), '');

const png256 = renderStudioIcon(256);
const png48 = renderStudioIcon(48);
const png32 = renderStudioIcon(32);
const png16 = renderStudioIcon(16);

fs.writeFileSync(path.join(outDir, 'icon.png'), png256);
fs.writeFileSync(path.join(outDir, 'tray-icon.png'), png32);
fs.writeFileSync(
  path.join(outDir, 'icon.ico'),
  buildIcoFromPngs([
    { size: 16, png: png16 },
    { size: 32, png: png32 },
    { size: 48, png: png48 },
    { size: 256, png: png256 },
  ])
);

console.log('Generated assets/icon.png, assets/tray-icon.png, assets/icon.ico');
