// Hafif SVG grafikleri (harici kütüphane yok).
import { diffDays, fmt, formatDate } from '../core/calc.js';
import { h, svg } from './dom.js';

const W = 340;

function scale(values, height, pad) {
  let min = Math.min(...values), max = Math.max(...values);
  const m = (max - min) * 0.1 || 1;
  min -= m; max += m;
  return { min, max, y: v => height - pad - ((v - min) / (max - min)) * (height - 2 * pad) };
}

const gridLines = (s, left) => [s.min, (s.min + s.max) / 2, s.max].map(v => [
  svg('line', { class: 'grid', x1: left, x2: W, y1: s.y(v), y2: s.y(v) }),
  svg('text', { class: 'axis', x: left - 4, y: s.y(v) + 4, 'text-anchor': 'end' }, fmt(v, 0)),
]);

const goalLine = (s, left, goal) => goal != null && [
  svg('line', { class: 'goal', x1: left, x2: W, y1: s.y(goal), y2: s.y(goal) }),
  svg('text', { class: 'axis', x: W, y: s.y(goal) - 4, 'text-anchor': 'end' }, `Hedef ${fmt(goal)}`),
];

/** points: [{date, y, cls?}], trend: hareketli ortalama. mini: eksensiz küçük grafik. */
export function lineChart({ points, trend, goal, unit, mini, label }) {
  const height = mini ? 56 : 220, left = mini ? 4 : 32, pad = mini ? 6 : 14;
  const s = scale([...points.map(p => p.y), ...(goal != null && !mini ? [goal] : [])], height, pad);
  const span = diffDays(points.at(-1).date, points[0].date);
  const x = date => (span ? left + 6 + (diffDays(date, points[0].date) / span) * (W - left - 12) : (left + W) / 2);
  const path = list => list.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${s.y(p.y).toFixed(1)}`).join('');
  const marker = svg('circle', { class: 'marker', r: 7, cx: -20, cy: -20 });
  const root = svg('svg', { viewBox: `0 0 ${W} ${height}`, class: `chart ${trend ? 'has-trend' : ''}`, role: 'img', 'aria-label': label },
    !mini && gridLines(s, left),
    !mini && goalLine(s, left, goal),
    svg('path', { class: 'raw', d: path(points) }),
    trend && svg('path', { class: 'trend', d: path(trend) }),
    points.map(p => svg('circle', { class: `dot ${p.cls ?? ''}`, cx: x(p.date), cy: s.y(p.y), r: mini ? 2.5 : 3.5 })),
    marker);
  if (mini) return root;

  const info = h('p', { class: 'chart-info', 'aria-live': 'polite' }, 'Bir noktaya dokun');
  root.addEventListener('pointerdown', e => {
    const box = root.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = points.reduce((best, p, j) => (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px) ? j : best), 0);
    const p = points[i];
    marker.setAttribute('cx', x(p.date));
    marker.setAttribute('cy', s.y(p.y));
    info.textContent = `${formatDate(p.date)}: ${fmt(p.y)} ${unit}${trend ? ` · 7 günlük ort. ${fmt(trend[i].y, 1)}` : ''}`;
  });
  return h('div', {}, root,
    h('div', { class: 'axis-dates' }, h('span', {}, formatDate(points[0].date)), span > 0 && h('span', {}, formatDate(points.at(-1).date))),
    info);
}

/** bars: [{label, y, title}] */
export function barChart({ bars, goal, label }) {
  const height = 180, left = 36, pad = 18;
  const max = Math.max(...bars.map(b => b.y), goal ?? 0, 100) * 1.15;
  const y = v => height - pad - (v / max) * (height - pad - 8);
  const s = { y, min: 0, max };
  const step = (W - left) / bars.length;
  return svg('svg', { viewBox: `0 0 ${W} ${height}`, class: 'chart', role: 'img', 'aria-label': label },
    gridLines(s, left),
    bars.map((b, i) => [
      b.y > 0 && svg('rect', { class: 'column', x: left + i * step + 7, width: step - 14, y: y(b.y), height: y(0) - y(b.y), rx: 5 }, svg('title', {}, b.title)),
      svg('text', { class: 'axis', x: left + i * step + step / 2, y: height - 3, 'text-anchor': 'middle' }, b.label),
    ]),
    goalLine(s, left, goal));
}
