import { APP_NAME } from '../config.js';
import { setSettings, state } from '../db/store.js';
import { button, fields, h } from '../ui/dom.js';
import { restorePicker } from './backup.js';
import { createPin } from './lock.js';

const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/** İlk kurulum. Bitince çözülür. */
export const onboarding = () => new Promise(resolve => {
  const root = h('div', { class: 'onboarding' });
  const finish = async () => { await setSettings({ onboarded: true }); root.remove(); resolve(); };
  const show = (...content) => { root.replaceChildren(h('div', {}, content)); root.scrollTop = 0; };

  // iOS'ta Safari ile ana ekran uygulamasının deposu ayrıdır: önce eklemek gerekir.
  const install = () => show(
    h('div', { class: 'big' }, '📲'), h('h1', {}, 'Önce ana ekrana ekle'),
    h('ol', {},
      h('li', {}, 'Bu sayfayı Safari\'de aç.'),
      h('li', {}, 'Paylaş düğmesine dokun (kare ve yukarı ok).'),
      h('li', {}, '"Ana Ekrana Ekle"yi seç, sonra "Ekle".'),
      h('li', {}, `Ana ekrandaki ${APP_NAME} simgesinden aç ve kuruluma orada devam et.`)),
    h('p', { class: 'note' }, 'Safari\'de girdiğin veriler ana ekran uygulamasına taşınmaz.'),
    button('Yine de burada devam et', profile, 'wide'));

  const step = (title, defs, next, extra) => {
    const form = fields(defs);
    show(h('h1', {}, title), h('form', {
      novalidate: true,
      onsubmit: async e => {
        e.preventDefault();
        const v = form.read();
        if (v) { await setSettings(v); next(); }
      },
    }, form.nodes, h('button', { type: 'submit', class: 'btn primary wide' }, 'Devam')),
    extra,
    h('p', { class: 'muted center' }, 'Hepsi isteğe bağlı, sonra Ayarlar\'dan değiştirebilirsin.'));
  };

  function profile() {
    const s = state.settings;
    step('Hoş geldin 💜', [
      { k: 'name', label: 'İsmin', value: s.name },
      { k: 'height', label: 'Boyun (cm)', type: 'num', value: s.height, min: 100, max: 250 },
      { k: 'birthYear', label: 'Doğum yılın', type: 'num', value: s.birthYear, min: 1900, max: new Date().getFullYear() - 10 },
      { k: 'sex', label: 'Cinsiyet (kalori hesabı için)', type: 'select', value: s.sex, options: [['female', 'Kadın'], ['male', 'Erkek']] },
    ], goal, button('Yedekten / dosyadan yükle', () => restorePicker(finish), 'link'));
  }
  const goal = () => step('Hedefin', [{ k: 'goalKg', label: 'Hedef kilo (kg)', type: 'num', value: state.settings.goalKg, min: 20, max: 400 }], pin);
  const pin = () => show(
    h('div', { class: 'big' }, '🔒'), h('h1', {}, 'Gizliliğin için PIN'),
    h('p', {}, 'Telefonun başkasının elindeyken kayıtların görünmesin.'),
    button('PIN oluştur', async () => { if (await createPin()) finish(); }, 'primary wide'),
    button('Şimdilik atla', finish, 'wide'));

  document.body.append(root);
  if (standalone()) profile(); else install();
});
