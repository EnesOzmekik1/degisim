import { ACTIVITIES, PLANS } from '../config.js';
import { addDays, average, byDate, calorieTarget, fmt, formatDate, parseNum, today, weekStart } from '../core/calc.js';
import { put, remove, setSettings, state } from '../db/store.js';
import { barChart } from '../ui/chart.js';
import { button, card, fields, formSheet, h, toast } from '../ui/dom.js';

let weekOffset = 0;
const dayKcal = date => state.calories.find(c => c.id === date);

function dayForm(refresh, record) {
  formSheet('Günün toplamı', [
    { k: 'date', label: 'Tarih', type: 'date', value: record?.date, required: true },
    { k: 'kcal', label: 'Toplam kalori (kcal)', type: 'num', value: record?.kcal, required: true, max: 20000 },
    { k: 'note', label: 'Not (isteğe bağlı)', type: 'area', value: record?.note },
  ], async v => {
    if (record && record.id !== v.date) await remove('calories', record.id);
    await put('calories', { id: v.date, ...v });
    toast('Kaydedildi 💜');
    refresh();
  }, { onDelete: record && (async () => { await remove('calories', record.id); refresh(); }) });
}

function todayCard(refresh) {
  const now = dayKcal(today());
  const input = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'ör. 350', 'aria-label': 'Eklenecek kalori' });
  const add = async e => {
    e.preventDefault();
    const n = parseNum(input.value);
    if (!n || Math.abs(n) > 20000) return toast('Kaç kalori ekleyelim?');
    await put('calories', { note: '', ...now, id: today(), date: today(), kcal: Math.min(20000, Math.max(0, (now?.kcal ?? 0) + n)) });
    toast(`${n > 0 ? '+' : ''}${fmt(n, 0)} kcal eklendi`);
    refresh();
  };
  const target = state.settings.calorieTarget;
  return card('Bugün',
    h('p', { class: 'hero' }, fmt(now?.kcal ?? 0, 0), h('small', {}, target ? ` / ${fmt(target, 0)} kcal` : ' kcal')),
    h('form', { class: 'row', onsubmit: add }, input, h('button', { type: 'submit', class: 'btn primary slim' }, '+ Ekle')),
    button('Toplamı düzenle / başka gün', () => dayForm(refresh, now), 'link'));
}

function weekCard(refresh) {
  const start = addDays(weekStart(today()), weekOffset * 7);
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(start, i));
  const logged = days.map(dayKcal).filter(Boolean);
  const avg = average(logged.map(c => c.kcal));
  const nav = (label, delta, aria, disabled) => h('button', { type: 'button', class: 'icon', 'aria-label': aria, disabled, onclick: () => { weekOffset += delta; refresh(); } }, label);
  return card('Haftalık',
    h('div', { class: 'row between' }, nav('‹', -1, 'Önceki hafta'), h('span', { class: 'muted' }, `${formatDate(start)} haftası`), nav('›', 1, 'Sonraki hafta', weekOffset >= 0)),
    barChart({
      label: 'Haftalık kalori', goal: state.settings.calorieTarget,
      bars: days.map((d, i) => ({ label: ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'][i], y: dayKcal(d)?.kcal ?? 0, title: `${formatDate(d)}: ${dayKcal(d)?.kcal ?? 0} kcal` })),
    }),
    h('p', { class: 'muted center' }, avg == null ? 'Bu hafta henüz kayıt yok.' : `Haftalık ortalama: ${fmt(avg, 0)} kcal (${logged.length} gün)`));
}

function calculatorCard(refresh) {
  const s = state.settings;
  const lastKg = [...state.weights].sort(byDate).at(-1)?.kg;
  const form = fields([
    { k: 'kg', label: 'Kilo (kg)', type: 'num', value: lastKg, required: true, min: 20, max: 400 },
    { k: 'cm', label: 'Boy (cm)', type: 'num', value: s.height, required: true, min: 100, max: 250 },
    { k: 'birthYear', label: 'Doğum yılı', type: 'num', value: s.birthYear, required: true, min: 1900, max: new Date().getFullYear() - 10 },
    { k: 'sex', label: 'Cinsiyet', type: 'select', value: s.sex, options: [['female', 'Kadın'], ['male', 'Erkek']] },
    { k: 'activity', label: 'Aktivite', type: 'select', value: s.activity, options: ACTIVITIES },
    { k: 'plan', label: 'Hedefim', type: 'select', value: s.plan, options: PLANS },
  ]);
  const out = h('div', { 'aria-live': 'polite' });
  const run = e => {
    e.preventDefault();
    const v = form.read();
    if (!v) return;
    const r = calorieTarget({ sex: v.sex, kg: v.kg, cm: v.cm, age: new Date().getFullYear() - v.birthYear, activity: Number(v.activity), deficit: Number(v.plan) });
    out.replaceChildren(...[
      h('p', {}, `BMR ${r.bmr} kcal · Günlük harcaman (TDEE) ${r.tdee} kcal`),
      h('p', { class: 'hero' }, String(r.target), h('small', {}, ' kcal / gün')),
      r.capped && h('p', { class: 'note' }, 'Haftada vücut ağırlığının %1\'inden hızlı kayıp olmaması için hedef yumuşatıldı.'),
      r.floored && h('p', { class: 'note' }, 'Daha düşük kalori için diyetisyenine danış 💜'),
      button('Günlük hedefim yap', async () => {
        await setSettings({ calorieTarget: r.target, height: v.cm, birthYear: v.birthYear, sex: v.sex, activity: Number(v.activity), plan: Number(v.plan) });
        toast('Günlük kalori hedefin kaydedildi 💜');
        refresh();
      }, 'primary wide'),
    ].filter(Boolean));
  };
  const manual = () => formSheet('Hedefi elle yaz', [{ k: 'calorieTarget', label: 'Günlük hedef (kcal, boş = hedef yok)', type: 'num', value: s.calorieTarget, max: 20000 }],
    async v => { await setSettings(v); refresh(); });
  return h('details', { class: 'card' }, h('summary', {}, 'Kalori ihtiyacı hesapla'),
    h('form', { onsubmit: run, novalidate: true }, form.nodes, h('button', { type: 'submit', class: 'btn wide' }, 'Hesapla')),
    out,
    button('Hedefi elle yaz', manual, 'link'));
}

export function caloriesView(refresh) {
  const history = [...state.calories].sort(byDate).reverse().slice(0, 14);
  return [
    todayCard(refresh),
    weekCard(refresh),
    calculatorCard(refresh),
    history.length > 0 && card('Son günler', h('ul', { class: 'list' }, history.map(c =>
      h('li', {}, h('button', { type: 'button', onclick: () => dayForm(refresh, c) },
        h('span', {}, h('b', {}, formatDate(c.date)), h('small', {}, c.note)), h('strong', {}, `${fmt(c.kcal, 0)} kcal`)))))),
  ];
}
