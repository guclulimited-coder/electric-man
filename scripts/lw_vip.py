#!/usr/bin/env python3
"""Learn World VIP abonelik paketlerini App Store Connect'te hazırlar (haftalık, aylık, yıllık).
Kullanım: lw_vip.py <AuthKey.p8> <anahtar kimliği> <yayıncı kimliği>
İncelemeye GÖNDERMEZ; yalnız paketleri, adlarını ve fiyatlarını oluşturur. Yeniden çalıştırmak güvenlidir."""
import hashlib, json, os, sys, time, urllib.error, urllib.request
import jwt

KEY, KID, ISS = sys.argv[1:4]
BUNDLE = 'com.tusneldax.learnworld'
BASE = 'https://api.appstoreconnect.apple.com'
# Fiyatlar Ömer'in 21 Aralık 2026'da verdiği Türkiye fiyatlarıdır; diğer ülkelere Apple'ın eşdeğeri yazılır.
# VIP Gold (22 Aralık 2026): sınırsız çeviri içeren üst paket, fiyatı VIP'in üç katı. Gold üst seviyededir (1), VIP alt seviyede (2).
PAKETLER = [('lw_gold_haftalik', 'VIP Gold Haftalık', 'ONE_WEEK', 449.99, 1), ('lw_gold_aylik', 'VIP Gold Aylık', 'ONE_MONTH', 749.99, 1), ('lw_gold_yillik', 'VIP Gold Yıllık', 'ONE_YEAR', 4499.99, 1),
            ('lw_vip_haftalik', 'VIP Haftalık', 'ONE_WEEK', 149.99, 2), ('lw_vip_aylik', 'VIP Aylık', 'ONE_MONTH', 249.99, 2), ('lw_vip_yillik', 'VIP Yıllık', 'ONE_YEAR', 1499.99, 2)]
LOG = []
def note(m): LOG.append(str(m).replace('\n', ' ')); print(m, flush=True)
_tok = [None, 0]
def token():
    if time.time() - _tok[1] > 600:
        now = int(time.time())
        _tok[0] = jwt.encode({'iss': ISS, 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'}, open(KEY).read(), algorithm='ES256', headers={'kid': KID, 'typ': 'JWT'}); _tok[1] = time.time()
    return _tok[0]
class ApiError(Exception): pass
def api(method, path, body=None):
    url = path if path.startswith('http') else BASE + path
    req = urllib.request.Request(url, method=method, data=None if body is None else json.dumps(body).encode(), headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read(); return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        txt = e.read().decode(errors='replace')
        try: txt = ' | '.join(f"{x.get('code')}: {x.get('detail') or x.get('title')}" for x in json.loads(txt).get('errors', [])) or txt
        except Exception: pass
        raise ApiError(f'{method} {path.split("?")[0]} -> {e.code} {txt[:500]}')
def get_all(path):
    out, url = [], path
    while url:
        r = api('GET', url); out += r.get('data', []); url = (r.get('links') or {}).get('next')
    return out
def adim(ad, f):
    try: r = f(); note(f'OK {ad}: {r}'); return r
    except Exception as e: note(f'HATA {ad}: {e}'); return None

app = api('GET', f'/v1/apps?filter[bundleId]={BUNDLE}')['data'][0]; APP = app['id']; note(f"uygulama {APP} {app['attributes']['name']}")
def grup():
    g = next((x for x in get_all(f'/v1/apps/{APP}/subscriptionGroups') if x['attributes'].get('referenceName') == 'Learn World VIP'), None)
    if not g: g = api('POST', '/v1/subscriptionGroups', {'data': {'type': 'subscriptionGroups', 'attributes': {'referenceName': 'Learn World VIP'}, 'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']
    var = {x['attributes']['locale'] for x in get_all(f"/v1/subscriptionGroups/{g['id']}/subscriptionGroupLocalizations")}
    for lc in ('tr', 'en-US'):
        if lc not in var: api('POST', '/v1/subscriptionGroupLocalizations', {'data': {'type': 'subscriptionGroupLocalizations', 'attributes': {'name': 'Learn World VIP', 'locale': lc}, 'relationships': {'subscriptionGroup': {'data': {'type': 'subscriptionGroups', 'id': g['id']}}}}})
    return g['id']
GID = adim('abonelik grubu', grup)
if not GID: sys.exit(1)
ULKELER = [t['id'] for t in get_all('/v1/territories?limit=200')]
NOT = 'VIP removes the daily lesson limit and ads and unlocks profile viewers with a daily translation allowance; VIP Gold adds unlimited translation. Purchase screen: Profile tab > VIP. It shows the three plans with price and period, auto-renew terms, Terms of Use, Privacy Policy and Restore Purchases.'
for pid, ad, sure, tl, seviye in PAKETLER:
    def urun():
        s = next((x for x in get_all(f'/v1/subscriptionGroups/{GID}/subscriptions') if x['attributes'].get('productId') == pid), None)
        if not s: s = api('POST', '/v1/subscriptions', {'data': {'type': 'subscriptions', 'attributes': {'name': ad, 'productId': pid, 'subscriptionPeriod': sure, 'familySharable': False, 'groupLevel': seviye, 'reviewNote': NOT}, 'relationships': {'group': {'data': {'type': 'subscriptionGroups', 'id': GID}}}}})['data']
        elif s['attributes'].get('groupLevel') != seviye:
            try: api('PATCH', f"/v1/subscriptions/{s['id']}", {'data': {'type': 'subscriptions', 'id': s['id'], 'attributes': {'groupLevel': seviye}}})
            except ApiError as e: note(f'seviye değişmedi {pid}: {e}')
        return s['id']
    SUB = adim(pid + ' ürün', urun)
    if not SUB: continue
    def yazi():
        gold = 'gold' in pid
        en = ('VIP Gold ' if gold else 'VIP ') + {'ONE_WEEK': 'Weekly', 'ONE_MONTH': 'Monthly', 'ONE_YEAR': 'Yearly'}[sure]
        var = {x['attributes']['locale']: x for x in get_all(f'/v1/subscriptions/{SUB}/subscriptionLocalizations')}
        for lc, (nm, ds) in {'tr': (ad, 'VIP özellikleri ve sınırsız çeviri' if gold else 'Sınırsız bölüm, reklamsız, günde 50 çeviri'), 'en-US': (en, 'All VIP features, unlimited translation' if gold else 'Unlimited lessons, no ads, 50 translations a day')}.items():
            attrs = {'name': nm[:30], 'description': ds[:55]}
            if lc in var:
                try: api('PATCH', f"/v1/subscriptionLocalizations/{var[lc]['id']}", {'data': {'type': 'subscriptionLocalizations', 'id': var[lc]['id'], 'attributes': attrs}})
                except ApiError: pass
            else: api('POST', '/v1/subscriptionLocalizations', {'data': {'type': 'subscriptionLocalizations', 'attributes': dict(attrs, locale=lc), 'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}}}})
        return 'tr, en-US'
    adim(pid + ' yazılar', yazi)
    adim(pid + ' ülkeler', lambda: (api('POST', '/v1/subscriptionAvailabilities', {'data': {'type': 'subscriptionAvailabilities', 'attributes': {'availableInNewTerritories': True}, 'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}, 'availableTerritories': {'data': [{'type': 'territories', 'id': t} for t in ULKELER]}}}}), len(ULKELER))[1])
    def fiyat():
        cur = api('GET', f'/v1/subscriptions/{SUB}/prices?include=subscriptionPricePoint&filter[territory]=TUR&limit=5')
        if cur.get('data'): return 'zaten var ' + ','.join(x['attributes']['customerPrice'] for x in cur.get('included', []) if x['type'] == 'subscriptionPricePoints')
        hepsi = get_all(f'/v1/subscriptions/{SUB}/pricePoints?filter[territory]=TUR&limit=200')
        if not hepsi: raise ApiError('fiyat basamağı okunamadı')
        pt = min(hepsi, key=lambda p: abs(float(p['attributes']['customerPrice']) - tl))
        if abs(float(pt['attributes']['customerPrice']) - tl) > 0.001: note(f"{tl} TL basamağı yok; en yakın {pt['attributes']['customerPrice']} TL kullanıldı")
        api('POST', '/v1/subscriptionPrices', {'data': {'type': 'subscriptionPrices', 'attributes': {'startDate': None, 'preserveCurrentPrice': False}, 'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}, 'subscriptionPricePoint': {'data': {'type': 'subscriptionPricePoints', 'id': pt['id']}}, 'territory': {'data': {'type': 'territories', 'id': 'TUR'}}}}})
        return pt['attributes']['customerPrice'] + ' TL'
    adim(pid + ' Türkiye fiyatı', fiyat)
    def esitle():
        have = {x['relationships']['territory']['data']['id'] for x in get_all(f'/v1/subscriptions/{SUB}/prices?include=territory&limit=200') if x.get('relationships', {}).get('territory', {}).get('data')}
        cur = api('GET', f'/v1/subscriptions/{SUB}/prices?include=subscriptionPricePoint&filter[territory]=TUR&limit=5')
        pp = next((x['id'] for x in cur.get('included', []) if x['type'] == 'subscriptionPricePoints'), None)
        if not pp: raise ApiError('Türkiye fiyatı yok')
        n = 0
        for e in get_all(f'/v1/subscriptionPricePoints/{pp}/equalizations?include=territory&limit=200'):
            t = e['relationships']['territory']['data']['id']
            if t in have: continue
            try:
                api('POST', '/v1/subscriptionPrices', {'data': {'type': 'subscriptionPrices', 'attributes': {'startDate': None, 'preserveCurrentPrice': False}, 'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}, 'subscriptionPricePoint': {'data': {'type': 'subscriptionPricePoints', 'id': e['id']}}, 'territory': {'data': {'type': 'territories', 'id': t}}}}}); n += 1
            except ApiError: pass
        return f'{n} ülke eklendi (önce {len(have)})'
    adim(pid + ' diğer ülke fiyatları', esitle)
    def gorsel():
        # İnceleme görseli olmadan paket 'eksik bilgi' durumunda kalır ve deneme sürümünde de görünmez.
        try:
            if api('GET', f'/v1/subscriptions/{SUB}/appStoreReviewScreenshot').get('data'): return 'zaten var'
        except ApiError: pass
        yol = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'learnworld-magaza', 'vip-inceleme.png'); veri = open(yol, 'rb').read()
        r = api('POST', '/v1/subscriptionAppStoreReviewScreenshots', {'data': {'type': 'subscriptionAppStoreReviewScreenshots', 'attributes': {'fileName': 'vip-inceleme.png', 'fileSize': len(veri)}, 'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}}}})
        for op in r['data']['attributes']['uploadOperations']:
            urllib.request.urlopen(urllib.request.Request(op['url'], method=op['method'], data=veri[op['offset']:op['offset'] + op['length']], headers={h['name']: h['value'] for h in op.get('requestHeaders', [])}), timeout=120).read()
        api('PATCH', f"/v1/subscriptionAppStoreReviewScreenshots/{r['data']['id']}", {'data': {'type': 'subscriptionAppStoreReviewScreenshots', 'id': r['data']['id'], 'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(veri).hexdigest()}}})
        time.sleep(8); return 'yüklendi'
    adim(pid + ' inceleme görseli', gorsel)
    adim(pid + ' durum', lambda: api('GET', f'/v1/subscriptions/{SUB}')['data']['attributes'].get('state'))
print('::notice::' + '%0A'.join(LOG))
