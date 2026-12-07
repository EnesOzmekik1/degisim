// Simgeleri bağımlılıksız üretir: node tools/make-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function segment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

// Mor zemin üstünde aşağı inen yumuşak bir trend çizgisi ve son nokta
const LINE = [[0.22, 0.34], [0.38, 0.5], [0.52, 0.43], [0.76, 0.67]];

function pixel(x, y) {
  const background = mix([139, 92, 246], [76, 29, 149], (x + y) / 2);
  let d = Math.min(...LINE.slice(1).map((p, i) => segment(x, y, LINE[i], p))) - 0.035;
  d = Math.min(d, Math.hypot(x - 0.76, y - 0.67) - 0.075);
  return mix(background, [255, 255, 255], Math.max(0, Math.min(1, 0.5 - d * 400)));
}

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};

mkdirSync(new URL('../icons/', import.meta.url), { recursive: true });
for (const size of [180, 192, 512]) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      pixel((x + 0.5) / size, (y + 0.5) / size).forEach((v, i) => { raw[y * (size * 3 + 1) + 1 + x * 3 + i] = Math.round(v); });
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8); // 8 bit RGB
  writeFileSync(new URL(`../icons/icon-${size}.png`, import.meta.url),
    Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
