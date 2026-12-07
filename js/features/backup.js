// Yedek (zip) ve geri yükleme (zip veya json).
import { today } from '../core/calc.js';
import { buildData, combine, counts, validate } from '../core/schema.js';
import { replaceAll, setKv, state } from '../db/store.js';
import { strFromU8, strToU8, unzipSync, zipSync } from '../lib/fflate.js';
import { button, confirmBox, fields, h, sheet, toast } from '../ui/dom.js';
import { shrink } from '../ui/image.js';

export async function makeZip(includePin) {
  const data = buildData(state, { includePin });
  const files = { 'data.json': strToU8(JSON.stringify(data, null, 1)) };
  for (const meta of data.photos) {
    const photo = state.photos.find(p => p.id === meta.id);
    files[meta.file] = [new Uint8Array(await photo.blob.arrayBuffer()), { level: 0 }]; // JPEG zaten sıkışık
  }
  return new File([zipSync(files)], `degisim-yedek-${today()}.zip`, { type: 'application/zip' });
}

export function backupNow(refresh) {
  const form = fields([state.pin && { k: 'pin', label: 'PIN ayarını da yedeğe ekle', type: 'check' }]);
  const out = h('div');
  const saved = async () => { await setKv('lastBackup', today()); refresh(); };
  const prepare = async () => {
    const file = await makeZip(form.read().pin);
    const share = async () => {
      try { await navigator.share({ files: [file] }); } catch (e) {
        if (e.name !== 'AbortError') toast('Paylaşım açılamadı, "İndir" düğmesini dene.');
        return;
      }
      close();
      await saved();
    };
    const download = async () => {
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: file.name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      close();
      await saved();
    };
    const canShare = navigator.canShare?.({ files: [file] });
    out.replaceChildren(
      h('p', {}, `${file.name} hazır (${(file.size / 1048576).toFixed(1)} MB).`),
      ...(canShare ? [button('Paylaş / Dosyalar\'a kaydet', share, 'primary wide')] : []),
      button('İndir', download, canShare ? 'wide' : 'primary wide'));
  };
  const close = sheet('Yedek al', [
    h('p', {}, 'Tüm kayıtların ve fotoğrafların tek bir dosyada. Dosya şifreli değildir, güvenli bir yerde sakla.'),
    form.nodes, button('Yedeği hazırla', prepare, 'wide'), out,
  ]);
}

/** Dosyayı okur ve doğrular. Fotoğraf baytları `blob` olarak eklenir. */
export async function readBackup(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const entries = isZip ? unzipSync(bytes) : null;
  const json = isZip ? entries['data.json'] : bytes;
  if (!json) throw new Error('Zip içinde data.json yok');
  let raw;
  try { raw = JSON.parse(strFromU8(json)); } catch { throw new Error('data.json okunamadı (JSON biçimi bozuk)'); }
  const data = validate(raw);
  if (!isZip && data.photos.length) throw new Error('Fotoğraflar yalnızca zip yedeğinden yüklenebilir');
  for (const photo of data.photos) {
    const content = entries[photo.file];
    if (!content) throw new Error(`Fotoğraf dosyası eksik: ${photo.file}`);
    photo.blob = new Blob([content], { type: 'image/jpeg' });
  }
  return data;
}

export async function applyBackup(data, replace) {
  // Küçük önizlemeler veritabanı işleminden önce üretilir
  const photos = [];
  for (const { file, ...p } of data.photos) photos.push({ ...p, thumb: await shrink(p.blob, 300) });
  await replaceAll(combine(state, { ...data, photos }, replace));
}

export function restorePicker(done) {
  const input = h('input', {
    type: 'file', accept: '.zip,.json,application/zip,application/json', hidden: true,
    onchange: async () => {
      const file = input.files[0];
      input.remove();
      if (!file) return;
      let data;
      try { data = await readBackup(file); } catch (e) { return toast(e.message); }
      const apply = async replace => {
        const ok = await confirmBox(replace ? 'Tümü değiştirilsin mi?' : 'Birleştirilsin mi?',
          replace ? 'Telefondaki mevcut kayıtlar silinip yedektekiler gelecek.' : 'Yedekteki kayıtlar mevcutlara eklenecek.', replace ? 'Değiştir' : 'Birleştir');
        if (!ok) return;
        try { await applyBackup(data, replace); } catch { return toast('Yükleme tamamlanamadı, mevcut verilerin duruyor.'); }
        close();
        toast('Verilerin yüklendi 💜');
        done();
      };
      const close = sheet('Yedek önizleme', [
        h('p', {}, h('b', {}, counts(data))),
        button('Birleştir', () => apply(false), 'primary wide'),
        button('Tümünü değiştir', () => apply(true), 'danger wide'),
      ]);
    },
  });
  document.body.append(input);
  input.click();
}
