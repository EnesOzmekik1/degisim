// Uygulama verisi: bellekte `state`, kalıcılığı IndexedDB'de. Arayüz yalnızca bu dosyayı kullanır.
import { DEFAULT_SETTINGS } from '../config.js';
import { today } from '../core/calc.js';
import { STORES } from '../core/schema.js';
import { tx } from './idb.js';

const KV = ['settings', 'pin', 'badges', 'lastBackup', 'since', 'lock', 'seenNote'];
export const state = {};

export async function load() {
  for (const name of STORES) state[name] = await tx(name, 'readonly', s => s(name).getAll());
  for (const key of KV) state[key] = await tx('kv', 'readonly', s => s('kv').get(key));
  state.settings = { ...DEFAULT_SETTINGS, ...state.settings };
  state.badges ??= {};
  if (!state.since) await setKv('since', today());
}

export async function setKv(key, value) {
  await tx('kv', 'readwrite', s => s('kv').put(value, key));
  state[key] = value;
}
export const setSettings = patch => setKv('settings', { ...state.settings, ...patch });

export async function put(name, record) {
  record.id ??= crypto.randomUUID();
  await tx(name, 'readwrite', s => s(name).put(record));
  state[name] = [...state[name].filter(r => r.id !== record.id), record];
}
export async function remove(name, id) {
  await tx(name, 'readwrite', s => s(name).delete(id));
  state[name] = state[name].filter(r => r.id !== id);
}

/** Geri yükleme: tek işlemde yazılır, yarıda kalırsa eski veri durur. */
export async function replaceAll(data) {
  await tx([...STORES, 'kv'], 'readwrite', s => {
    for (const name of STORES) {
      s(name).clear();
      for (const r of data[name]) s(name).put(r);
    }
    for (const key of ['settings', 'badges', 'pin']) if (data[key]) s('kv').put(data[key], key);
  });
  await load();
}

export async function wipe() {
  await tx([...STORES, 'kv'], 'readwrite', s => { for (const n of [...STORES, 'kv']) s(n).clear(); });
}

/** Seri ve rozetler için kayıt yapılan tüm tarihler */
export const allDates = () => STORES.flatMap(n => state[n].map(r => r.date));
