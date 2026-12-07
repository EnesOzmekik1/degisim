import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { DEFAULT_SETTINGS, DIET_SCALE, HOME_SCALE, VERSION } from '../js/config.js';
import * as c from '../js/core/calc.js';
import { buildData, combine, validate } from '../js/core/schema.js';

const sample = () => JSON.parse(readFileSync(new URL('./ornek-data.json', import.meta.url)));
const emptyState = () => ({ settings: { ...DEFAULT_SETTINGS }, weights: [], measures: [], calories: [], wins: [], photos: [], badges: {}, pin: null });

test('ondalık ayrıştırma: virgül ve nokta', () => {
  assert.equal(c.parseNum('63,7'), 63.7);
  assert.equal(c.parseNum(' 63.7 '), 63.7);
  for (const bad of ['', 'abc', '1,2,3', '6e3', null]) assert.equal(c.parseNum(bad), null);
});

test('tarih ve sayı biçimi', () => {
  assert.equal(c.formatDate('2026-10-06'), '6 Ekim 2026');
  assert.equal(c.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(c.weekStart('2026-12-06'), '2026-11-30'); // pazar → önceki pazartesi
  assert.equal(c.isDate('2026-02-30'), false);
  assert.equal(c.signed(-5.7), '−5,7');
  assert.equal(c.signed(0), '0');
});

test('BMR, TDEE ve güvenlik sınırları', () => {
  assert.equal(c.bmr({ sex: 'female', kg: 70, cm: 170, age: 30 }), 1451.5);
  assert.equal(c.bmr({ sex: 'male', kg: 70, cm: 170, age: 30 }), 1617.5);
  const normal = c.calorieTarget({ sex: 'female', kg: 70, cm: 170, age: 30, activity: 1.55, deficit: 500 });
  assert.deepEqual([normal.tdee, normal.target, normal.floored, normal.capped], [2250, 1750, false, false]);
  const low = c.calorieTarget({ sex: 'female', kg: 55, cm: 160, age: 40, activity: 1.2, deficit: 750 });
  assert.deepEqual([low.target, low.floored, low.capped], [1200, true, true]); // 55 kg → en fazla 605 kcal açık
  assert.equal(c.calorieTarget({ sex: 'male', kg: 55, cm: 160, age: 60, activity: 1.2, deficit: 750 }).target, 1500);
});

test('normalizasyon ve hareketli ortalama', () => {
  assert.equal(c.normalizeKg({ kg: 71, scale: DIET_SCALE }, 1), 70);
  assert.equal(c.normalizeKg({ kg: 71, scale: HOME_SCALE }, 1), 71);
  const pts = [{ date: '2026-01-01', y: 80 }, { date: '2026-01-07', y: 78 }, { date: '2026-01-08', y: 76 }];
  assert.deepEqual(c.movingAverage(pts).map(p => p.y), [80, 79, 77]);
  assert.equal(c.windowAverage(pts, '2026-03-01'), null);
});

test('haftalık seri', () => {
  const dates = ['2026-01-05', '2026-01-14', '2026-01-19', '2026-02-09'];
  assert.deepEqual(c.streak(dates, '2026-02-10'), { current: 1, best: 3 });
  assert.equal(c.streak(dates, '2026-02-17').current, 1); // bu hafta boş: bozulmaz
  assert.equal(c.streak(dates, '2026-02-24').current, 0);
});

test('dönüm noktaları', () => {
  const weights = [{ date: '2026-01-05', kg: 80, scale: HOME_SCALE }, { date: '2026-01-12', kg: 77, scale: HOME_SCALE }];
  const measures = [{ date: '2026-01-05', values: { Bel: 90 } }, { date: '2026-02-05', values: { Bel: 85 } }];
  const dates = [0, 7, 14, 21].map(d => c.addDays('2026-01-05', d));
  assert.deepEqual(c.milestones({ weights, measures, dates, diff: 1, goalKg: 74, now: '2026-02-05' }),
    ['kg-1', 'kg-2', 'kg-3', 'hedef-25', 'hedef-50', 'cm-Bel', 'hafta-4']);
  // yalnızca tartı farkından doğan düşüş kutlanmaz
  const mixed = [{ date: '2026-01-05', kg: 81, scale: DIET_SCALE }, { date: '2026-01-06', kg: 80, scale: HOME_SCALE }];
  assert.deepEqual(c.milestones({ weights: mixed, measures: [], dates: [], diff: 1, goalKg: null, now: '2026-01-06' }), []);
  assert.equal(c.badgeInfo('cm-Alt göbek').title, 'Alt göbek: −5 cm');
});

test('örnek içe aktarma dosyası doğrulanır ve birleştirilir', () => {
  const data = validate(sample());
  assert.equal(data.weights[1].kg, 78.5);
  assert.equal(data.weights[2].scale, HOME_SCALE);
  const once = combine(emptyState(), data, false);
  const twice = combine(once, validate(sample()), false); // tekrar yükleme çoğaltmaz
  assert.equal(twice.weights.length, 3);
  assert.equal(twice.measures.length, 2);
  assert.ok(twice.settings.fields.some(f => f.name === 'Örnek özel alan'));
  assert.equal(twice.settings.goalKg, 70);
});

test('dışa aktar → doğrula → değiştir döngüsü kayıpsız', () => {
  const state = combine(emptyState(), validate(sample()), false);
  state.photos = [{ id: 'abc', date: '2026-03-02', category: 'Önden', note: '' }];
  state.badges = { 'kg-1': '2026-02-02' };
  state.pin = { salt: 's', hash: 'h', iterations: 1 };
  const file = buildData(state);
  assert.equal(file.pin, undefined); // varsayılan: PIN yedeğe girmez
  assert.equal(file.photos[0].file, 'photos/2026-03-02_onden_abc.jpg');
  const back = combine({ ...emptyState(), pin: state.pin }, validate(JSON.parse(JSON.stringify(file))), true);
  for (const k of ['weights', 'measures', 'calories', 'wins', 'badges', 'settings', 'pin']) assert.deepEqual(back[k], state[k], k);
  assert.equal(validate(buildData(state, { includePin: true })).pin.hash, 'h');
});

test('bozuk yedek reddedilir', () => {
  const bad = patch => () => validate({ ...sample(), ...patch });
  assert.throws(bad({ app: 'x' }), /Değişim yedeği değil/);
  assert.throws(bad({ schemaVersion: 99 }), /daha yeni/);
  assert.throws(bad({ weights: [{ date: '05.01.2026', kg: 70 }] }), /tarih/);
  assert.throws(bad({ weights: [{ date: '2026-01-05', kg: 'çok' }] }), /sayı/);
  assert.throws(bad({ photos: [{ date: '2026-01-05', category: 'x' }] }), /kategori/);
});

test('service worker listesi ve sürümü güncel', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, new RegExp(`VERSION = '${VERSION}'`));
  for (const dir of ['css', 'icons', 'js', 'js/core', 'js/db', 'js/features', 'js/lib', 'js/ui']) {
    for (const f of readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true })) {
      if (f.isFile() && /\.(js|css|png)$/.test(f.name)) assert.ok(sw.includes(`'${dir}/${f.name}'`), `${dir}/${f.name} sw.js listesinde yok`);
    }
  }
});

test('tüm JS dosyaları sözdizimi denetiminden geçer', () => {
  const root = new URL('..', import.meta.url).pathname;
  const files = ['sw.js', ...readdirSync(`${root}js`, { recursive: true }).filter(f => f.endsWith('.js')).map(f => `js/${f}`)];
  for (const f of files) execFileSync(process.execPath, ['--check', f], { cwd: root, stdio: 'pipe' });
});
