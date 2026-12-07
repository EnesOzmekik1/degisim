import { byDate, fieldPoints, fmt, formatDate, progress, signed } from '../core/calc.js';
import { put, remove, state } from '../db/store.js';
import { lineChart } from '../ui/chart.js';
import { bar, button, card, empty, formSheet, h, toast } from '../ui/dom.js';

const visible = () => state.settings.fields.filter(f => !f.hidden);

export function measureForm(refresh, record) {
  const names = [...new Set([...visible().map(f => f.name), ...Object.keys(record?.values ?? {})])];
  const previous = [...state.measures].sort(byDate).at(-1);
  formSheet(record ? 'Ölçüyü düzenle' : 'Ölçü ekle', [
    { k: 'date', label: 'Tarih', type: 'date', value: record?.date, required: true },
    ...names.map((name, i) => ({ k: `v${i}`, label: `${name} (cm)`, type: 'num', min: 1, max: 400, value: record?.values[name] })),
  ], async v => {
    const values = {};
    names.forEach((name, i) => { if (v[`v${i}`] != null) values[name] = v[`v${i}`]; });
    if (!Object.keys(values).length) { toast('En az bir ölçü yazman yeterli 💜'); return false; }
    // Gün başına tek kayıt: aynı güne eklenirse birleşir
    const same = state.measures.find(m => m.id === v.date && m.id !== record?.id);
    if (record && record.id !== v.date) await remove('measures', record.id);
    await put('measures', { id: v.date, date: v.date, values: { ...same?.values, ...values } });
    toast('Ölçülerin kaydedildi 💜');
    refresh();
  }, {
    onDelete: record && (async () => { await remove('measures', record.id); refresh(); }),
    extra: form => !record && previous && button('Önceki değerleri kopyala', () => {
      names.forEach((name, i) => { if (previous.values[name] != null) form.inputs[`v${i}`].value = String(previous.values[name]).replace('.', ','); });
    }, 'wide'),
  });
}

function fieldCard({ name, goal }) {
  const pts = fieldPoints(state.measures, name);
  if (!pts.length) return null;
  const start = pts[0].y, last = pts.at(-1).y;
  const done = progress(start, last, goal);
  return card(name,
    h('div', { class: 'stats' },
      h('span', {}, h('small', {}, 'Başlangıç'), fmt(start)),
      h('span', {}, h('small', {}, 'Son'), fmt(last)),
      h('span', {}, h('small', {}, 'Fark'), h('b', {}, `${signed(last - start)} cm`))),
    pts.length > 1 && lineChart({ points: pts, mini: true, label: `${name} grafiği` }),
    done != null && [bar(done, `${name} hedef ilerlemesi`), h('p', { class: 'muted' }, `Hedef ${fmt(goal)} cm · %${Math.round(done * 100)}`)]);
}

export function measuresView(refresh) {
  const add = button('+ Ölçü ekle', () => measureForm(refresh), 'primary wide');
  if (!state.measures.length) return [add, empty('📏', 'Tartı her şeyi söylemez. İlk ölçünü al, farkı santim santim gör.')];
  return [
    add,
    visible().map(fieldCard),
    card('Kayıtlar', h('ul', { class: 'list' }, [...state.measures].sort(byDate).reverse().map(m =>
      h('li', {}, h('button', { type: 'button', onclick: () => measureForm(refresh, m) },
        h('span', {}, h('b', {}, formatDate(m.date)), h('small', {}, Object.entries(m.values).map(([k, v]) => `${k} ${fmt(v)}`).join(' · ')))))))),
    h('p', { class: 'muted center' }, 'Alanları ve hedefleri Ayarlar\'dan düzenleyebilirsin.'),
  ];
}
