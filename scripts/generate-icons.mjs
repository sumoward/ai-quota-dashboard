import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function drawIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const cornerR = size * 0.22;

  function insideRoundedRect(x, y) {
    const pad = size * 0.04;
    const min = pad;
    const max = size - 1 - pad;
    if (x < min || x > max || y < min || y > max) return false;
    const dx = Math.max(min + cornerR - x, 0, x - (max - cornerR));
    const dy = Math.max(min + cornerR - y, 0, y - (max - cornerR));
    return dx * dx + dy * dy <= cornerR * cornerR;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      if (!insideRoundedRect(x, y)) {
        buf[idx + 3] = 0;
        continue;
      }

      // Dark Tokyo Night background gradient (#161925 -> #1f2437)
      const t = (x + y) / (2 * size);
      let r = Math.round(22 + t * 14);
      let g = Math.round(25 + t * 17);
      let b = Math.round(39 + t * 22);

      // Subtle border glow
      const nx = (x - cx) / (size / 2);
      const ny = (y - cy) / (size / 2);
      const dist = Math.hypot(nx, ny);

      // Outer gauge arc (from 135deg to 45deg, i.e. bottom-left over top to bottom-right)
      const angle = Math.atan2(ny, nx); // -PI..PI
      const inRing = dist >= 0.50 && dist <= 0.68;
      // Exclude bottom gap (angle between 0.28*PI and 0.72*PI)
      const inGauge = inRing && !(angle > Math.PI * 0.26 && angle < Math.PI * 0.74);

      if (inGauge) {
        // Map angle from bottom-left (0.74*PI) clockwise to bottom-right (0.26*PI)
        let norm = angle - Math.PI * 0.74;
        if (norm < 0) norm += Math.PI * 2;
        const progress = norm / (Math.PI * 1.52);

        if (progress < 0.74) {
          // Cyan -> Emerald -> Amber gradient
          if (progress < 0.45) {
            r = 56;
            g = 189;
            b = 248; // sky-400
          } else {
            r = 52;
            g = 211;
            b = 153; // emerald-400
          }
        } else {
          // Unfilled track
          r = 51;
          g = 65;
          b = 85;
        }
      }

      // Center 3 vertical equalizer/spend bars
      const barWidth = 0.10;
      const barBottom = 0.34;
      const bars = [
        { x: -0.20, top: 0.02, color: [56, 189, 248] },
        { x: 0.0, top: -0.22, color: [167, 139, 250] },
        { x: 0.20, top: -0.08, color: [52, 211, 153] },
      ];
      for (const bar of bars) {
        if (Math.abs(nx - bar.x) <= barWidth / 2 && ny >= bar.top && ny <= barBottom) {
          [r, g, b] = bar.color;
        }
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }

  return encodePng(size, size, buf);
}

const outDir = resolve("public/icons");
mkdirSync(outDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), drawIcon(size));
}
console.log("Generated PNG icons in public/icons/");
