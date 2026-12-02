import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DESTEK_BILGI, DESTEK_BILGI_SURUM, DESTEK_KARTLARI} from './destek-bilgi.mjs';
import {destekGecmisiniTemizle, destekIstegi} from '../hizirusta-app/www/destek.mjs';

const kok = new URL('../', import.meta.url);

test('destek istemi sınırlı düz metindir; kaynak yolları ve bakım çapaları dışarı verilmez', () => {
  assert.equal(typeof DESTEK_BILGI, 'string');
  assert.ok(DESTEK_BILGI.length > 1000 && DESTEK_BILGI.length <= 16000);
  assert.match(DESTEK_BILGI_SURUM, /^\d{4}-\d{2}-\d{2}\.\d+$/);
  assert.equal(new Set(DESTEK_KARTLARI.map(k => k.id)).size, DESTEK_KARTLARI.length);
  for (const kart of DESTEK_KARTLARI) {
    assert.ok(DESTEK_BILGI.includes(kart.baslik));
    assert.ok(DESTEK_BILGI.includes(kart.metin));
    for (const kaynak of kart.kaynaklar) assert.ok(!DESTEK_BILGI.includes(kaynak), kaynak);
  }
  assert.doesNotMatch(DESTEK_BILGI, /\b(?:Bearer|ec-sxHesap|KOD_OZET|localhost)\b/);
});

test('destek kartlarındaki menü ve davranış kanıtları gerçek uygulama kaynaklarında bulunur', async () => {
  const kaynaklar = new Map();
  for (const kart of DESTEK_KARTLARI) {
    assert.ok(kart.kaynaklar.length > 0 && kart.capalar.length > 0, kart.id);
    for (const dosya of kart.kaynaklar) {
      assert.match(dosya, /^(?:hizirusta-app|santiyex-sunucu)\//);
      assert.ok(!dosya.includes('..'), dosya);
      if (!kaynaklar.has(dosya)) kaynaklar.set(dosya, await readFile(new URL(dosya, kok), 'utf8'));
    }
    for (const [dosya, metin] of kart.capalar) {
      assert.ok(kart.kaynaklar.includes(dosya), `${kart.id}: kaynaksız çapa`);
      assert.ok(metin.length > 5, `${kart.id}: anlamlı kaynak metni gerekir`);
      assert.ok(kaynaklar.get(dosya).includes(metin), `${kart.id}: ${dosya} içinde bulunamadı: ${metin}`);
    }
  }
});

test('destek kartındaki metin geçmişi ve eski fotoğrafları yeniden göndermeme bilgisi gerçek istemci sözleşmesine uyar', () => {
  const kart = DESTEK_KARTLARI.find(k => k.id === 'destek_ekrani');
  assert.ok(kart, 'Destek kendi kullanımını anlatan kaynaklı bir kart içermeli');
  for (const etiket of ['Yapay zekâ desteği aç', 'Fotoğrafı kaldır', 'Tekrar dene', 'Sohbeti temizle']) {
    assert.ok(kart.metin.includes(etiket), etiket);
  }
  const gecmis = [
    {rol: 'kullanici', metin: 'Önceki ekran', foto: 'eski-fotograf', gorsel: 'eski-gorsel', anahtar: 'gizli'},
    {rol: 'asistan', metin: 'Önceki cevap'},
  ];
  const yalnizMetin = [{rol: 'kullanici', metin: 'Önceki ekran'}, {rol: 'asistan', metin: 'Önceki cevap'}];
  assert.deepEqual(destekGecmisiniTemizle(gecmis), yalnizMetin);
  const istek = destekIstegi({gecmis, metin: 'Yeni soru', baglam: {platform: 'android'}});
  assert.deepEqual(istek.mesajlar, [...yalnizMetin, {rol: 'kullanici', metin: 'Yeni soru'}]);
  assert.ok(!Object.hasOwn(istek, 'gorsel'), 'Geçmişteki fotoğraf yeni isteğe eklenmemeli');
  assert.doesNotMatch(JSON.stringify(istek), /eski-fotograf|eski-gorsel|gizli/);
});
