// Küçük DOM yardımcıları. innerHTML kullanılmaz: kullanıcı metni her zaman düz metindir.
import { parseNum, today } from '../core/calc.js';

function build(el, attrs, kids) {
  const { value, ...rest } = attrs ?? {};
  for (const [k, v] of Object.entries(rest)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v); // CSSOM: CSP style-src 'self' ile uyumlu
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false && x !== ''));
  if (value != null) el.value = value;
  return el;
}
export const h = (tag, attrs, ...kids) => build(document.createElement(tag), attrs, kids);
export const svg = (tag, attrs, ...kids) => build(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, kids);

export const button = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, label);
export const card = (title, ...kids) => h('section', { class: 'card' }, title && h('h2', {}, title), kids);
export const empty = (emoji, message) => h('div', { class: 'empty' }, h('div', { class: 'big', 'aria-hidden': 'true' }, emoji), h('p', {}, message));
export const bar = (ratio, label) => h('div', { class: 'bar', role: 'progressbar', 'aria-label': label, 'aria-valuenow': Math.round(ratio * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 },
  h('i', { style: { width: `${ratio * 100}%` } }));
export const chips = (options, active, onpick) => h('div', { class: 'chips', role: 'group' },
  options.map(([value, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(value === active), onclick: () => onpick(value) }, label)));

let urls = [];
export const blobUrl = blob => { urls.push(URL.createObjectURL(blob)); return urls.at(-1); };
export const releaseUrls = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };

export function toast(message) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  setTimeout(() => el.remove(), 3500);
}

export const closeSheets = () => document.querySelectorAll('.sheet-wrap').forEach(e => e.remove());

/** Alttan açılan panel. Kapatma fonksiyonu döner. */
export function sheet(title, content, { onclose, full } = {}) {
  const close = () => { if (wrap.isConnected) { wrap.remove(); onclose?.(); } };
  const wrap = h('div', { class: 'sheet-wrap', onclick: e => e.target === wrap && close() },
    h('div', { class: `sheet ${full ? 'full' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('header', {}, h('h2', {}, title), h('button', { type: 'button', class: 'icon', 'aria-label': 'Kapat', onclick: close }, '✕')),
      content));
  document.body.append(wrap);
  return close;
}

export const confirmBox = (title, message, ok = 'Evet') => new Promise(resolve => {
  let answer = false;
  const close = sheet(title, [
    h('p', {}, message),
    h('div', { class: 'row' }, button('Vazgeç', () => close()), button(ok, () => { answer = true; close(); }, 'primary')),
  ], { onclose: () => resolve(answer) });
});

/** Alan tanımından form. type: date | num | text | area | select | check
 *  Eksi değer alan sayılarda (min < 0) decimal klavye açılmaz: iOS'ta eksi tuşu yok. */
export function fields(defs) {
  const list = defs.filter(Boolean);
  const inputs = {};
  const nodes = list.map(d => {
    const type = d.type ?? 'text';
    const common = { name: d.k, placeholder: d.placeholder };
    const el = inputs[d.k] =
      type === 'select' ? h('select', { ...common, value: d.value }, d.options.map(o => { const [v, l] = [o].flat(); return h('option', { value: v }, l ?? v); }))
        : type === 'area' ? h('textarea', { ...common, rows: 2, value: d.value ?? '' })
          : type === 'check' ? h('input', { ...common, type: 'checkbox', checked: !!d.value })
            : type === 'date' ? h('input', { ...common, type: 'date', max: today(), value: d.value ?? today() })
              : h('input', { ...common, type: 'text', inputmode: type === 'num' && !(d.min < 0) ? 'decimal' : null, autocomplete: 'off', value: type === 'num' ? String(d.value ?? '').replace('.', ',') : d.value ?? '' });
    return h('label', { class: type === 'check' ? 'field check' : 'field' }, h('span', {}, d.label), el);
  });
  /** Değerleri okur; geçersizse uyarır ve null döner. */
  const read = () => {
    const out = {};
    for (const d of list) {
      const el = inputs[d.k];
      const raw = d.type === 'check' ? el.checked : el.value.trim();
      let v = raw;
      if (d.type === 'num') v = raw === '' ? null : parseNum(raw);
      const outOfRange = d.type === 'num' && raw !== '' && (v == null || v < (d.min ?? 0) || v > (d.max ?? 1e6));
      if (outOfRange || (d.required && (v == null || v === ''))) { toast(`"${d.label}" alanını kontrol eder misin?`); el.focus(); return null; }
      out[d.k] = v;
    }
    return out;
  };
  return { nodes, inputs, read };
}

/** Kaydet / Sil düğmeli form paneli. onSave false dönerse panel açık kalır. */
export function formSheet(title, defs, onSave, { onDelete, extra } = {}) {
  const form = fields(defs);
  const submit = async e => {
    e.preventDefault();
    const values = form.read();
    if (values && await onSave(values) !== false) close();
  };
  const close = sheet(title, h('form', { onsubmit: submit, novalidate: true },
    extra?.(form), form.nodes,
    h('div', { class: 'row' },
      onDelete && button('Sil', async () => {
        if (await confirmBox('Silinsin mi?', 'Bu kayıt kalıcı olarak silinecek.', 'Sil')) { await onDelete(); close(); }
      }, 'danger'),
      h('button', { type: 'submit', class: 'btn primary' }, 'Kaydet'))));
  return form;
}
