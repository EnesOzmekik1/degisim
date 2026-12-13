// Açılış ve yönlendirme.
import { APP_NAME } from './config.js';
import { load, state } from './db/store.js';
import { achievementsView, celebrate, showNote } from './features/achievements.js';
import { caloriesView } from './features/calories.js';
import { galleryView } from './features/gallery.js';
import { homeView } from './features/home.js';
import { autoLock, lock } from './features/lock.js';
import { measuresView } from './features/measures.js';
import { onboarding } from './features/onboarding.js';
import { settingsView } from './features/settings.js';
import { weightView } from './features/weight.js';
import { button, closeSheets, h, releaseUrls, toast } from './ui/dom.js';
import { applyTheme } from './ui/theme.js';

const TABS = [['ozet', '🏠', 'Özet'], ['kilo', '⚖️', 'Kilo'], ['olcu', '📏', 'Ölçüler'], ['kalori', '🍎', 'Kalori'], ['galeri', '📸', 'Galeri']];
const VIEWS = { ozet: homeView, kilo: weightView, olcu: measuresView, kalori: caloriesView, galeri: galleryView, ayarlar: settingsView, basarilar: achievementsView };
const TITLES = { ...Object.fromEntries(TABS.map(t => [t[0], t[2]])), ayarlar: 'Ayarlar', basarilar: 'Başarılar' };

const root = document.getElementById('app');
const route = () => (VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'ozet');

function render() {
  const name = route();
  // Aynı sayfa yenilenirken açık bölümler ve kaydırma korunur
  const open = [...root.querySelectorAll('details')].map(d => d.open);
  const same = root.dataset.view === name;
  const scroll = same ? scrollY : 0;
  const sub = name === 'ayarlar' || name === 'basarilar';
  releaseUrls();
  root.dataset.view = name;
  const hello = state.settings.name ? `Merhaba, ${state.settings.name}` : APP_NAME;
  root.replaceChildren(
    h('header', { class: 'top' },
      sub && h('a', { href: '#ozet', class: 'icon', 'aria-label': 'Özet\'e dön' }, '‹'),
      h('h1', {}, name === 'ozet' ? hello : TITLES[name]),
      name === 'ozet' && h('nav', {},
        h('a', { href: '#basarilar', class: 'icon', 'aria-label': 'Başarılar' }, '🏆'),
        h('a', { href: '#ayarlar', class: 'icon', 'aria-label': 'Ayarlar' }, '⚙️'))),
    h('main', {}, VIEWS[name](refresh)),
    h('nav', { class: 'tabs', 'aria-label': 'Sekmeler' }, TABS.map(([id, icon, label]) =>
      h('a', { href: `#${id}`, 'aria-current': id === name ? 'page' : null }, h('span', { 'aria-hidden': 'true' }, icon), label))));
  if (same) root.querySelectorAll('details').forEach((d, i) => { d.open = open[i] ?? false; });
  scrollTo(0, scroll);
}

async function refresh() {
  render();
  await celebrate();
}

function registerWorker() {
  if (!('serviceWorker' in navigator)) return;
  // Yalnızca kullanıcı "Yenile" dediyse yeniden yüklenir
  let wanted = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (wanted) { wanted = false; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const banner = () => {
      if (!navigator.serviceWorker.controller || document.querySelector('.update')) return;
      document.body.append(h('div', { class: 'update', role: 'status' }, h('span', {}, 'Yeni sürüm hazır'), button('Yenile', () => {
        wanted = true;
        if (reg.waiting) reg.waiting.postMessage('skip'); else location.reload(); // en son bekleyen sürüm
      }, 'primary')));
    };
    if (reg.waiting) banner();
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker.addEventListener('statechange', () => { if (worker.state === 'installed') banner(); });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}

async function boot() {
  document.title = APP_NAME;
  registerWorker();
  await load();
  applyTheme();
  autoLock();
  navigator.storage?.persist?.().catch(() => {});
  if (state.pin) await lock();
  if (!state.settings.onboarded) { await onboarding(); applyTheme(); }
  addEventListener('hashchange', () => { closeSheets(); refresh(); });
  await refresh();
  showNote();
}

boot().catch(e => {
  console.error(e);
  toast('Uygulama açılamadı. Safari\'de gizli sekme kullanmadığından emin ol.');
});
