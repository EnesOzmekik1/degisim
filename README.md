# Değişim

Kilo, ölçü, kalori ve gelişim fotoğraflarını takip eden, iPhone ana ekranına eklenen çevrimdışı web uygulaması.

**Uygulama:** https://enesozmekik1.github.io/degisim/

## Gizlilik
- Tüm veriler yalnızca cihazdaki IndexedDB'de durur. Hiçbir veri internete gönderilmez.
- Analytics, harici font, CDN ve harici istek yoktur; Content-Security-Policy ile de engellenmiştir.
- Yedek dosyası (zip) şifreli değildir; güvenli bir yerde sakla.
- Bu depoya kişisel veri eklenmez.

## Kurulum (iPhone, iOS 16.4+)
1. Yayın adresini **Safari**'de aç.
2. Paylaş düğmesine dokun → **Ana Ekrana Ekle**.
3. Ana ekrandaki simgeden aç ve kurulumu tamamla.

## Geliştirme
Build adımı ve bağımlılık yok.

```bash
npm run serve
```

```bash
npm test
```

Dosya değiştirdiğinde `js/config.js` ve `sw.js` içindeki `VERSION` değerini birlikte artır.

ZIP için [fflate](https://github.com/101arrowz/fflate) (MIT) `js/lib/` içine kopyalanmıştır.
