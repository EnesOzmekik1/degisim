export const APP_NAME = 'Değişim';
export const VERSION = '1.0.3'; // sw.js içindeki VERSION ile aynı olmalı
export const SCHEMA_VERSION = 1; // data.json şeması

// Güncellemeyle gelen, bir kez gösterilen not. Yeni not için id'yi değiştir. Repo açıktır: kişisel bilgi yazma.
export const NOTE = {
  id: '2026-12-13',
  title: 'Sana bir not var',
  text: 'Ölçülerini yazıyorsun, kendine zaman ayırıyorsun; asıl değişim tam da böyle başlıyor. Tartı bazen inat eder, sen etme: yavaş da olsa yol alıyorsun. Bugün kendinle gurur duy, ben duyuyorum! 🌷 — Kardeşin',
};

export const HOME_SCALE = 'Ev tartısı';
export const DIET_SCALE = 'Diyetisyen hassas tartı';
export const FIELDS = ['Bel', 'Alt göbek', 'Kalça/Popo', 'Basen', 'Göğüs', 'Sağ kol', 'Sol kol', 'Kol', 'Sağ üst bacak', 'Sol üst bacak', 'Bacak'];
export const CATEGORIES = ['Önden', 'Yandan', 'Arkadan', 'Bacaklar', 'Kollar'];
export const ACTIVITIES = [
  [1.2, 'Hareketsiz — masa başı, spor yok'],
  [1.375, 'Hafif — haftada 1-3 gün hareket'],
  [1.55, 'Orta — haftada 3-5 gün spor'],
  [1.725, 'Yüksek — haftada 6-7 gün spor'],
  [1.9, 'Çok yüksek — ağır iş veya günde 2 antrenman'],
];
export const PLANS = [[0, 'Kilomu koruyayım'], [250, 'Yavaş vereyim (−250 kcal)'], [500, 'Orta hızda (−500 kcal)'], [750, 'Hızlı (−750 kcal)']];

export const DEFAULT_SETTINGS = {
  onboarded: false, name: '', height: null, birthYear: null, sex: 'female', activity: 1.375, plan: 500,
  goalKg: null, calorieTarget: null, scaleDiff: 1, normalize: false, theme: 'auto', lockAfter: 60,
  fields: FIELDS.map(name => ({ name, hidden: false, goal: null })),
};
