import { DIET_SCALE, HOME_SCALE } from '../config.js';
import { addDays, fmt, formatDate, movingAverage, points, today } from '../core/calc.js';
import { put, remove, setSettings, state } from '../db/store.js';
import { lineChart } from '../ui/chart.js';
import { button, card, chips, empty, formSheet, h, toast } from '../ui/dom.js';

let range = 90;

const lastWeight = () => points(state.weights, 0, false).at(-1)?.w;

function feedback(record, previous) {
  if (record.regl) return 'Kaydedildi 💜 Bu dönemde su tutulması normal.';
  if (previous && record.kg > previous.kg) return 'Kaydedildi 💜 Günlük dalgalanma normal, haftalık ortalamana bak.';
  return 'Kaydedildi 💜';
}

export function weightForm(refresh, record) {
  const last = lastWeight();
  const scales = [...new Set([HOME_SCALE, DIET_SCALE, ...state.weights.map(w => w.scale)])];
  const form = formSheet(record ? 'Kaydı düzenle' : 'Kilo ekle', [
    { k: 'kg', label: 'Kilo (kg)', type: 'num', required: true, min: 20, max: 400, value: record?.kg ?? last?.kg },
    { k: 'date', label: 'Tarih', type: 'date', value: record?.date, required: true },
    { k: 'scale', label: 'Tartı', type: 'select', options: [...scales, ['', 'Başka bir tartı…']], value: record?.scale ?? last?.scale ?? HOME_SCALE },
    { k: 'custom', label: 'Tartının adı (başka tartı seçtiysen)' },
    { k: 'regl', label: 'Regl dönemi', type: 'check', value: record?.regl },
    { k: 'note', label: 'Not (isteğe bağlı)', type: 'area', value: record?.note },
  ], async ({ custom, ...v }) => {
    const next = { ...record, ...v, kg: Math.round(v.kg * 100) / 100, scale: v.scale || custom || HOME_SCALE };
    await put('weights', next);
    toast(feedback(next, record ? null : last));
    refresh();
  }, { onDelete: record && (async () => { await remove('weights', record.id); refresh(); }) });
  const input = form.inputs.kg;
  input.classList.add('huge');
  if (!record) input.closest('label').after(h('button', { type: 'submit', class: 'btn primary wide' }, 'Kaydet'));
  input.focus();
  input.select();
}

export function weightView(refresh) {
  const { normalize, scaleDiff, goalKg } = state.settings;
  const pts = points(state.weights, scaleDiff, normalize);
  const add = button('+ Kilo ekle', () => weightForm(refresh), 'primary wide');
  if (!pts.length) return [add, empty('⚖️', 'İlk tartını ekle, yolculuğun burada çizilsin.')];

  const trend = movingAverage(pts);
  const from = range ? addDays(today(), -range) : '';
  const first = pts.findIndex(p => p.date >= from);
  const chart = first >= 0
    ? lineChart({
      points: pts.slice(first).map(p => ({ ...p, cls: p.w.regl ? 'regl' : '' })),
      trend: trend.slice(first), goal: goalKg, unit: 'kg', label: 'Kilo grafiği',
    })
    : empty('🗓️', 'Bu aralıkta kayıt yok. Daha uzun bir aralık seç.');

  return [
    add,
    card(null,
      chips([[30, '1 ay'], [90, '3 ay'], [180, '6 ay'], [0, 'Tümü']], range, v => { range = v; refresh(); }),
      chart,
      h('p', { class: 'legend' }, h('span', { class: 'key trend' }), '7 günlük ortalama (asıl trend) ', h('span', { class: 'key dot' }), 'günlük ', h('span', { class: 'key regl' }), 'regl'),
      h('label', { class: 'field check' }, h('span', {}, 'Tüm kayıtları ev tartısına göre göster'),
        h('input', { type: 'checkbox', checked: normalize, onchange: async e => { await setSettings({ normalize: e.target.checked }); refresh(); } }))),
    card('Kayıtlar', h('ul', { class: 'list' }, points(state.weights, 0, false).reverse().map(({ w }) =>
      h('li', {}, h('button', { type: 'button', onclick: () => weightForm(refresh, w) },
        h('span', {}, h('b', {}, formatDate(w.date)), h('small', {}, [w.scale, w.regl && 'Regl dönemi', w.note].filter(Boolean).join(' · '))),
        h('strong', {}, `${fmt(w.kg)} kg`)))))),
  ];
}
