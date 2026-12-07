// PIN: PBKDF2 ile hash, tuş takımı, otomatik kilit.
import { setKv, state, wipe } from '../db/store.js';
import { button, confirmBox, h } from '../ui/dom.js';

const ITERATIONS = 150000, MAX_TRIES = 5, WAIT_MS = 30000;
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function derive(pin, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

async function verify(pin) {
  const { salt, hash, iterations } = state.pin;
  return await derive(pin, unb64(salt), iterations) === hash;
}

const setBlur = on => document.documentElement.classList.toggle('locked', on);

/** Tam ekran tuş takımı. check(pin) true dönerse kapanır. */
function keypad({ title, check, cancel, footer }) {
  return new Promise(resolve => {
    let digits = '', busy = false;
    const dots = h('div', { class: 'dots', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => h('i')));
    const heading = h('h2', {}, title);
    const message = h('p', { class: 'lock-msg', role: 'alert' });
    const paint = () => [...dots.children].forEach((d, i) => d.classList.toggle('on', i < digits.length));
    const done = value => { overlay.remove(); document.removeEventListener('keydown', onkey); resolve(value); };
    const press = async d => {
      if (busy) return;
      digits = d === '⌫' ? digits.slice(0, -1) : digits + d;
      paint();
      if (digits.length < 4) return;
      busy = true;
      if (await check(digits, { heading, message }) === true) return done(digits);
      digits = ''; busy = false; paint();
    };
    const onkey = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); };
    const overlay = h('div', { class: 'lock', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'big', 'aria-hidden': 'true' }, '💜'), heading, dots, message,
      h('div', { class: 'keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(k =>
        (k ? h('button', { type: 'button', 'aria-label': k === '⌫' ? 'Sil' : k, onclick: () => press(k) }, k) : h('span')))),
      cancel && button('Vazgeç', () => done(null), 'link'),
      footer);
    document.addEventListener('keydown', onkey);
    document.body.append(overlay);
  });
}

async function checkUnlock(pin, { message }) {
  const guard = state.lock ?? { fails: 0, until: 0 };
  const wait = Math.ceil((guard.until - Date.now()) / 1000);
  if (wait > 0) { message.textContent = `Biraz bekleyelim: ${wait} sn`; return false; }
  if (await verify(pin)) { await setKv('lock', { fails: 0, until: 0 }); return true; }
  const fails = guard.fails + 1;
  const blocked = fails >= MAX_TRIES;
  await setKv('lock', { fails: blocked ? 0 : fails, until: blocked ? Date.now() + WAIT_MS : 0 });
  message.textContent = blocked ? 'Çok fazla deneme oldu. 30 sn sonra tekrar dene.' : 'PIN eşleşmedi, tekrar dener misin?';
  return false;
}

// Onay panelleri kilit ekranının üstünde görünmeli: .over sınıfı
async function forgot() {
  const ask = (title, text, ok) => {
    const answer = confirmBox(title, text, ok);
    [...document.querySelectorAll('.sheet-wrap')].at(-1).classList.add('over');
    return answer;
  };
  if (!await ask('PIN\'i unuttun mu?', 'PIN geri alınamaz. Devam edersen tüm kayıtlar ve fotoğraflar silinir. Elinde yedek varsa sıfırladıktan sonra geri yükleyebilirsin.', 'Devam')) return;
  if (!await ask('Son kez soruyorum', 'Tüm veriler kalıcı olarak silinecek. Emin misin?', 'Her şeyi sil')) return;
  await wipe();
  location.reload();
}

let locked = false;
export async function lock() {
  if (locked || !state.pin) return;
  locked = true;
  setBlur(true);
  await keypad({ title: 'PIN\'ini gir', check: checkUnlock, footer: button('PIN\'i unuttum', forgot, 'link') });
  locked = false;
  setBlur(false);
}

/** Mevcut PIN'i sorar (ayar değiştirmeden önce). */
export const confirmPin = async () => !state.pin || await keypad({ title: 'Mevcut PIN', check: checkUnlock, cancel: true }) != null;

/** PIN'i iki kez sorup kaydeder. Vazgeçilirse false. */
export async function createPin() {
  const title = '4 haneli PIN belirle';
  let first = null;
  const pin = await keypad({
    title, cancel: true,
    check: (digits, { heading, message }) => {
      if (first === null) { first = digits; heading.textContent = 'Bir kez daha gir'; message.textContent = ''; return false; }
      if (first === digits) return true;
      first = null; heading.textContent = title; message.textContent = 'İkisi aynı olmadı, baştan alalım.';
      return false;
    },
  });
  if (pin == null) return false;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await setKv('pin', { salt: b64(salt), hash: await derive(pin, salt, ITERATIONS), iterations: ITERATIONS });
  await setKv('lock', { fails: 0, until: 0 });
  return true;
}

export function autoLock() {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (!state.pin) return;
    if (document.hidden) { hiddenAt = Date.now(); setBlur(true); return; } // uygulama değiştiricide içerik görünmesin
    if (locked) return;
    if (Date.now() - hiddenAt >= state.settings.lockAfter * 1000) lock();
    else setBlur(false);
  });
}
