import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {destekSinirla} from './destek-sinir.mjs';

async function sorgu(anahtar, en = 30, simdi = 1000) {
  let s;
  const DB = {prepare(sql) { return {bind(...parametreler) {
    s = {sql, parametreler}; return {first: async () => ({deger: 1})};
  }}; }};
  assert.equal(await destekSinirla({DB}, anahtar, [en, 3600], {simdiImpl: () => simdi}), true);
  return s;
}

test('Destek sayacı tek D1 first sorgusunda izin veya ret üretir; belirsiz sonuç kapalıdır', async () => {
  for (const [sonuc, beklenen] of [[{deger: 1}, true], [{deger: 30}, true], [null, false],
    [undefined, 'hata'], [{}, 'hata'], [{deger: 0}, 'hata'], [{deger: 31}, 'hata']]) {
    let sorgular = 0;
    const DB = {prepare() { sorgular++; return {bind() { return {first: async () => sonuc}; }}; }};
    const p = destekSinirla({DB}, 'destekcihaz:test-cihaz', [30, 3600]);
    if (beklenen === 'hata') await assert.rejects(p, /sonucu doğrulanamadı/);
    else assert.equal(await p, beklenen);
    assert.equal(sorgular, 1);
  }
  await assert.rejects(destekSinirla({DB: {prepare() { throw new Error('D1 arızası'); }}},
    'destekcihaz:test-cihaz', [30, 3600]), /D1 arızası/);
});

test('Başka uçların sayaçları ve bozuk sınır/zaman ayarları yazılmaz', async () => {
  const env = {DB: {prepare() { assert.fail('Geçersiz ayarla DB sorgulanmamalı'); }}};
  for (const [anahtar, en, sure, simdi] of [
    ['yz:birisi', 30, 3600, 1000], ['destekcihaz:', 30, 3600, 1000],
    ['destekip:' + 'a'.repeat(130), 30, 3600, 1000], ['destekip:yerel', 0, 3600, 1000],
    ['destekip:yerel', 30, 0, 1000], ['destekip:yerel', 30, 0.5, 1000],
    ['destekip:yerel', 30, 3600, NaN], ['destekip:yerel', 30, 3600, Number.MAX_SAFE_INTEGER],
  ]) await assert.rejects(destekSinirla(env, anahtar, [en, sure], {simdiImpl: () => simdi}), /yapılandırması geçersiz/);
});

test('Gerçek SQLite: sınırlar, pencere yenileme ve ayrı bağlantılardan yarışlar aşılmaz', async () => {
  // SQL veya bind sırası yeniden yazılmaz: üretim fonksiyonunun D1'e verdiği
  // sorgular, deponun gerçek sayac şemasıyla sqlite3 üzerinde çalıştırılır.
  // Python standart kütüphanesi Ubuntu CI'da vardır; Node 20'de node:sqlite gerekmez.
  const sema = readFileSync(new URL('./sema.sql', import.meta.url), 'utf8')
    .match(/^CREATE TABLE IF NOT EXISTS sayac \([^\n]+\);$/m)?.[0];
  assert.ok(sema, 'Gerçek sayac şeması bulunmalı');
  const veri = {sema,
    cihaz: await sorgu('destekcihaz:test-cihaz'),
    erken: await sorgu('destekcihaz:test-cihaz', 30, 3_600_999),
    yenile: await sorgu('destekcihaz:test-cihaz', 30, 3_601_000),
    ip: await sorgu('destekip:192.0.2.1', 150),
    yeni: await sorgu('destekcihaz:yeni-cihaz'),
    son: await sorgu('destekcihaz:son-hak'),
    suresiDolan: await sorgu('destekcihaz:suresi-dolan'),
  };
  const program = String.raw`
import concurrent.futures, json, os, sqlite3, sys, tempfile
d = json.load(sys.stdin)
def uygula(c, q):
    rows = c.execute(q['sql'], q['parametreler']).fetchall()
    return rows[0][0] if rows else None
c = sqlite3.connect(':memory:', isolation_level=None)
c.execute(d['sema'])
assert [uygula(c, d['cihaz']) for _ in range(30)] == list(range(1, 31))
assert uygula(c, d['cihaz']) is None
assert uygula(c, d['erken']) is None
assert c.execute('SELECT bitis FROM sayac WHERE anahtar=?', (d['cihaz']['parametreler'][0],)).fetchone()[0] == 3601000
assert uygula(c, d['yenile']) == 1
assert uygula(c, d['yenile']) == 2
assert c.execute('SELECT bitis FROM sayac WHERE anahtar=?', (d['cihaz']['parametreler'][0],)).fetchone()[0] == 7201000
assert [uygula(c, d['ip']) for _ in range(150)] == list(range(1, 151))
assert uygula(c, d['ip']) is None
assert uygula(c, d['yeni']) == 1
c.close()
ozet = {}
for ad, seed, adet, beklenen in [
    ('yeni', None, 60, list(range(1, 31))),
    ('son', (29, 3601000), 20, [30]),
    ('suresiDolan', (30, 1000), 60, list(range(1, 31))),
]:
    with tempfile.TemporaryDirectory(prefix='sx-destek-sinir-') as dizin:
        yol = os.path.join(dizin, 'sayac.sqlite')
        c = sqlite3.connect(yol, isolation_level=None)
        c.execute(d['sema'])
        q = d[ad]
        if seed is not None:
            c.execute('INSERT INTO sayac VALUES (?, ?, ?)', (q['parametreler'][0], *seed))
        c.close()
        def dene(_):
            db = sqlite3.connect(yol, timeout=15, isolation_level=None)
            try:
                return uygula(db, q)
            finally:
                db.close()
        with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
            izinler = list(pool.map(dene, range(adet)))
        gercek = sorted(n for n in izinler if n is not None)
        assert gercek == beklenen, (ad, gercek, beklenen)
        c = sqlite3.connect(yol)
        son = c.execute('SELECT deger, bitis FROM sayac WHERE anahtar=?', (q['parametreler'][0],)).fetchone()
        assert son == (30, 3601000), (ad, son)
        c.close()
        ozet[ad] = {'istek': adet, 'izin': len(gercek)}
print(json.dumps(ozet))
`;
  const r = execFileSync(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), ['-c', program], {input: JSON.stringify(veri), encoding: 'utf8', timeout: 30000});
  assert.deepEqual(JSON.parse(r), {yeni: {istek: 60, izin: 30}, son: {istek: 20, izin: 1}, suresiDolan: {istek: 60, izin: 30}});
});

