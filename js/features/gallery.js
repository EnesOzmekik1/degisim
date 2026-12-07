import { CATEGORIES } from '../config.js';
import { byDate, diffDays, fmt, formatDate, points, signed } from '../core/calc.js';
import { put, remove, state } from '../db/store.js';
import { blobUrl, button, card, chips, confirmBox, empty, fields, h, sheet, toast } from '../ui/dom.js';
import { shrink } from '../ui/image.js';
import { guidedShot } from './camera.js';

let category = CATEGORIES[0];
const inCategory = c => state.photos.filter(p => p.category === c).sort(byDate);

function addSheet(refresh) {
  const form = fields([
    { k: 'category', label: 'Kategori', type: 'select', options: CATEGORIES, value: category },
    { k: 'date', label: 'Tarih', type: 'date', required: true },
    { k: 'note', label: 'Not (isteğe bağlı)' },
  ]);
  const save = async source => {
    const v = form.read();
    if (!v) return;
    try {
      const blob = await shrink(source, 1200);
      await put('photos', { ...v, blob, thumb: await shrink(blob, 300) });
    } catch {
      return toast('Bu fotoğraf kaydedilemedi. Başka bir dosya dener misin?');
    }
    category = v.category;
    close();
    toast('Fotoğraf yalnızca bu telefonda saklandı 💜');
    refresh();
  };
  const picker = (label, capture) => {
    const input = h('input', { type: 'file', accept: 'image/*', capture, hidden: true, onchange: () => input.files[0] && save(input.files[0]) });
    return [button(label, () => input.click(), 'wide'), input];
  };
  const camera = picker('📷 Kamerayla çek', 'environment');
  const guided = async () => {
    let shot;
    try {
      shot = await guidedShot(inCategory(form.inputs.category.value).at(-1)?.blob);
    } catch {
      toast('Rehberli kamera açılamadı, normal kamerayı kullanalım.');
      return camera[1].click();
    }
    if (shot) await save(shot);
  };
  const close = sheet('Fotoğraf ekle', [form.nodes, button('🎯 Rehberli çekim', guided, 'primary wide'), camera, picker('🖼️ Galeriden seç')]);
}

function viewer(photo, refresh) {
  const close = sheet(`${photo.category} · ${formatDate(photo.date)}`, [
    h('img', { class: 'photo-full', src: blobUrl(photo.blob), alt: `${photo.category} fotoğrafı, ${formatDate(photo.date)}` }),
    photo.note && h('p', {}, photo.note),
    button('Fotoğrafı sil', async () => {
      if (!await confirmBox('Silinsin mi?', 'Bu fotoğraf kalıcı olarak silinecek.', 'Sil')) return;
      await remove('photos', photo.id);
      close();
      refresh();
    }, 'danger wide'),
  ], { full: true });
}

const nearest = (list, date) => list.filter(x => Math.abs(diffDays(x.date, date)) <= 14)
  .sort((a, b) => Math.abs(diffDays(a.date, date)) - Math.abs(diffDays(b.date, date)))[0];

function differences(a, b) {
  const pts = points(state.weights, state.settings.scaleDiff);
  const [wa, wb] = [nearest(pts, a.date), nearest(pts, b.date)];
  const [ma, mb] = [nearest(state.measures, a.date), nearest(state.measures, b.date)];
  const lines = [];
  if (wa && wb && wa !== wb) lines.push(`Kilo: ${fmt(wa.y)} → ${fmt(wb.y)} (${signed(wb.y - wa.y)} kg)`);
  if (ma && mb && ma !== mb) {
    for (const [name, v] of Object.entries(mb.values)) if (ma.values[name] != null) lines.push(`${name}: ${signed(v - ma.values[name])} cm`);
  }
  return [h('p', { class: 'muted' }, `${Math.abs(diffDays(b.date, a.date))} gün arayla`),
    lines.length ? h('ul', {}, lines.map(l => h('li', {}, l))) : h('p', { class: 'muted' }, 'Bu tarihlere yakın kilo veya ölçü kaydı yok.')];
}

function compare() {
  const list = inCategory(category);
  const options = list.map((p, i) => [i, `${formatDate(p.date)}${p.note ? ` · ${p.note}` : ''}`]);
  const form = fields([
    { k: 'a', label: 'Önce', type: 'select', options, value: 0 },
    { k: 'b', label: 'Sonra', type: 'select', options, value: list.length - 1 },
  ]);
  const out = h('div');
  let mode = 'side';
  const draw = () => {
    const [a, b] = [list[form.inputs.a.value], list[form.inputs.b.value]];
    const img = (p, cls) => h('img', { src: blobUrl(p.blob), alt: formatDate(p.date), class: cls });
    let view;
    if (mode === 'side') {
      view = [h('div', { class: 'side' }, [a, b].map(p => h('figure', {}, img(p), h('figcaption', {}, formatDate(p.date)))))];
    } else {
      const top = img(b, 'top');
      const handle = h('i', { class: 'handle' });
      const move = v => { top.style.clipPath = `inset(0 0 0 ${v}%)`; handle.style.left = `${v}%`; };
      move(50);
      view = [h('div', { class: 'slider' }, img(a), top, handle),
        h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Karşılaştırma kaydırıcısı', oninput: e => move(e.target.value) }),
        h('p', { class: 'row between muted' }, h('span', {}, `◀ ${formatDate(a.date)}`), h('span', {}, `${formatDate(b.date)} ▶`))];
    }
    out.replaceChildren(chips([['side', 'Yan yana'], ['slide', 'Kaydırmalı']], mode, m => { mode = m; draw(); }), ...view, ...differences(a, b));
  };
  Object.values(form.inputs).forEach(el => el.addEventListener('change', draw));
  draw();
  sheet(`Karşılaştır · ${category}`, [form.nodes, out], { full: true });
}

export function galleryView(refresh) {
  const list = inCategory(category).reverse();
  const usage = h('p', { class: 'muted center' });
  navigator.storage?.estimate?.().then(e => { usage.textContent = `Uygulamanın kapladığı yer: ${fmt((e.usage ?? 0) / 1048576, 1)} MB`; });
  return [
    button('+ Fotoğraf ekle', () => addSheet(refresh), 'primary wide'),
    chips(CATEGORIES.map(c => [c, c]), category, c => { category = c; refresh(); }),
    list.length > 1 && button('⇆ Karşılaştır', compare, 'wide'),
    list.length
      ? h('div', { class: 'grid-photos' }, list.map(p => h('button', { type: 'button', onclick: () => viewer(p, refresh) },
        h('img', { src: blobUrl(p.thumb), alt: formatDate(p.date) }), h('span', {}, formatDate(p.date)))))
      : empty('📸', `"${category}" için henüz fotoğraf yok. Bugünkü hâlin, yarının en güzel karşılaştırması.`),
    card(null, h('p', { class: 'muted' }, '🔒 Fotoğrafların yalnızca bu telefonda durur, hiçbir yere gönderilmez.'), usage),
  ];
}
