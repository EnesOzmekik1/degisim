// Saf hesap fonksiyonları: DOM ve veritabanı yok, node --test ile sınanır.
import { DIET_SCALE } from '../config.js';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const pad = n => String(n).padStart(2, '0');
const utc = s => Date.parse(`${s}T00:00:00Z`);

export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((utc(a) - utc(b)) / 864e5);
export const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(utc(s)) && addDays(s, 0) === s;
export const weekStart = s => addDays(s, -((new Date(utc(s)).getUTCDay() + 6) % 7));
export const formatDate = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

export function parseNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v ?? '').trim().replace(',', '.');
  return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : null;
}
export const fmt = (n, d = 2) => n.toLocaleString('tr-TR', { maximumFractionDigits: d, useGrouping: false });
export function signed(n, d = 2) {
  const r = Number(n.toFixed(d));
  return (r > 0 ? '+' : r < 0 ? '−' : '') + fmt(Math.abs(r), d);
}

export const byDate = (a, b) => a.date.localeCompare(b.date);
export const average = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

/** Diyetisyen tartısı kaydını ev tartısına çevirir (diff = diyetisyen − ev). */
export const normalizeKg = (w, diff) => (w.scale === DIET_SCALE ? w.kg - diff : w.kg);
export const points = (weights, diff, normalize = true) =>
  [...weights].sort(byDate).map(w => ({ date: w.date, y: normalize ? normalizeKg(w, diff) : w.kg, w }));

/** Son `days` takvim gününün (bitiş dahil) ortalaması. */
export const windowAverage = (pts, end, days = 7) =>
  average(pts.filter(p => { const d = diffDays(end, p.date); return d >= 0 && d < days; }).map(p => p.y));
export const movingAverage = (pts, days = 7) => pts.map(p => ({ date: p.date, y: windowAverage(pts, p.date, days) }));

/** Üst üste kayıt yapılan hafta sayısı. Bu hafta henüz boşsa seri bozulmuş sayılmaz. */
export function streak(dates, now) {
  const weeks = [...new Set(dates.map(weekStart))].sort();
  let best = 0, run = 0, prev = null;
  for (const w of weeks) {
    run = prev && diffDays(w, prev) === 7 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = w;
  }
  const alive = prev && diffDays(weekStart(now), prev) <= 7;
  return { current: alive ? run : 0, best };
}

/** Mifflin-St Jeor */
export const bmr = ({ sex, kg, cm, age }) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161);

export function calorieTarget({ sex, kg, cm, age, activity, deficit }) {
  const base = bmr({ sex, kg, cm, age });
  const tdee = base * activity;
  const maxDeficit = (0.01 * kg * 7700) / 7; // haftada en fazla vücut ağırlığının %1'i
  const floor = sex === 'male' ? 1500 : 1200;
  const raw = tdee - Math.min(deficit, maxDeficit);
  return {
    bmr: Math.round(base), tdee: Math.round(tdee), target: Math.round(Math.max(raw, floor)),
    floored: raw < floor, capped: deficit > maxDeficit,
  };
}

/** Ölçü alanının tarih sıralı değerleri */
export const fieldPoints = (measures, name) =>
  [...measures].sort(byDate).filter(m => m.values[name] != null).map(m => ({ date: m.date, y: m.values[name] }));

export const progress = (start, current, goal) =>
  goal == null || goal === start ? null : Math.min(1, Math.max(0, (current - start) / (goal - start)));

/** Kazanılmış tüm dönüm noktalarının kimlikleri */
export function milestones({ weights, measures, dates, diff, goalKg, now }) {
  const ids = [];
  const pts = points(weights, diff);
  if (pts.length > 1) {
    const start = pts[0].y;
    const low = Math.min(...pts.map(p => p.y));
    for (let kg = 1; kg <= Math.floor(start - low + 1e-9); kg++) ids.push(`kg-${kg}`);
    const done = progress(start, pts.at(-1).y, goalKg);
    for (const pct of [25, 50, 75, 100]) if (done != null && done * 100 >= pct - 1e-9) ids.push(`hedef-${pct}`);
  }
  for (const name of new Set(measures.flatMap(m => Object.keys(m.values)))) {
    const p = fieldPoints(measures, name);
    if (p.length && p[0].y - Math.min(...p.map(x => x.y)) >= 5 - 1e-9) ids.push(`cm-${name}`);
  }
  const { best } = streak(dates, now);
  for (const n of [4, 8, 12]) if (best >= n) ids.push(`hafta-${n}`);
  return ids;
}

export function badgeInfo(id) {
  const [type, ...rest] = id.split('-');
  const v = rest.join('-');
  if (type === 'kg') return { emoji: '🌟', title: `−${v} kg` };
  if (type === 'hedef') return { emoji: v === '100' ? '🏆' : '🎯', title: v === '100' ? 'Hedefine ulaştın!' : `Hedefin %${v}'i tamam` };
  if (type === 'cm') return { emoji: '📏', title: `${v}: −5 cm` };
  return { emoji: '🔥', title: `${v} hafta düzenli kayıt` };
}
