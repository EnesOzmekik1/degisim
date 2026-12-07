// Hizalama rehberli çekim: canlı görüntünün üstünde son fotoğraf yarı saydam durur.
import { button, h } from '../ui/dom.js';
import { drawJpeg } from '../ui/image.js';

/** Çekilen JPEG Blob'unu, vazgeçilirse null döner. Kamera yoksa hata atar. */
export async function guidedShot(ghost) {
  let facing = 'environment';
  const open = () => navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
  let stream = await open();
  const stop = () => stream.getTracks().forEach(t => t.stop());

  return new Promise(resolve => {
    const video = h('video', { playsinline: true, autoplay: true });
    video.muted = true;
    video.srcObject = stream;
    const url = ghost && URL.createObjectURL(ghost);
    const overlay = url && h('img', { src: url, alt: '', class: 'ghost', style: { opacity: 0.35 } });
    const done = value => { stop(); if (url) URL.revokeObjectURL(url); root.remove(); resolve(value); };
    const flip = async () => {
      stop();
      facing = facing === 'user' ? 'environment' : 'user';
      try { stream = await open(); video.srcObject = stream; } catch { done(null); }
    };
    const root = h('div', { class: 'camera', role: 'dialog', 'aria-label': 'Rehberli çekim' },
      h('div', { class: 'stage' }, video, overlay),
      overlay ? h('label', { class: 'field' }, h('span', {}, 'Rehber görünürlüğü'),
        h('input', { type: 'range', min: 0, max: 0.8, step: 0.05, value: 0.35, oninput: e => { overlay.style.opacity = e.target.value; } }))
        : h('p', {}, 'Bu kategoride ilk fotoğraf. Sonraki çekimlerde rehber olacak.'),
      h('div', { class: 'row' },
        button('Vazgeç', () => done(null)),
        button('📸 Çek', async () => { if (video.videoWidth) done(await drawJpeg(video, video.videoWidth, video.videoHeight, 1200)); }, 'primary'),
        button('🔄 Çevir', flip)));
    document.body.append(root);
  });
}
