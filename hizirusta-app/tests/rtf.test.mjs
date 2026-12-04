import test from 'node:test';
import assert from 'node:assert/strict';
import {rtfOku} from '../www/rtf.mjs';
import {mahalTablo} from '../www/ihale-hesap.mjs';

const hucreler = L => L.map(x => '\\pard\\intbl ' + x + '\\cell').join('') + '\\row';
const R = String.raw;
const RTF = R`{\rtf1\ansi\ansicpg1254\uc1{\fonttbl{\f0 Times New Roman;}}{\*\generator Deneme;}
{\header \trowd ` + hucreler([R`S\'fdra\par No`, 'Poz No', R`Tan\'fdm\'fd`, R`Mahal Ad\'fd`, 'BODRUM KAT', R`ZEM\'ddN KAT`, '1. KAT']) + R`\pard\par}
\trowd ` + hucreler(['1', '35.160.3101', R`Normal Sorti, ayd\'fdnlatma sortisi [Adet]`, '+', '-', '+']) + R`
\trowd ` + hucreler(['2', '35.170.1102', R`S\u305?va alt\u305?, LED armat\'fcr \{30x30\} [Adet]`, '-', '+', '+']) + R`
\trowd ` + hucreler(['', '', 'TOPLAM', '', '', '']) + R`
\pard\par Tablo d\'fd\'fe\'fd yaz\'fd\par}`;

test('RTF: tablo satırları, Türkçe harfler, üst bilgi ve atlanan bölümler', () => {
  const r = rtfOku(RTF);
  assert.deepEqual(r.ust, [['Sıra No', 'Poz No', 'Tanımı', 'Mahal Adı', 'BODRUM KAT', 'ZEMİN KAT', '1. KAT']]);
  assert.equal(r.govde.length, 3);
  assert.deepEqual(r.govde[1], ['2', '35.170.1102', 'Sıva altı, LED armatür {30x30} [Adet]', '-', '+', '+']);
  assert.equal(r.yazi, 'Tablo dışı yazı');
  assert.throws(() => rtfOku('düz yazı'));
});

test('mahal listesi: kalemler pozuyla alınır, miktar boş kalır, katlar yazılır', () => {
  const {kalemler} = mahalTablo(rtfOku(RTF), 'aydinlatma.rtf');
  assert.equal(kalemler.length, 2);
  assert.deepEqual(kalemler[0], {ad: 'Normal Sorti, aydınlatma sortisi', poz: '35.160.3101', birim: 'adet', miktar: null, mahal: 1,
    kaynak: {dosya: 'aydinlatma.rtf', sayfa: 'mahal listesi', satir: 1}, katlar: ['BODRUM KAT', '1. KAT'], eksik: 'miktar çizimden alınacak'});
  assert.deepEqual(kalemler[1].katlar, ['ZEMİN KAT', '1. KAT']);
});

test('mahal listesi: birim ve miktar sütunu olan mekanik biçim', () => {
  const t = {ust: [['No', 'Poz No', 'İmalatın Cinsi', 'Birim', 'Miktarı', 'Birim Fiyatı', 'Tutarı']], govde: [['1', '25.450.5101', '100 m³/h, Kanal tipi aspiratör', 'Adet', '', '', ''], ['2', '25.300.1101/A', 'Dikişli siyah boru 1/2"', 'm', '125,50', '', '']]};
  const {kalemler} = mahalTablo(t, 'hav.rtf');
  assert.deepEqual(kalemler.map(k => [k.poz, k.birim, k.miktar, k.eksik]), [['25.450.5101', 'adet', null, 'miktar çizimden alınacak'], ['25.300.1101/A', 'm', 125.5, undefined]]);
  assert.equal(mahalTablo({ust: [], govde: [['yalnız yazı']]}, 'x.rtf').kalemler.length, 0);
});
