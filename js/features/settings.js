import { ACTIVITIES, APP_NAME, VERSION } from '../config.js';
import { fmt, formatDate } from '../core/calc.js';
import { setKv, setSettings, state, wipe } from '../db/store.js';
import { button, card, confirmBox, fields, formSheet, h, toast } from '../ui/dom.js';
import { applyTheme } from '../ui/theme.js';
import { backupNow, restorePicker } from './backup.js';
import { confirmPin, createPin } from './lock.js';

/** Değişince kendiliğinden kaydeden form */
function autoForm(defs) {
  const form = fields(defs);
  const save = async () => {
    const v = form.read();
    if (!v) return;
    for (const k of ['activity', 'lockAfter']) if (k in v) v[k] = Number(v[k]);
    await setSettings(v);
    applyTheme();
    toast('Kaydedildi');
  };
  Object.values(form.inputs).forEach(el => el.addEventListener('change', save));
  return form.nodes;
}

async function setFields(list, refresh) {
  await setSettings({ fields: list });
  refresh();
}

function fieldEditor(refresh) {
  const list = state.settings.fields;
  const move = i => { const next = [...list]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; setFields(next, refresh); };
  const patch = (i, p) => setFields(list.map((f, j) => (j === i ? { ...f, ...p } : f)), refresh);
  const goal = (f, i) => formSheet(`${f.name} hedefi`, [{ k: 'goal', label: 'Hedef (cm, boş = yok)', type: 'num', value: f.goal, min: 1, max: 400 }], v => patch(i, v));
  const add = () => formSheet('Yeni ölçü alanı', [{ k: 'name', label: 'Alan adı', required: true }], async ({ name }) => {
    if (list.some(f => f.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) { toast('Bu alan zaten var'); return false; }
    await setFields([...list, { name, hidden: false, goal: null }], refresh);
  });
  return h('details', { class: 'card' }, h('summary', {}, 'Ölçü alanları ve hedefleri'),
    h('ul', { class: 'list' }, list.map((f, i) => h('li', { class: 'field-row' },
      h('input', { type: 'checkbox', checked: !f.hidden, 'aria-label': `${f.name} görünsün`, onchange: e => patch(i, { hidden: !e.target.checked }) }),
      h('span', {}, f.name),
      button(f.goal ? `${fmt(f.goal)} cm` : 'Hedef', () => goal(f, i)),
      h('button', { type: 'button', class: 'icon', 'aria-label': `${f.name} yukarı taşı`, disabled: i === 0, onclick: () => move(i) }, '↑')))),
    button('+ Özel alan ekle', add, 'wide'));
}

function pinCard(refresh) {
  const on = !!state.pin;
  const change = async () => { if (await confirmPin() && await createPin()) { toast('PIN kaydedildi'); refresh(); } };
  const disable = async () => { if (await confirmPin()) { await setKv('pin', null); toast('PIN kapatıldı'); refresh(); } };
  return card('PIN kilidi',
    button(on ? 'PIN\'i değiştir' : 'PIN oluştur', change, on ? 'wide' : 'primary wide'),
    on && button('PIN\'i kapat', disable, 'wide'),
    on && autoForm([{ k: 'lockAfter', label: 'Arka planda kalınca kilitle', type: 'select', value: state.settings.lockAfter, options: [[0, 'Hemen'], [60, '1 dakika sonra'], [300, '5 dakika sonra']] }]));
}

async function deleteAll() {
  if (!await confirmBox('Tüm veriler silinsin mi?', 'Kayıtlar, fotoğraflar ve ayarlar silinecek. Önce yedek almanı öneririm.', 'Devam')) return;
  if (!await confirmBox('Emin misin?', 'Bu işlem geri alınamaz.', 'Her şeyi sil')) return;
  await wipe();
  location.hash = '';
  location.reload();
}

export function settingsView(refresh) {
  const s = state.settings;
  const storage = h('p', { class: 'muted' }, 'Depolama bilgisi alınamıyor.');
  Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]).then(([e, persisted]) => {
    if (e) storage.textContent = `Kullanılan: ${fmt(e.usage / 1048576, 1)} MB · Kalıcı depolama: ${persisted ? 'açık' : 'tarayıcı henüz onaylamadı'}`;
  });
  return [
    card('Profil', autoForm([
      { k: 'name', label: 'İsim', value: s.name },
      { k: 'height', label: 'Boy (cm)', type: 'num', value: s.height, min: 100, max: 250 },
      { k: 'birthYear', label: 'Doğum yılı', type: 'num', value: s.birthYear, min: 1900, max: new Date().getFullYear() - 10 },
      { k: 'sex', label: 'Cinsiyet', type: 'select', value: s.sex, options: [['female', 'Kadın'], ['male', 'Erkek']] },
      { k: 'activity', label: 'Aktivite', type: 'select', value: s.activity, options: ACTIVITIES },
    ])),
    card('Hedefler', autoForm([
      { k: 'goalKg', label: 'Hedef kilo (kg)', type: 'num', value: s.goalKg, min: 20, max: 400 },
      { k: 'calorieTarget', label: 'Günlük kalori hedefi (kcal)', type: 'num', value: s.calorieTarget, max: 20000 },
    ])),
    card('Tartı farkı', autoForm([{ k: 'scaleDiff', label: 'Diyetisyen tartısı ev tartısından kaç kg farklı?', type: 'num', value: s.scaleDiff, min: -10, max: 10, required: true }]),
      h('p', { class: 'muted' }, 'Diyetisyen tartısı daha fazla gösteriyorsa artı (ör. 1), daha az gösteriyorsa eksi (ör. -1) yaz.')),
    fieldEditor(refresh),
    card('Görünüm', autoForm([{ k: 'theme', label: 'Tema', type: 'select', value: s.theme, options: [['auto', 'Telefona uy'], ['light', 'Açık'], ['dark', 'Koyu']] }])),
    pinCard(refresh),
    card('Yedek',
      h('p', { class: 'muted' }, state.lastBackup ? `Son yedek: ${formatDate(state.lastBackup)}` : 'Henüz yedek alınmadı.'),
      button('Yedek indir', () => backupNow(refresh), 'primary wide'),
      button('Yedekten / dosyadan yükle', () => restorePicker(() => { applyTheme(); refresh(); }), 'wide')),
    card('Depolama', storage),
    card('Gizlilik', h('p', { class: 'muted' }, 'Verilerin yalnızca bu telefonda. Uygulama internete hiçbir şey göndermez.'),
      button('Tüm verileri sil', deleteAll, 'danger wide')),
    h('p', { class: 'muted center' }, `${APP_NAME} · sürüm ${VERSION}`),
  ];
}
