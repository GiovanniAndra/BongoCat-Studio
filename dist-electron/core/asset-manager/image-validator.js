"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPngBuffer = isPngBuffer;
exports.isJpegBuffer = isJpegBuffer;
exports.isGifBuffer = isGifBuffer;
exports.isWebpBuffer = isWebpBuffer;
exports.isSvgBuffer = isSvgBuffer;
exports.validateImageBuffer = validateImageBuffer;
const node_crypto_1 = __importDefault(require("node:crypto"));
const MAX_IMAGE_BYTES = 32 * 1024 * 1024; // 32 MB
function isPngBuffer(buf) {
    if (buf.length < 24)
        return false;
    return (buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a);
}
function isJpegBuffer(buf) {
    if (buf.length < 4)
        return false;
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}
function isGifBuffer(buf) {
    if (buf.length < 14)
        return false;
    const header = Buffer.from(buf.subarray(0, 6)).toString('ascii');
    return header === 'GIF87a' || header === 'GIF89a';
}
function isWebpBuffer(buf) {
    if (buf.length < 21)
        return false;
    const riff = Buffer.from(buf.subarray(0, 4)).toString('ascii');
    const webp = Buffer.from(buf.subarray(8, 12)).toString('ascii');
    return riff === 'RIFF' && webp === 'WEBP';
}
function isSvgBuffer(buf) {
    const head = Buffer.from(buf.subarray(0, Math.min(buf.length, 512)))
        .toString('utf-8')
        .trimStart()
        .toLowerCase();
    return head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'));
}
function validateAndMeasureSvg(buf) {
    const text = buf.toString('utf-8');
    if (/<script[\s>]/i.test(text) || /\bon[a-z]+\s*=/i.test(text) || /javascript:/i.test(text)) {
        throw new Error('SVG rejeitado por segurança: scripts ou handlers de evento não são permitidos.');
    }
    const wMatch = text.match(/\bwidth\s*=\s*["'](\d+(?:\.\d+)?)/i);
    const hMatch = text.match(/\bheight\s*=\s*["'](\d+(?:\.\d+)?)/i);
    let width = wMatch ? Math.round(Number(wMatch[1])) : 0;
    let height = hMatch ? Math.round(Number(hMatch[1])) : 0;
    if (width <= 0 || height <= 0) {
        const vb = text.match(/\bviewBox\s*=\s*["'][\d.\-]+\s+[\d.\-]+\s+([\d.]+)\s+([\d.]+)["']/i);
        if (vb) {
            width = Math.round(Number(vb[1])) || 256;
            height = Math.round(Number(vb[2])) || 256;
        }
    }
    return {
        width: Math.max(16, Math.min(4096, width || 256)),
        height: Math.max(16, Math.min(4096, height || 256)),
    };
}
function parseJpegDimensions(buf) {
    let offset = 2;
    while (offset + 4 <= buf.length) {
        if (buf[offset] !== 0xff) {
            offset++;
            continue;
        }
        const marker = buf[offset + 1];
        // Standalone markers without length
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
            offset += 2;
            continue;
        }
        if (offset + 4 > buf.length)
            break;
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2)
            break;
        const isSof = (marker >= 0xc0 && marker <= 0xc3) ||
            (marker >= 0xc5 && marker <= 0xc7) ||
            (marker >= 0xc9 && marker <= 0xcb) ||
            (marker >= 0xcd && marker <= 0xcf);
        if (isSof && offset + 9 <= buf.length) {
            const height = buf.readUInt16BE(offset + 5);
            const width = buf.readUInt16BE(offset + 7);
            return { width, height };
        }
        offset += 2 + segLen;
    }
    throw new Error('Arquivo JPEG corrompido ou sem cabeçalho SOF válido.');
}
function hasPngChunk(buf, targetType) {
    let offset = 8;
    while (offset + 12 <= buf.length) {
        const length = buf.readUInt32BE(offset);
        const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
        if (type === targetType)
            return true;
        if (type === 'IEND' || type === 'IDAT') {
            if (targetType === 'acTL' && type === 'IDAT')
                return false;
            if (type === 'IEND')
                return false;
        }
        offset += 12 + length;
    }
    return false;
}
function parseWebpDetails(buf) {
    let offset = 12;
    let width = 0;
    let height = 0;
    let isAnimated = false;
    while (offset + 8 <= buf.length) {
        const chunkId = buf.subarray(offset, offset + 4).toString('ascii');
        const chunkSize = buf.readUInt32LE(offset + 4);
        const dataOffset = offset + 8;
        if (chunkId === 'VP8X' && dataOffset + 10 <= buf.length) {
            const flags = buf[dataOffset];
            if ((flags & 0x02) !== 0)
                isAnimated = true;
            width = 1 + (buf[dataOffset + 4] | (buf[dataOffset + 5] << 8) | (buf[dataOffset + 6] << 16));
            height = 1 + (buf[dataOffset + 7] | (buf[dataOffset + 8] << 8) | (buf[dataOffset + 9] << 16));
        }
        else if (chunkId === 'VP8 ' && dataOffset + 10 <= buf.length && width === 0) {
            width = buf.readUInt16LE(dataOffset + 6) & 0x3fff;
            height = buf.readUInt16LE(dataOffset + 8) & 0x3fff;
        }
        else if (chunkId === 'VP8L' && dataOffset + 5 <= buf.length && width === 0) {
            const b0 = buf[dataOffset + 1];
            const b1 = buf[dataOffset + 2];
            const b2 = buf[dataOffset + 3];
            const b3 = buf[dataOffset + 4];
            width = 1 + (b0 | ((b1 & 0x3f) << 8));
            height = 1 + (((b1 & 0xc0) >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10));
        }
        else if (chunkId === 'ANIM') {
            isAnimated = true;
        }
        offset = dataOffset + chunkSize + (chunkSize % 2);
    }
    return { width, height, isAnimated };
}
function validateImageBuffer(buf, expectedFormat) {
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
        throw new Error('Arquivo de imagem vazio ou ilegível.');
    }
    if (buf.length > MAX_IMAGE_BYTES) {
        throw new Error(`Imagem excede o limite máximo permitido (${MAX_IMAGE_BYTES / (1024 * 1024)} MB).`);
    }
    const sha256 = node_crypto_1.default.createHash('sha256').update(buf).digest('hex');
    if (isPngBuffer(buf)) {
        const ihdrType = buf.subarray(12, 16).toString('ascii');
        if (ihdrType !== 'IHDR') {
            throw new Error('Arquivo PNG corrompido: chunk IHDR ausente.');
        }
        const width = buf.readUInt32BE(16);
        const height = buf.readUInt32BE(20);
        if (width <= 0 || height <= 0 || width > 16384 || height > 16384) {
            throw new Error(`Dimensões PNG inválidas: ${width}x${height}.`);
        }
        const isApng = hasPngChunk(buf, 'acTL');
        const actualFormat = isApng ? 'apng' : 'png';
        if (expectedFormat === 'apng' && !isApng) {
            throw new Error('O arquivo PNG selecionado não possui chunk de animação APNG (acTL).');
        }
        if (expectedFormat && expectedFormat !== 'png' && expectedFormat !== 'apng') {
            throw new Error(`Formato esperado: ${expectedFormat.toUpperCase()}, mas o arquivo é PNG.`);
        }
        return {
            format: actualFormat,
            isAnimated: isApng,
            mimeType: isApng ? 'image/apng' : 'image/png',
            width,
            height,
            byteLength: buf.length,
            sha256,
        };
    }
    if (isJpegBuffer(buf)) {
        if (expectedFormat && expectedFormat !== 'jpg' && expectedFormat !== 'png') {
            // allow expectedFormat === 'jpg' or unspecified; if 'png' was explicitly passed for spritesheet/static, reject only if strict
        }
        if (expectedFormat && expectedFormat !== 'jpg') {
            throw new Error(`Formato esperado: ${expectedFormat.toUpperCase()}, mas o arquivo é JPEG.`);
        }
        const { width, height } = parseJpegDimensions(buf);
        if (width <= 0 || height <= 0 || width > 16384 || height > 16384) {
            throw new Error(`Dimensões JPEG inválidas: ${width}x${height}.`);
        }
        return {
            format: 'jpg',
            isAnimated: false,
            mimeType: 'image/jpeg',
            width,
            height,
            byteLength: buf.length,
            sha256,
        };
    }
    if (isGifBuffer(buf)) {
        if (expectedFormat && expectedFormat !== 'gif') {
            throw new Error(`Formato esperado: ${expectedFormat.toUpperCase()}, mas o arquivo é GIF.`);
        }
        const width = buf.readUInt16LE(6);
        const height = buf.readUInt16LE(8);
        if (width <= 0 || height <= 0 || width > 8192 || height > 8192) {
            throw new Error(`Dimensões GIF inválidas: ${width}x${height}.`);
        }
        return {
            format: 'gif',
            isAnimated: true,
            mimeType: 'image/gif',
            width,
            height,
            byteLength: buf.length,
            sha256,
        };
    }
    if (isWebpBuffer(buf)) {
        if (expectedFormat && expectedFormat !== 'webp') {
            throw new Error(`Formato esperado: ${expectedFormat.toUpperCase()}, mas o arquivo é WebP.`);
        }
        const details = parseWebpDetails(buf);
        if (details.width <= 0 || details.height <= 0 || details.width > 16384 || details.height > 16384) {
            throw new Error(`Dimensões WebP inválidas: ${details.width}x${details.height}.`);
        }
        return {
            format: 'webp',
            isAnimated: details.isAnimated,
            mimeType: 'image/webp',
            width: details.width,
            height: details.height,
            byteLength: buf.length,
            sha256,
        };
    }
    if (isSvgBuffer(buf)) {
        if (expectedFormat && expectedFormat !== 'svg') {
            throw new Error(`Formato esperado: ${expectedFormat.toUpperCase()}, mas o arquivo é SVG.`);
        }
        const dims = validateAndMeasureSvg(buf);
        return {
            format: 'svg',
            isAnimated: false,
            mimeType: 'image/svg+xml',
            width: dims.width,
            height: dims.height,
            byteLength: buf.length,
            sha256,
        };
    }
    throw new Error('Formato de imagem não suportado. Apenas PNG, JPG/JPEG, SVG, APNG, GIF e WebP válidos são aceitos.');
}
//# sourceMappingURL=image-validator.js.map