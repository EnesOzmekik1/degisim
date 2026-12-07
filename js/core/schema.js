// data.json şeması: dışa aktarma, doğrulama ve birleştirme (saf fonksiyonlar).
import { CATEGORIES, DEFAULT_SETTINGS, HOME_SCALE, SCHEMA_VERSION } from '../config.js';
import { isDate, parseNum } from './calc.js';

export const STORES = ['weights', 'measures', 'calories', 'wins', 'photos'];
const slug = s => s.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => 'cgiosu'['çğıöşü'.indexOf(c)]).replace(/[^a-z0-9]+/g, '-');
export const photoFile = p => `photos/${p.date}_${slug(p.category)}_${slug(p.id)}.jpg`;

export function buildData(state, { includePin = false, now = new Date().toISOString() } = {}) {
  const { onboarded, ...settings } = state.settings;
  return {
    app: 'degisim', schemaVersion: SCHEMA_VERSION, exportedAt: now, settings,
    weights: state.weights, measures: state.measures, calories: state.calories, wins: state.wins,
    photos: state.photos.map(({ id, date, category, note }) => ({ id, date, category, note, file: photoFile({ id, date, category }) })),
    badges: state.badges,
    ...(includePin && state.pin ? { pin: state.pin } : {}),
  };
}

// Eski sürüm yedekleri buradan yükseltilir: MIGRATIONS[1] = v1 → v2
const MIGRATIONS = {};

const fail = msg => { throw new Error(msg); };
const text = v => (typeof v === 'string' ? v.trim() : '');

function number(v, where, min, max) {
  const n = parseNum(v);
  if (n == null || n < min || n > max) fail(`${where}: geçersiz sayı (${v})`);
  return n;
}

function list(raw, key, label, map) {
  const items = raw[key] ?? [];
  if (!Array.isArray(items)) fail(`"${key}" bir liste olmalı`);
  return items.map((item, i) => {
    const where = `${label} ${i + 1}. kayıt`;
    if (!item || typeof item !== 'object') fail(`${where}: bozuk kayıt`);
    if (!isDate(item.date)) fail(`${where}: tarih YYYY-AA-GG biçiminde olmalı`);
    return map(item, where);
  });
}

/** Ham JSON'u doğrular, eksik kimlikleri tamamlar. Hatalıysa Türkçe mesajlı Error atar. */
export function validate(input) {
  if (!input || typeof input !== 'object' || input.app !== 'degisim') fail('Bu bir Değişim yedeği değil ("app": "degisim" olmalı)');
  let raw = input;
  if (!Number.isInteger(raw.schemaVersion) || raw.schemaVersion < 1) fail('"schemaVersion" eksik');
  if (raw.schemaVersion > SCHEMA_VERSION) fail('Yedek daha yeni bir sürümden. Önce uygulamayı güncelle.');
  for (let v = raw.schemaVersion; v < SCHEMA_VERSION; v++) raw = MIGRATIONS[v](raw);

  const weights = list(raw, 'weights', 'Kilo', (w, at) => {
    const kg = number(w.kg, at, 20, 400);
    const scale = text(w.scale) || HOME_SCALE;
    return { id: text(w.id) || `w-${w.date}-${kg}-${scale}`, date: w.date, kg, scale, regl: w.regl === true, note: text(w.note) };
  });
  const measures = list(raw, 'measures', 'Ölçü', (m, at) => {
    const values = {};
    for (const [name, v] of Object.entries(m.values ?? {})) values[name] = number(v, `${at} (${name})`, 1, 400);
    if (!Object.keys(values).length) fail(`${at}: "values" boş`);
    return { id: m.date, date: m.date, values };
  });
  const calories = list(raw, 'calories', 'Kalori', (c, at) => ({ id: c.date, date: c.date, kcal: number(c.kcal, at, 0, 20000), note: text(c.note) }));
  const wins = list(raw, 'wins', 'Başarı', (w, at) => {
    const t = text(w.text) || fail(`${at}: "text" boş`);
    return { id: text(w.id) || `s-${w.date}-${t}`, date: w.date, text: t };
  });
  const photos = list(raw, 'photos', 'Fotoğraf', (p, at) => {
    if (!CATEGORIES.includes(p.category)) fail(`${at}: kategori şunlardan biri olmalı: ${CATEGORIES.join(', ')}`);
    return { id: text(p.id) || `p-${p.date}-${text(p.file)}`, date: p.date, category: p.category, note: text(p.note), file: text(p.file) };
  });

  // Yalnızca bilinen ayarlar, doğru türdeyse alınır
  const settings = {};
  const s = raw.settings ?? {};
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    if (k === 'onboarded' || k === 'fields' || s[k] == null) continue;
    if (def === null || typeof def === 'number') { const n = parseNum(s[k]); if (n != null) settings[k] = n; }
    else if (typeof s[k] === typeof def) settings[k] = s[k];
  }
  if (Array.isArray(s.fields)) {
    settings.fields = s.fields.filter(f => text(f?.name)).map(f => ({ name: text(f.name), hidden: f.hidden === true, goal: parseNum(f.goal) }));
  }

  const badges = raw.badges && typeof raw.badges === 'object' ? raw.badges : {};
  const pin = raw.pin?.hash && raw.pin?.salt && raw.pin?.iterations ? raw.pin : null;
  return { settings, weights, measures, calories, wins, photos, badges, pin };
}

export const counts = d => `${d.weights.length} kilo kaydı, ${d.measures.length} ölçü, ${d.calories.length} kalori günü, ${d.wins.length} başarı, ${d.photos.length} fotoğraf`;

const unionById = (a, b) => [...new Map([...a, ...b].map(x => [x.id, x])).values()];

/** current + incoming → yeni durum. replace: gelen yedek esas alınır. */
export function combine(current, incoming, replace) {
  // Kurulum bitmemişken yüklenen dosyanın ayarları varsayılanlardan önceliklidir
  const base = replace ? { ...DEFAULT_SETTINGS, ...incoming.settings }
    : current.settings.onboarded ? { ...current.settings }
      : { ...current.settings, ...incoming.settings, fields: current.settings.fields };
  if (!replace) {
    for (const [k, v] of Object.entries(incoming.settings)) if (k !== 'fields' && (base[k] == null || base[k] === '')) base[k] = v;
  }
  const fields = base.fields.map(f => ({ ...f }));
  for (const f of incoming.settings.fields ?? []) {
    const have = fields.find(x => x.name === f.name);
    if (!have) fields.push({ ...f });
    else have.goal ??= f.goal;
  }
  const out = { settings: { ...base, fields, onboarded: true }, pin: incoming.pin ?? current.pin };
  for (const key of STORES) out[key] = replace ? incoming[key] : unionById(current[key], incoming[key]);
  // Aynı güne ait ölçüler birleşirken eski alanlar kaybolmasın
  if (!replace) {
    out.measures = out.measures.map(m => ({ ...m, values: { ...current.measures.find(x => x.id === m.id)?.values, ...m.values } }));
  }
  for (const m of out.measures) {
    for (const name of Object.keys(m.values)) if (!fields.some(f => f.name === name)) fields.push({ name, hidden: false, goal: null });
  }
  out.badges = replace ? incoming.badges : { ...incoming.badges, ...current.badges };
  return out;
}
