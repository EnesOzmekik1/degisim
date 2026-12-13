// Rozetler, kutlama ekranı ve tartı dışı başarılar.
import { NOTE } from '../config.js';
import { badgeInfo, byDate, formatDate, milestones, streak, today } from '../core/calc.js';
import { allDates, put, remove, setKv, state } from '../db/store.js';
import { button, card, empty, formSheet, h, toast } from '../ui/dom.js';

function confetti(canvas) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  const colors = ['#8b5cf6', '#c4b5fd', '#f0abfc', '#fde68a', '#a7f3d0'];
  const bits = Array.from({ length: 140 }, (_, i) => ({ x: Math.random() * innerWidth, y: -Math.random() * innerHeight, v: 2 + Math.random() * 3, c: colors[i % 5] }));
  const frame = () => {
    if (!canvas.isConnected) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const b of bits) {
      b.y += b.v;
      if (b.y > canvas.height) b.y = -10;
      ctx.fillStyle = b.c;
      ctx.fillRect(b.x + Math.sin(b.y / 30) * 8, b.y, 7, 11);
    }
    requestAnimationFrame(frame);
  };
  frame();
}

/** Konfetili tam ekran kart */
function party(emoji, title, body, onClose) {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const overlay = h('div', { class: 'party', role: 'dialog', 'aria-label': title }, canvas,
    h('div', { class: 'party-box' },
      h('div', { class: 'big' }, emoji), h('h2', {}, title), body,
      button('Harika 💜', () => { overlay.remove(); onClose?.(); }, 'primary wide')));
  document.body.append(overlay);
  confetti(canvas);
}

export function showNote() {
  if (state.seenNote !== NOTE.id) party('💌', NOTE.title, h('p', {}, NOTE.text), () => setKv('seenNote', NOTE.id));
}

/** Yeni dönüm noktalarını bir kez kutlar ve rozet olarak saklar. */
export async function celebrate() {
  const earned = milestones({
    weights: state.weights, measures: state.measures, dates: allDates(),
    diff: state.settings.scaleDiff, goalKg: state.settings.goalKg, now: today(),
  });
  const fresh = earned.filter(id => !state.badges[id]);
  if (!fresh.length) return;
  await setKv('badges', { ...state.badges, ...Object.fromEntries(fresh.map(id => [id, today()])) });
  party('🎉', 'Tebrikler!', h('ul', {}, fresh.map(id => { const i = badgeInfo(id); return h('li', {}, `${i.emoji} ${i.title}`); })));
}

export function winForm(refresh, record) {
  formSheet(record ? 'Başarıyı düzenle' : 'Tartı dışı başarı', [
    { k: 'text', label: 'Ne oldu?', type: 'area', required: true, value: record?.text, placeholder: 'ör. Eski pantolon oldu' },
    { k: 'date', label: 'Tarih', type: 'date', value: record?.date, required: true },
  ], async v => {
    await put('wins', { ...record, ...v });
    toast('Bunu hak ettin 💜');
    refresh();
  }, { onDelete: record && (async () => { await remove('wins', record.id); refresh(); }) });
}

export function achievementsView(refresh) {
  const { current, best } = streak(allDates(), today());
  const badges = Object.entries(state.badges).sort((a, b) => b[1].localeCompare(a[1]));
  return [
    card('Seri', h('p', { class: 'hero' }, String(current), h('small', {}, ' hafta üst üste')), h('p', { class: 'muted' }, `En uzun serin: ${best} hafta`)),
    card('Rozetler', badges.length
      ? h('div', { class: 'badges' }, badges.map(([id, date]) => {
        const b = badgeInfo(id);
        return h('div', { class: 'badge' }, h('span', { class: 'big' }, b.emoji), h('b', {}, b.title), h('small', {}, formatDate(date)));
      }))
      : empty('🏅', 'İlk rozetin yolda. Her kayıt bir adım.')),
    card('Tartı dışı başarılar',
      button('+ Başarı ekle', () => winForm(refresh), 'primary wide'),
      state.wins.length
        ? h('ul', { class: 'list' }, [...state.wins].sort(byDate).reverse().map(w =>
          h('li', {}, h('button', { type: 'button', onclick: () => winForm(refresh, w) }, h('span', {}, h('b', {}, w.text), h('small', {}, formatDate(w.date)))))))
        : empty('✨', 'Merdiveni rahat çıktın mı? Kıyafetin bol mu geldi? Buraya yaz.')),
  ];
}
