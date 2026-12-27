#!/usr/bin/env python3
"""Learn World App Store kaydı: metinler, görseller, form cevapları, abonelik adları, derleme; GONDER=1 ise incelemeye gönderir.
SantiyeX'in betiğinden (electric-man/scripts/hu_asc_store.py) uyarlandı. Kullanım: magaza-gonder.py <görsel klasörü (iphone/, ipad/)>
Gizlilik formu (App Privacy) Apple'ın sayfasında elle doldurulur; cevaplar tasarim/magaza.md içindedir."""
import hashlib, json, os, pathlib, sys, time, urllib.error, urllib.request
import jwt
SHOTS, KEY, KID, ISS = sys.argv[1:5]; M = json.loads(pathlib.Path('learnworld-magaza/magaza.json').read_text()); I = json.loads(pathlib.Path('learnworld-magaza/istek.json').read_text()); C = {'version': I['surum'], 'apiIssuerID': ISS, 'apiKeyID': KID}; APP = '6846956339'; BASE = 'https://api.appstoreconnect.apple.com'; GONDER = I['gonder'] is True
KAYIT = []
import atexit
@atexit.register
def ozet(): print('::notice title=LW-MAGAZA::' + '%0A'.join(KAYIT)[:60000].replace('\r', ''), flush=True)
def note(msg, level='notice'):
    KAYIT.append(('' if level == 'notice' else '! ') + str(msg).replace('\n', ' ')[:900]); print('MAGAZA ' + ('' if level == 'notice' else '! ') + str(msg).replace('\n', ' '), flush=True)
_tok = [None, 0]
def token():
    if time.time() - _tok[1] > 600:
        now = int(time.time()); _tok[0] = jwt.encode({'iss': C['apiIssuerID'], 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'}, open(KEY).read(), algorithm='ES256', headers={'kid': C['apiKeyID'], 'typ': 'JWT'}); _tok[1] = time.time()
    return _tok[0]
class ApiError(Exception): pass

def api(method, path, body=None):
    url = path if path.startswith('http') else BASE + path
    req = urllib.request.Request(url, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        txt = e.read().decode(errors='replace'); ek = ''
        try:
            errs = json.loads(txt).get('errors', [])
            ek = ' // '.join(f"{k.split('/')[-2] if '/' in k else k}: {y.get('detail') or y.get('title')}" for x in errs for k, v in ((x.get('meta') or {}).get('associatedErrors') or {}).items() for y in v)
            txt = ' | '.join(f"{x.get('code')}: {x.get('detail') or x.get('title')}" + (f" ({x['source'].get('pointer') or x['source'].get('parameter')})" if x.get('source') else '') for x in errs) or txt
        except Exception:
            pass
        raise ApiError(f'{method} {path.split("?")[0]} -> {e.code} {txt[:600]} {ek[:3000]}')

def get_all(path):
    out, url = [], path
    while url:
        r = api('GET', url)
        out += r.get('data', [])
        url = (r.get('links') or {}).get('next')
    return out

def step(name):
    def wrap(fn):
        def run(*a, **k):
            try:
                v = fn(*a, **k)
                note(f'OK {name}' + (f': {v}' if isinstance(v, str) else ''))
                return v
            except Exception as e:
                note(f'FAIL {name}: {e}', 'warning')
                return None
        return run
    return wrap

# ---------------------------------------------------------------- helpers
def upsert_loc(list_path, create_type, rel_name, rel_type, rel_id, locale, attrs):
    existing = {x['attributes']['locale']: x for x in get_all(list_path)}
    if locale in existing:
        x = existing[locale]
        api('PATCH', f"/v1/{create_type}/{x['id']}", {'data': {'type': create_type, 'id': x['id'], 'attributes': attrs}})
        return x['id']
    r = api('POST', f'/v1/{create_type}', {'data': {'type': create_type, 'attributes': dict(attrs, locale=locale),
            'relationships': {rel_name: {'data': {'type': rel_type, 'id': rel_id}}}}})
    return r['data']['id']

def upload_asset(create_type, rel_name, rel_type, rel_id, path):
    data = open(path, 'rb').read()
    r = api('POST', f'/v1/{create_type}', {'data': {'type': create_type, 'attributes': {'fileName': os.path.basename(path), 'fileSize': len(data)},
            'relationships': {rel_name: {'data': {'type': rel_type, 'id': rel_id}}}}})
    aid = r['data']['id']
    for op in r['data']['attributes']['uploadOperations']:
        chunk = data[op['offset']:op['offset'] + op['length']]
        req = urllib.request.Request(op['url'], method=op['method'], data=chunk, headers={h['name']: h['value'] for h in op.get('requestHeaders', [])})
        urllib.request.urlopen(req, timeout=120).read()
    api('PATCH', f'/v1/{create_type}/{aid}', {'data': {'type': create_type, 'id': aid,
        'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}}})
    return aid


T = M['metin']; DIL = {'tr': 'tr', 'en-US': 'en', 'de-DE': 'de', 'es-ES': 'es', 'fr-FR': 'fr', 'ar-SA': 'ar', 'ru': 'ru'}
def yama(tur, kimlik, attrs=None, rel=None): return api('PATCH', f'/v1/{tur}/{kimlik}', {'data': {'type': tur, 'id': kimlik, **({'attributes': attrs} if attrs else {}), **({'relationships': rel} if rel else {})}})

if I.get('yalnizEk') is True: # inceleme sürerken yalnız not ve ekran kaydı yenilenir; başka hiçbir şeye dokunulmaz
    v = get_all(f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS')[0]; note('sürüm ' + str(v['attributes'].get('appStoreState')))
    r = api('GET', f"/v1/appStoreVersions/{v['id']}/appStoreReviewDetail")['data']
    step('not')(lambda: yama('appStoreReviewDetails', r['id'], {'notes': M['inceleme']}) and None)()
    for e in get_all(f"/v1/appStoreReviewDetails/{r['id']}/appStoreReviewAttachments"): step('eski ek')(lambda e=e: api('DELETE', f"/v1/appStoreReviewAttachments/{e['id']}") and None)() # Apple tek eke izin verir
    for _ in range(3):
        if step('ek')(lambda: upload_asset('appStoreReviewAttachments', 'appStoreReviewDetail', 'appStoreReviewDetails', r['id'], f'{SHOTS}/inceleme.mp4'))(): break
        time.sleep(5)
    time.sleep(20)
    note('ekler ' + str([(e['attributes'].get('fileName'), e['attributes'].get('fileSize'), (e['attributes'].get('assetDeliveryState') or {}).get('state')) for e in get_all(f"/v1/appStoreReviewDetails/{r['id']}/appStoreReviewAttachments")])); sys.exit(0)
step('içerik hakları')(lambda: yama('apps', APP, {'contentRightsDeclaration': 'DOES_NOT_USE_THIRD_PARTY_CONTENT'}) and None)()
INFO = next(i for i in get_all(f'/v1/apps/{APP}/appInfos') if (i['attributes'].get('state') or i['attributes'].get('appStoreState')) not in ('READY_FOR_DISTRIBUTION', 'READY_FOR_SALE', 'REPLACED_WITH_NEW_INFO'))['id']
step('kategori')(lambda: yama('appInfos', INFO, rel={'primaryCategory': {'data': {'type': 'appCategories', 'id': M['kategori'][0]}}, 'secondaryCategory': {'data': {'type': 'appCategories', 'id': M['kategori'][1]}}}) and None)()
for d, t in T.items():
    step('uygulama bilgisi ' + d)(lambda d=d, t=t: upsert_loc(f'/v1/appInfos/{INFO}/appInfoLocalizations', 'appInfoLocalizations', 'appInfo', 'appInfos', INFO, d, {'name': t['ad'], 'subtitle': t['alt'], 'privacyPolicyUrl': M['gizlilik']}))()

@step('yaş formu')
def yas():
    x = api('GET', f'/v1/appInfos/{INFO}/ageRatingDeclaration')['data']
    yok = ['alcoholTobaccoOrDrugUseOrReferences', 'contests', 'gamblingSimulated', 'gunsOrOtherWeapons', 'horrorOrFearThemes', 'matureOrSuggestiveThemes', 'profanityOrCrudeHumor', 'sexualContentGraphicAndNudity', 'sexualContentOrNudity', 'violenceCartoonOrFantasy', 'violenceRealistic', 'violenceRealisticProlongedGraphicOrSadistic']
    v = {**{k: 'NONE' for k in yok}, 'medicalOrTreatmentInformation': 'INFREQUENT_OR_MILD', 'gambling': False, 'unrestrictedWebAccess': False, 'lootBox': False, 'sharedLocation': True, 'datingAndRelationships': False, 'healthOrWellnessTopics': False, 'ageAssurance': False, 'advertising': False,
         'messagingAndChat': True, 'userGeneratedContent': True, 'socialMedia': True, 'socialMediaAgeRestricted': False, 'parentalControls': True}
    yama('ageRatingDeclarations', x['id'], {k: n for k, n in v.items() if k in x['attributes']})
    return 'formda olup cevaplanmayan: ' + ','.join(k for k in x['attributes'] if k not in v)
yas()

# geriCek: inceleme bekleyen gönderim geri çekilir (sahip onayı 27 Aralık 2026 15:05); inceleme başladıysa dokunulmaz
def surumler(): return [v for v in get_all(f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS')]
@step('geri çek')
def geri():
    B = [x for x in api('GET', f'/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&limit=20')['data'] if x['attributes'].get('state') == 'WAITING_FOR_REVIEW']
    if not B: return 'bekleyen gönderim yok'
    for x in B: api('PATCH', f"/v1/reviewSubmissions/{x['id']}", {'data': {'type': 'reviewSubmissions', 'id': x['id'], 'attributes': {'canceled': True}}})
    for _ in range(40):
        time.sleep(6); d = [v['attributes'].get('appStoreState') for v in surumler()]
        if any(k in ('DEVELOPER_REJECTED', 'PREPARE_FOR_SUBMISSION') for k in d): return str(d)
    raise ApiError('geri çekme tamamlanmadı: ' + str(d))
if I.get('geriCek') is True: geri()
S = surumler()
ver = next((v for v in S if v['attributes'].get('appStoreState') in ('PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED')), None)
if not ver: note('düzenlenebilir sürüm yok: ' + str([(v['attributes']['versionString'], v['attributes'].get('appStoreState')) for v in S]), 'warning'); sys.exit(1)
VER = ver['id']; ilk = len(S) == 1
step('sürüm ' + C['version'])(lambda: yama('appStoreVersions', VER, {'versionString': C['version'], 'copyright': M['telif'], 'releaseType': 'AFTER_APPROVAL'}) and None)()

def gorsel(lid, dil):
    out = []
    for klasor, tur in (('iphone', 'APP_IPHONE_67'), ('ipad', 'APP_IPAD_PRO_3GEN_129')):
        F = [f'{SHOTS}/{klasor}/{dil}-{n}.jpg' for n in range(1, 11) if os.path.exists(f'{SHOTS}/{klasor}/{dil}-{n}.jpg')]
        s = next((x for x in get_all(f'/v1/appStoreVersionLocalizations/{lid}/appScreenshotSets') if x['attributes']['screenshotDisplayType'] == tur), None)
        sid = s['id'] if s else api('POST', '/v1/appScreenshotSets', {'data': {'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': tur}, 'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': lid}}}}})['data']['id']
        eski = get_all(f'/v1/appScreenshotSets/{sid}/appScreenshots')
        if [x['attributes'].get('sourceFileChecksum') for x in eski] == [hashlib.md5(open(f, 'rb').read()).hexdigest() for f in F] and all((x['attributes'].get('assetDeliveryState') or {}).get('state') == 'COMPLETE' for x in eski): out.append(tur + ' aynı'); continue
        for x in eski: api('DELETE', f"/v1/appScreenshots/{x['id']}")
        for f in F: upload_asset('appScreenshots', 'appScreenshotSet', 'appScreenshotSets', sid, f)
        out.append(f'{tur} {len(F)}')
    return ', '.join(out)
for d, t in T.items():
    a = {'description': t['aciklama'], 'keywords': t['anahtar'], 'promotionalText': t['tanitim'], 'supportUrl': M['destek'], 'marketingUrl': M['site'], **({} if ilk else {'whatsNew': t['yeni']})}
    lid = step('sürüm metni ' + d)(lambda d=d, a=a: upsert_loc(f'/v1/appStoreVersions/{VER}/appStoreVersionLocalizations', 'appStoreVersionLocalizations', 'appStoreVersion', 'appStoreVersions', VER, d, a))()
    if lid: step('görseller ' + d)(gorsel)(lid, DIL[d])

@step('inceleme notu')
def inceleme():
    a = {'contactFirstName': 'Ömer', 'contactLastName': 'Güçlü', 'contactPhone': '+905300529563', 'contactEmail': 'info@tusneldaenerji.com', 'demoAccountRequired': True, 'demoAccountName': 'review@tusneldax.com', 'demoAccountPassword': '123456', 'notes': M['inceleme']}
    try: x = api('GET', f'/v1/appStoreVersions/{VER}/appStoreReviewDetail').get('data')
    except ApiError: x = None
    if x: yama('appStoreReviewDetails', x['id'], a)
    else: x = api('POST', '/v1/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': a, 'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': VER}}}}})['data']
    K = next((f'{SHOTS}/{n}' for n in ('inceleme.mov', 'inceleme.mp4') if os.path.exists(f'{SHOTS}/{n}')), None)
    if not K: return 'ekran kaydı yok'
    for e in get_all(f"/v1/appStoreReviewDetails/{x['id']}/appStoreReviewAttachments"): api('DELETE', f"/v1/appStoreReviewAttachments/{e['id']}")
    return 'ekran kaydı ' + upload_asset('appStoreReviewAttachments', 'appStoreReviewDetail', 'appStoreReviewDetails', x['id'], K)
inceleme()

@step('fiyat: ücretsiz')
def fiyat():
    try:
        if api('GET', f'/v1/apps/{APP}/appPriceSchedule?include=manualPrices').get('included'): return 'zaten var'
    except ApiError: pass
    p = next(p for p in get_all(f'/v1/apps/{APP}/appPricePoints?filter[territory]=USA&limit=200') if float(p['attributes']['customerPrice']) == 0)
    api('POST', '/v1/appPriceSchedules', {'data': {'type': 'appPriceSchedules', 'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}, 'baseTerritory': {'data': {'type': 'territories', 'id': 'USA'}}, 'manualPrices': {'data': [{'type': 'appPrices', 'id': '${p0}'}]}}}, 'included': [{'type': 'appPrices', 'id': '${p0}', 'attributes': {'startDate': None}, 'relationships': {'appPricePoint': {'data': {'type': 'appPricePoints', 'id': p['id']}}}}]})
fiyat()

U = [t['id'] for t in get_all('/v1/territories?limit=200')]
@step('ülkeler')
def ulke():
    try:
        if api('GET', f'/v1/apps/{APP}/appAvailabilityV2').get('data'): return 'zaten var'
    except ApiError: pass
    api('POST', '/v2/appAvailabilities', {'data': {'type': 'appAvailabilities', 'attributes': {'availableInNewTerritories': False}, 'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}, 'territoryAvailabilities': {'data': [{'type': 'territoryAvailabilities', 'id': '${%s}' % t} for t in U]}}},
        'included': [{'type': 'territoryAvailabilities', 'id': '${%s}' % t, 'attributes': {'available': t != 'CHN'}, 'relationships': {'territory': {'data': {'type': 'territories', 'id': t}}}} for t in U]})
    return f'{len(U) - 1} ülke (Çin ana karası ek belge istediği için kapalı)'
ulke()

@step('derleme')
def derleme():
    b = next((x for x in api('GET', f"/v1/builds?filter[app]={APP}&filter[preReleaseVersion.version]={C['version']}&sort=-uploadedDate&limit=10")['data'] if x['attributes'].get('processingState') == 'VALID' and (not I.get('derleme') or x['attributes'].get('version') == I['derleme'])), None)
    if not b: raise ApiError(C['version'] + ' için hazır derleme yok')
    yama('appStoreVersions', VER, rel={'build': {'data': {'type': 'builds', 'id': b['id']}}}); return b['attributes']['version']
DERLEME = derleme()

ABONE = []
@step('abonelikler')
def abone():
    for g in get_all(f'/v1/apps/{APP}/subscriptionGroups'):
        var = {x['attributes']['locale'] for x in get_all(f"/v1/subscriptionGroups/{g['id']}/subscriptionGroupLocalizations")}
        for d in M['abonelik']:
            if d not in var: api('POST', '/v1/subscriptionGroupLocalizations', {'data': {'type': 'subscriptionGroupLocalizations', 'attributes': {'name': 'Learn World VIP', 'locale': d}, 'relationships': {'subscriptionGroup': {'data': {'type': 'subscriptionGroups', 'id': g['id']}}}}})
        for u in get_all(f"/v1/subscriptionGroups/{g['id']}/subscriptions"):
            k = u['attributes']['productId']; ABONE.append((u['id'], k, u['attributes']['state'])); var = {x['attributes']['locale'] for x in get_all(f"/v1/subscriptions/{u['id']}/subscriptionLocalizations")}
            for d, x in M['abonelik'].items():
                if d not in var: api('POST', '/v1/subscriptionLocalizations', {'data': {'type': 'subscriptionLocalizations', 'attributes': {'name': x[k], 'description': x['gold' if 'gold' in k else 'vip'], 'locale': d}, 'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': u['id']}}}}})
    return str([(k, s) for _, k, s in ABONE])
abone()

@step('İNCELEMEYE GÖNDER')
def gonder():
    if not DERLEME: raise ApiError('derleme bağlı değil')
    acik = [x for x in api('GET', f'/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&limit=20')['data'] if x['attributes'].get('state') == 'READY_FOR_REVIEW']
    r = acik[0] if acik else api('POST', '/v1/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'}, 'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']
    try: api('POST', '/v1/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems', 'relationships': {'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': r['id']}}, 'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': VER}}}}})
    except ApiError as x:
        if not acik: raise
        note('sürüm zaten pakette: ' + str(x)[:500])
    kalan = []
    for i, k, s in ABONE: # ilk abonelikler sürümle aynı incelemeye girer; girmezse paket gönderilmez
        if s in ('APPROVED', 'WAITING_FOR_REVIEW', 'IN_REVIEW'): continue
        try: api('POST', '/v1/subscriptionSubmissions', {'data': {'type': 'subscriptionSubmissions', 'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': i}}}}})
        except ApiError as x: kalan.append(k + ': ' + str(x)[:260])
    if kalan: raise ApiError('abonelikler pakete girmedi, gönderilmedi: ' + ' | '.join(kalan))
    return str(yama('reviewSubmissions', r['id'], {'submitted': True})['data']['attributes'].get('state'))
if GONDER: gonder()
note('bitti')
