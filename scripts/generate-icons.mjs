#!/usr/bin/env node
/**
 * Genera los iconos oficiales de ARKASTIM sin dependencias externas:
 * rasterizador propio -> supersampling -> PNG (zlib) + ICO + SVG.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('public');
const ICONS_DIR = path.join(OUT_DIR, 'icons');

const clampByte = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const lerp = (a, b, t) => a + (b - a) * t;

class Raster {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  blend(x, y, color) {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const [r, g, b, a = 1] = color;
    const i = (py * this.w + px) * 4;
    const inv = 1 - a;
    this.data[i] = clampByte(r * a + this.data[i] * inv);
    this.data[i + 1] = clampByte(g * a + this.data[i + 1] * inv);
    this.data[i + 2] = clampByte(b * a + this.data[i + 2] * inv);
    this.data[i + 3] = 255;
  }

  add(x, y, color, strength) {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const [r, g, b] = color;
    const i = (py * this.w + px) * 4;
    this.data[i] = clampByte(this.data[i] + r * strength);
    this.data[i + 1] = clampByte(this.data[i + 1] + g * strength);
    this.data[i + 2] = clampByte(this.data[i + 2] + b * strength);
    this.data[i + 3] = 255;
  }

  rect(x, y, w, h, color) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) this.blend(px, py, color);
    }
  }

  roundedRect(x, y, w, h, radius, color) {
    const r = Math.min(radius, w / 2, h / 2);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const halfW = w / 2;
    const halfH = h / 2;
    for (let py = Math.max(0, Math.floor(y)); py < Math.min(this.h, Math.ceil(y + h)); py++) {
      for (let px = Math.max(0, Math.floor(x)); px < Math.min(this.w, Math.ceil(x + w)); px++) {
        const dx = Math.max(Math.abs(px + 0.5 - cx) - (halfW - r), 0);
        const dy = Math.max(Math.abs(py + 0.5 - cy) - (halfH - r), 0);
        if (dx * dx + dy * dy <= r * r) this.blend(px, py, color);
      }
    }
  }

  circle(cx, cy, radius, color) {
    const r2 = radius * radius;
    for (let py = Math.max(0, Math.floor(cy - radius)); py < Math.min(this.h, Math.ceil(cy + radius)); py++) {
      for (let px = Math.max(0, Math.floor(cx - radius)); px < Math.min(this.w, Math.ceil(cx + radius)); px++) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) this.blend(px, py, color);
      }
    }
  }

  glow(cx, cy, radius, color, strength = 1) {
    for (let py = Math.max(0, Math.floor(cy - radius)); py < Math.min(this.h, Math.ceil(cy + radius)); py++) {
      for (let px = Math.max(0, Math.floor(cx - radius)); px < Math.min(this.w, Math.ceil(cx + radius)); px++) {
        const dist = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
        if (dist > radius) continue;
        const t = 1 - dist / radius;
        this.add(px, py, color, t * t * strength);
      }
    }
  }

  gradientBackground(top, bottom) {
    for (let y = 0; y < this.h; y++) {
      const t = y / Math.max(1, this.h - 1);
      const color = [lerp(top[0], bottom[0], t), lerp(top[1], bottom[1], t), lerp(top[2], bottom[2], t), 1];
      for (let x = 0; x < this.w; x++) this.blend(x, y, color);
    }
  }
}

function downsample(source, targetSize) {
  const factor = source.w / targetSize;
  if (!Number.isInteger(factor)) throw new Error('El factor de muestreo debe ser entero');
  const out = new Uint8ClampedArray(targetSize * targetSize * 4);
  for (let y = 0; y < targetSize; y++) {
    for (let x = 0; x < targetSize; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < factor; sy++) {
        for (let sx = 0; sx < factor; sx++) {
          const i = ((y * factor + sy) * source.w + (x * factor + sx)) * 4;
          r += source.data[i];
          g += source.data[i + 1];
          b += source.data[i + 2];
          a += source.data[i + 3];
        }
      }
      const count = factor * factor;
      const o = (y * targetSize + x) * 4;
      out[o] = r / count;
      out[o + 1] = g / count;
      out[o + 2] = b / count;
      out[o + 3] = a / count;
    }
  }
  return out;
}

let crcTable = null;
function crc32(buffer) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function drawIcon(size, supersample) {
  const s = size * supersample;
  const raster = new Raster(s, s);
  const u = (n) => n * s;

  raster.gradientBackground([5, 8, 18], [17, 25, 54]);
  raster.glow(u(0.5), u(0.34), u(0.58), [124, 108, 255], 0.55);
  raster.glow(u(0.16), u(0.12), u(0.4), [255, 95, 210], 0.28);
  raster.glow(u(0.9), u(0.8), u(0.45), [57, 213, 255], 0.2);

  // Rejilla sutil
  const gridStep = s / 16;
  for (let i = 0; i <= 16; i++) {
    const p = Math.round(i * gridStep);
    for (let k = 0; k < s; k++) {
      raster.blend(p, k, [57, 213, 255, 0.055]);
      raster.blend(k, p, [57, 213, 255, 0.055]);
    }
  }

  // Ladrillos
  const cols = size <= 64 ? 3 : 4;
  const rows = size <= 64 ? 2 : 3;
  const marginX = u(0.15);
  const areaW = u(0.7);
  const gap = u(0.026);
  const brickW = (areaW - gap * (cols - 1)) / cols;
  const brickH = u(0.112);
  const top = u(0.17);
  const rowGap = u(0.028);
  const palette = [
    [57, 213, 255],
    [255, 95, 210],
    [124, 108, 255],
    [255, 200, 87],
  ];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = marginX + col * (brickW + gap);
      const y = top + row * (brickH + rowGap);
      const color = palette[(row * 2 + col) % palette.length];
      raster.glow(x + brickW / 2, y + brickH / 2, brickW * 0.62, color, 0.28);
      raster.roundedRect(x, y, brickW, brickH, u(0.018), [...color, 0.96]);
      raster.roundedRect(x + brickW * 0.1, y + brickH * 0.16, brickW * 0.8, brickH * 0.2, u(0.008), [255, 255, 255, 0.38]);
      raster.roundedRect(x + brickW * 0.1, y + brickH * 0.62, brickW * 0.8, brickH * 0.12, u(0.006), [3, 8, 18, 0.28]);
    }
  }

  // Bola brillante
  const bx = u(0.5);
  const by = u(0.585);
  const br = u(0.075);
  raster.glow(bx, by, u(0.24), [57, 213, 255], 0.65);
  raster.circle(bx, by, br, [255, 255, 255, 1]);
  raster.circle(bx - br * 0.28, by - br * 0.3, br * 0.48, [255, 255, 255, 1]);

  // Paleta
  const pw = u(0.48);
  const ph = u(0.078);
  const px = (s - pw) / 2;
  const py = u(0.735);
  raster.glow(s / 2, py + ph / 2, u(0.34), [57, 213, 255], 0.5);
  raster.roundedRect(px, py, pw, ph, ph / 2, [57, 213, 255, 1]);
  raster.roundedRect(px + u(0.02), py + u(0.008), pw - u(0.04), ph * 0.42, ph * 0.2, [220, 252, 255, 0.95]);
  raster.roundedRect(px + u(0.02), py + ph * 0.6, pw - u(0.04), ph * 0.22, ph * 0.1, [21, 111, 190, 0.9]);

  // Chispas
  const sparks = [
    [0.2, 0.62],
    [0.82, 0.52],
    [0.76, 0.2],
    [0.3, 0.83],
  ];
  for (const [x, y] of sparks) {
    raster.glow(u(x), u(y), u(0.035), [255, 255, 255], 0.8);
  }

  return downsample(raster, size);
}

function writePng(file, size, rgba) {
  fs.writeFileSync(file, encodePng(size, rgba));
}

function makeIco(png) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry[0] = 32;
  entry[1] = 32;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(22, 12);
  return Buffer.concat([header, entry, png]);
}

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="ARKASTIM">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#050812"/><stop offset="1" stop-color="#111a36"/>
    </linearGradient>
    <linearGradient id="pad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#eafcff"/><stop offset="0.5" stop-color="#39d5ff"/><stop offset="1" stop-color="#1968b8"/>
    </linearGradient>
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="64" height="64" rx="12" fill="url(#bg)"/>
  <g opacity="0.35" stroke="#39d5ff" stroke-width="0.4">
    <path d="M0 16h64M0 32h64M0 48h64M16 0v64M32 0v64M48 0v64"/>
  </g>
  <g filter="url(#glow)">
    <rect x="12" y="14" width="9" height="8" rx="2" fill="#39d5ff"/>
    <rect x="23.5" y="14" width="9" height="8" rx="2" fill="#ff5fd2"/>
    <rect x="35" y="14" width="9" height="8" rx="2" fill="#7c6cff"/>
    <rect x="46.5" y="14" width="6" height="8" rx="2" fill="#ffc857"/>
    <rect x="12" y="24" width="9" height="8" rx="2" fill="#ffc857"/>
    <rect x="23.5" y="24" width="9" height="8" rx="2" fill="#39d5ff"/>
    <rect x="35" y="24" width="9" height="8" rx="2" fill="#ff5fd2"/>
    <rect x="46.5" y="24" width="6" height="8" rx="2" fill="#7c6cff"/>
    <circle cx="32" cy="38" r="4.2" fill="#ffffff"/>
    <rect x="17" y="47" width="30" height="5.5" rx="2.75" fill="url(#pad)"/>
  </g>
</svg>
`;

function main() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });

  const icon192 = drawIcon(192, 4);
  writePng(path.join(ICONS_DIR, 'icon-192.png'), 192, icon192);

  const icon512 = drawIcon(512, 2);
  writePng(path.join(ICONS_DIR, 'icon-512.png'), 512, icon512);

  const apple = drawIcon(180, 4);
  writePng(path.join(ICONS_DIR, 'apple-touch-icon.png'), 180, apple);

  const fav32 = drawIcon(32, 8);
  const favPng = encodePng(32, fav32);
  fs.writeFileSync(path.join(OUT_DIR, 'favicon.ico'), makeIco(favPng));

  fs.writeFileSync(path.join(ICONS_DIR, 'favicon.svg'), FAVICON_SVG);

  console.log('Iconos generados: icon-192.png, icon-512.png, apple-touch-icon.png, favicon.ico, favicon.svg');
}

main();
