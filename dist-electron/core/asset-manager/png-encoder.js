"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.encodeRgbaToPng = encodeRgbaToPng;
const node_zlib_1 = __importDefault(require("node:zlib"));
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
    const crcInput = Buffer.concat([typeBytes, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([len, typeBytes, data, crc]);
}
/**
 * Encodes an RGBA pixel buffer (width * height * 4 bytes) into a valid PNG buffer
 * preserving full 8-bit transparency.
 */
function encodeRgbaToPng(rgba, width, height) {
    if (width <= 0 || height <= 0) {
        throw new Error(`Dimensões inválidas para PNG: ${width}x${height}`);
    }
    const expected = width * height * 4;
    if (rgba.length !== expected) {
        throw new Error(`Buffer RGBA inválido: esperado ${expected} bytes, recebido ${rgba.length}.`);
    }
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // color type RGBA
    ihdr[10] = 0; // compression
    ihdr[11] = 0; // filter
    ihdr[12] = 0; // interlace
    const stride = width * 4;
    const raw = Buffer.alloc(height * (stride + 1));
    for (let y = 0; y < height; y++) {
        const rowStart = y * (stride + 1);
        raw[rowStart] = 0; // filter type 0 (None)
        const srcOffset = y * stride;
        for (let i = 0; i < stride; i++) {
            raw[rowStart + 1 + i] = rgba[srcOffset + i];
        }
    }
    const compressed = node_zlib_1.default.deflateSync(raw, { level: 6 });
    return Buffer.concat([
        signature,
        makeChunk('IHDR', ihdr),
        makeChunk('IDAT', compressed),
        makeChunk('IEND', Buffer.alloc(0)),
    ]);
}
//# sourceMappingURL=png-encoder.js.map