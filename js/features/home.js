import { addDays, byDate, diffDays, fieldPoints, fmt, formatDate, points, progress, signed, streak, today, windowAverage } from '../core/calc.js';
import { allDates, state } from '../db/store.js';
import { bar, button, card, empty, h } from '../ui/dom.js';
import { winForm } from './achievements.js';
import { backupNow } from './backup.js';
import { measureForm } from './measures.js';
import { weightForm } from './weight.js';

function alerts(refresh) {
  const out = [];
  const alert = (message, action, onclick) => out.push(h('div', { class: 'alert' }, h('span', {}, message), button(action, onclick)));
  const lastDate = list => [...list].sort(byDate).at(-1)?.date;
  const weight = lastDate(state.weights), measure = lastDate(state.measures);
  if (weight && diffDays(today(), weight) >= 3) alert(`${diffDays(today(), weight)} gündür tartılmadın. Hazır hissettiğinde buradayız 💜`, 'Tartı ekle', () => weightForm(refresh));
  if (measure && diffDays(today(), measure) >= 28) alert('Son ölçüden 4 hafta geçti, ölçü günü! 📏', 'Ölçü ekle', () => measureForm(refresh));
  if (allDates().length && diffDays(today(), state.lastBackup ?? state.since) >= 30) {
    alert(state.lastBackup ? 'Son yedekten 30 gün geçti.' : 'Henüz yedek almadın. Verilerin yalnızca bu telefonda.', 'Yedek al', () => backupNow(refresh));
  }
  return out;
}

function weightCards() {
  const { scaleDiff, goalKg } = state.settings;
  const pts = points(state.weights, scaleDiff);
  if (!pts.length) return empty('🌱', 'Aşağıdaki + ile ilk kilonu ekle, değişimin burada büyüsün.');
  const start = pts[0].y, current = pts.at(-1), done = progress(start, current.y, goalKg);
  const week = windowAverage(pts, today()), before = windowAverage(pts, addDays(today(), -7));
  return [
    card('Güncel kilo',
      h('p', { class: 'hero' }, fmt(current.w.kg), h('small', {}, ' kg')),
      h('p', { class: 'muted' }, `${formatDate(current.date)} · ${current.w.scale}`),
      h('div', { class: 'stats' },
        h('span', {}, h('small', {}, 'Başlangıçtan beri'), h('b', {}, `${signed(current.y - start)} kg`)),
        goalKg != null && h('span', {}, h('small', {}, 'Hedefe kalan'), h('b', {}, done === 1 ? 'Ulaştın 🏆' : `${fmt(Math.abs(current.y - goalKg))} kg`))),
      done != null && [bar(done, 'Hedef ilerlemesi'), h('p', { class: 'muted' }, `Hedef ${fmt(goalKg)} kg · %${Math.round(done * 100)}`)],
      current.w.regl && h('p', { class: 'note' }, 'Bu dönemde su tutulması normal 💜')),
    week != null && card('Haftalık ortalama',
      h('p', { class: 'hero' }, fmt(week, 1), h('small', {}, ' kg')),
      before != null && h('p', { class: 'muted' }, `Geçen haftaya göre ${signed(week - before, 1)} kg`),
      before != null && week > before && h('p', { class: 'note' }, 'Dalgalanma normal, uzun vadeli çizgine bak 💜')),
  ];
}

function measureCard() {
  const changes = state.settings.fields.filter(f => !f.hidden).map(f => {
    const p = fieldPoints(state.measures, f.name);
    return p.length > 1 ? [f.name, p.at(-1).y - p[0].y] : null;
  }).filter(c => c && c[1] !== 0).sort((a, b) => a[1] - b[1]).slice(0, 3);
  return changes.length > 0 && card('Ölçülerde başlangıçtan beri',
    h('div', { class: 'stats' }, changes.map(([name, d]) => h('span', {}, h('small', {}, name), h('b', {}, `${signed(d)} cm`)))));
}

export function homeView(refresh) {
  const kcal = state.calories.find(c => c.id === today())?.kcal ?? 0;
  const target = state.settings.calorieTarget;
  const win = state.wins[Math.floor(Math.random() * state.wins.length)];
  const { current } = streak(allDates(), today());
  return [
    alerts(refresh),
    weightCards(),
    measureCard(),
    card('Bugünkü kalori',
      h('p', {}, h('b', {}, fmt(kcal, 0)), target ? ` / ${fmt(target, 0)} kcal` : ' kcal'),
      target > 0 && bar(Math.min(1, kcal / target), 'Günlük kalori'),
      h('a', { href: '#kalori', class: 'btn' }, 'Kalori ekle')),
    card('Küçük zaferler',
      win ? h('p', { class: 'quote' }, `“${win.text}”`, h('small', {}, formatDate(win.date))) : h('p', { class: 'muted' }, 'Tartının göstermediği güzel şeyleri de biriktir.'),
      button('+ Başarı ekle', () => winForm(refresh))),
    current > 0 && h('p', { class: 'center' }, `🔥 ${current} haftadır düzenli kayıt`),
    h('button', { type: 'button', class: 'fab', 'aria-label': 'Bugünün kilosunu ekle', onclick: () => weightForm(refresh) }, '+'),
  ];
}
