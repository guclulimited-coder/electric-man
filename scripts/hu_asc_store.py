#!/usr/bin/env python3
"""Fill the App Store listing of HızırUsta through the App Store Connect API.

Usage: asc_store.py <AuthKey.p8> <key id> <issuer id> <screenshots dir (tr/, en/ with 1..7.png)>
Every step reports as a GitHub annotation so the result can be read without the log.
Does NOT submit for review (App Privacy must be answered in the web UI first).
"""
import hashlib, json, os, sys, time, urllib.error, urllib.request
import jwt

KEY, KID, ISS, SHOTS = sys.argv[1:5]
BUNDLE = 'com.tusneldax.hizirusta'
BASE = 'https://api.appstoreconnect.apple.com'
SITE = 'https://electricman.tusneldax.com/hizirusta'
SUB_ID = 'usta_paketi_aylik'

LOG = []
def note(msg, level='notice'):
    LOG.append(('! ' if level != 'notice' else '') + str(msg).replace('\n', ' '))
    print(msg, flush=True)

import atexit
@atexit.register
def _summary():
    # GitHub keeps only 10 annotations per level and step, so everything goes into one annotation
    print('::notice::' + '%0A'.join(LOG).replace('\r', ''), flush=True)

_tok = [None, 0]
def token():
    if time.time() - _tok[1] > 600:
        now = int(time.time())
        _tok[0] = jwt.encode({'iss': ISS, 'iat': now, 'exp': now + 1100, 'aud': 'appstoreconnect-v1'},
                             open(KEY).read(), algorithm='ES256', headers={'kid': KID, 'typ': 'JWT'})
        _tok[1] = time.time()
    return _tok[0]

class ApiError(Exception):
    pass

def api(method, path, body=None):
    url = path if path.startswith('http') else BASE + path
    req = urllib.request.Request(url, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        txt = e.read().decode(errors='replace')
        try:
            errs = json.loads(txt).get('errors', [])
            txt = ' | '.join(f"{x.get('code')}: {x.get('detail') or x.get('title')}" + (f" ({x['source'].get('pointer') or x['source'].get('parameter')})" if x.get('source') else '') for x in errs) or txt
        except Exception:
            pass
        raise ApiError(f'{method} {path.split("?")[0]} -> {e.code} {txt[:600]}')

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

# ---------------------------------------------------------------- texts (Türkçe tek dil; yalnız Türkiye)
MD = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hizirusta-app', 'magaza', 'metinler.md'), encoding='utf-8').read()
DESC = MD.split('**Tam açıklama:**', 1)[1].split('## App Store', 1)[0].strip().replace('Google Play hesabınızdan', 'Apple hesabınızın ayarlarından')
DESC += ('\n\nUsta Paketi (otomatik yenilenen abonelik): haftalık 99,99 TL, aylık 249,99 TL veya yıllık 2.499,99 TL. Abonelik, dönem bitmeden en az 24 saat önce iptal edilmezse otomatik yenilenir; '
         'ücret Apple hesabınızdan alınır. Aboneliği Apple hesabınızın ayarlarından yönetebilir ve iptal edebilirsiniz.\n'
         'Kullanım Koşulları: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/\n'
         'Gizlilik: ' + SITE + '/gizlilik.html')
import re as _re
DESC = _re.sub(r'[\U0001F000-\U0001FFFF\u2600-\u27BF\uFE0F]\s*', '', DESC)
T = dict(name='SantiyeX: Şantiye Asistanı', subtitle='Tüm şantiye cebinde',
         keywords='şantiye,inşaat,elektrik,elektrikçi,teklif,puantaj,metraj,keşif,dwg,kablo,sigorta,tarayıcı,pdf',
         promo='Tüm şantiye cebinde: hesaplar, logolu teklif, puantaj, DWG proje ve belge tarama. Hesaplar ücretsiz, ilk 3 gün bütün özellikler açık.',
         description=DESC)
REVIEW_NOTES = ('No account or sign-in. Calculators are free (with ads). Quotes (Teklif) and timesheet (Puantaj) are in the auto-renewable '
                'subscription "Usta Paketi" (usta_paketi_aylik, monthly). First use of these tabs offers a 3-day in-app trial without payment; '
                'after it, the Teklif tab shows the subscribe button with price, auto-renew terms, Terms of Use (Apple standard EULA), '
                'Privacy Policy and Restore Purchases (also under Firmam > Paketim). Projects tab opens DWG/DXF drawings; DWG files are '
                'converted to drawing data by our server (the file is not stored). The metal/current finder uses the magnetometer and is '
                'clearly labelled as not a safety tool. Document scanning works offline with the camera. Ads: Google AdMob with UMP consent and ATT.')

# ---------------------------------------------------------------- steps
apps = api('GET', f'/v1/apps?filter[bundleId]={BUNDLE}')['data']
if not apps:
    note('app record not found', 'error'); sys.exit(1)
APP = apps[0]['id']
note(f"app {APP} {apps[0]['attributes'].get('name')} primaryLocale={apps[0]['attributes'].get('primaryLocale')}")

@step('content rights')
def content_rights():
    api('PATCH', f'/v1/apps/{APP}', {'data': {'type': 'apps', 'id': APP, 'attributes': {'contentRightsDeclaration': 'DOES_NOT_USE_THIRD_PARTY_CONTENT'}}})
content_rights()

infos = get_all(f'/v1/apps/{APP}/appInfos')
info = next((i for i in infos if (i['attributes'].get('state') or i['attributes'].get('appStoreState')) not in ('READY_FOR_DISTRIBUTION', 'READY_FOR_SALE', 'REPLACED_WITH_NEW_INFO')), infos[0])
INFO = info['id']

@step('category Business / Utilities')
def category():
    api('PATCH', f'/v1/appInfos/{INFO}', {'data': {'type': 'appInfos', 'id': INFO, 'relationships': {
        'primaryCategory': {'data': {'type': 'appCategories', 'id': 'BUSINESS'}},
        'secondaryCategory': {'data': {'type': 'appCategories', 'id': 'UTILITIES'}}}}})
category()

PRIMARY = apps[0]['attributes'].get('primaryLocale') or 'tr'
L = {PRIMARY: T}
if PRIMARY != 'tr':
    L['tr'] = T
    note('primary locale is ' + PRIMARY + ' (texts are Turkish in both)', 'warning')
for loc, t in L.items():
    step(f'app info {loc}')(lambda loc=loc, t=t: upsert_loc(f'/v1/appInfos/{INFO}/appInfoLocalizations', 'appInfoLocalizations', 'appInfo', 'appInfos', INFO, loc,
        {'name': t['name'], 'subtitle': t['subtitle'], 'privacyPolicyUrl': SITE + '/gizlilik.html'}))()

@step('age rating')
def age():
    d = api('GET', f'/v1/appInfos/{INFO}/ageRatingDeclaration')['data']
    want = {'alcoholTobaccoOrDrugUseOrReferences': 'NONE', 'contests': 'NONE', 'gamblingSimulated': 'NONE', 'gunsOrOtherWeapons': 'NONE',
            'horrorOrFearThemes': 'NONE', 'matureOrSuggestiveThemes': 'NONE', 'medicalOrTreatmentInformation': 'NONE',
            'profanityOrCrudeHumor': 'NONE', 'sexualContentGraphicAndNudity': 'NONE', 'sexualContentOrNudity': 'NONE',
            'violenceCartoonOrFantasy': 'NONE', 'violenceRealistic': 'NONE', 'violenceRealisticProlongedGraphicOrSadistic': 'NONE',
            'gambling': False, 'unrestrictedWebAccess': False, 'lootBox': False, 'messagingAndChat': False, 'userGeneratedContent': False,
            'advertising': True, 'socialMedia': False, 'sharedLocation': False, 'datingAndRelationships': False, 'healthOrWellnessTopics': False, 'parentalControls': False, 'ageAssurance': False}
    attrs = {k: v for k, v in want.items() if k in d['attributes']}
    api('PATCH', f"/v1/ageRatingDeclarations/{d['id']}", {'data': {'type': 'ageRatingDeclarations', 'id': d['id'], 'attributes': attrs}})
    return 'set ' + ','.join(sorted(attrs)) + ' | unknown fields: ' + ','.join(k for k in d['attributes'] if k not in want)
age()

vers = get_all(f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS')
ver = next((v for v in vers if v['attributes'].get('appStoreState') in ('PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED')), vers[0] if vers else None)
VER = ver['id']; VSTR = ver['attributes']['versionString']
note(f"version {VSTR} state={ver['attributes'].get('appStoreState')}")

@step('version: copyright, manual release')
def version():
    api('PATCH', f'/v1/appStoreVersions/{VER}', {'data': {'type': 'appStoreVersions', 'id': VER,
        'attributes': {'copyright': '2026 Tusnelda Enerji', 'releaseType': 'AFTER_APPROVAL'}}})
version()

LOC_IDS = {}
for loc, t in L.items():
    LOC_IDS[loc] = step(f'version texts {loc}')(lambda loc=loc, t=t: upsert_loc(f'/v1/appStoreVersions/{VER}/appStoreVersionLocalizations', 'appStoreVersionLocalizations',
        'appStoreVersion', 'appStoreVersions', VER, loc, {'description': t['description'], 'keywords': t['keywords'], 'promotionalText': t['promo'],
        'supportUrl': 'https://electricman.tusneldax.com/destek'}))()

def screenshots(loc, lid):
    folder = SHOTS
    files = [os.path.join(folder, f'{n}.png') for n in range(1, 8) if os.path.exists(os.path.join(folder, f'{n}.png'))]
    if not files:
        return 'no files'
    sets = get_all(f'/v1/appStoreVersionLocalizations/{lid}/appScreenshotSets')
    s = next((x for x in sets if x['attributes']['screenshotDisplayType'] == 'APP_IPHONE_67'), None)
    if s:
        for old in get_all(f"/v1/appScreenshotSets/{s['id']}/appScreenshots"):
            api('DELETE', f"/v1/appScreenshots/{old['id']}")
        sid = s['id']
    else:
        sid = api('POST', '/v1/appScreenshotSets', {'data': {'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': 'APP_IPHONE_67'},
            'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': lid}}}}})['data']['id']
    for f in files:
        upload_asset('appScreenshots', 'appScreenshotSet', 'appScreenshotSets', sid, f)
    time.sleep(15)
    states = [x['attributes'].get('assetDeliveryState', {}).get('state') for x in get_all(f'/v1/appScreenshotSets/{sid}/appScreenshots')]
    return f'{len(files)} uploaded, states {states}'
for loc, lid in LOC_IDS.items():
    if lid:
        step(f'screenshots {loc}')(screenshots)(loc, lid)

@step('review contact + notes')
def review():
    attrs = {'contactFirstName': 'Ömer', 'contactLastName': 'Güçlü', 'contactPhone': '+905300529563', 'contactEmail': 'info@tusneldaenerji.com',
             'demoAccountRequired': False, 'notes': REVIEW_NOTES}
    try:
        d = api('GET', f'/v1/appStoreVersions/{VER}/appStoreReviewDetail')['data']
    except ApiError:
        d = None
    if d:
        api('PATCH', f"/v1/appStoreReviewDetails/{d['id']}", {'data': {'type': 'appStoreReviewDetails', 'id': d['id'], 'attributes': attrs}})
    else:
        api('POST', '/v1/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': attrs,
            'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': VER}}}}})
review()

@step('price: free')
def price():
    try:
        cur = api('GET', f'/v1/apps/{APP}/appPriceSchedule?include=manualPrices')
        if cur.get('included'):
            return 'already set'
    except ApiError:
        pass
    pts = get_all(f'/v1/apps/{APP}/appPricePoints?filter[territory]=USA&limit=200')
    free = next(p for p in pts if float(p['attributes']['customerPrice']) == 0)
    api('POST', '/v1/appPriceSchedules', {'data': {'type': 'appPriceSchedules', 'relationships': {
        'app': {'data': {'type': 'apps', 'id': APP}}, 'baseTerritory': {'data': {'type': 'territories', 'id': 'USA'}},
        'manualPrices': {'data': [{'type': 'appPrices', 'id': '${p0}'}]}}},
        'included': [{'type': 'appPrices', 'id': '${p0}', 'attributes': {'startDate': None},
                      'relationships': {'appPricePoint': {'data': {'type': 'appPricePoints', 'id': free['id']}}}}]})
price()

TERR_ALL = [t['id'] for t in get_all('/v1/territories?limit=200')]
TERR = ['TUR']

@step('availability: Türkiye only')
def availability():
    try:
        api('GET', f'/v1/apps/{APP}/appAvailabilityV2')
        return 'already set'
    except ApiError:
        pass
    api('POST', '/v2/appAvailabilities', {'data': {'type': 'appAvailabilities', 'attributes': {'availableInNewTerritories': False},
        'relationships': {'app': {'data': {'type': 'apps', 'id': APP}},
                          'territoryAvailabilities': {'data': [{'type': 'territoryAvailabilities', 'id': f'${{{t}}}'} for t in TERR_ALL]}}},
        'included': [{'type': 'territoryAvailabilities', 'id': f'${{{t}}}', 'attributes': {'available': t in TERR},
                      'relationships': {'territory': {'data': {'type': 'territories', 'id': t}}}} for t in TERR_ALL]})
    return f'{len(TERR)} territories'
availability()

@step('build: attach latest valid build')
def build():
    bs = api('GET', f'/v1/builds?filter[app]={APP}&sort=-uploadedDate&limit=10')['data']
    b = next((x for x in bs if x['attributes'].get('processingState') == 'VALID'), None)
    if not b:
        return 'no valid build for ' + VSTR + ' (found ' + str([(x['attributes'].get('version'), x['attributes'].get('processingState')) for x in bs]) + ')'
    if b['attributes'].get('usesNonExemptEncryption') is None:
        api('PATCH', f"/v1/builds/{b['id']}", {'data': {'type': 'builds', 'id': b['id'], 'attributes': {'usesNonExemptEncryption': False}}})
    api('PATCH', f'/v1/appStoreVersions/{VER}/relationships/build', {'data': {'type': 'builds', 'id': b['id']}})
    return 'build ' + b['attributes'].get('version')
build()


# ---------------------------------------------------------------- abonelikler: Usta Paketi (yalnız Türkiye)
# (ürün, ad, süre, TL, seviye: 1 en üst)
PAKETLER = [('usta_paketi_yillik', 'Usta Paketi (yıllık)', 'ONE_YEAR', 2499.99, 1),
            ('usta_paketi_aylik', 'Usta Paketi (aylık)', 'ONE_MONTH', 249.99, 2),
            ('usta_paketi_haftalik', 'Usta Paketi (haftalık)', 'ONE_WEEK', 99.99, 3)]
GID = None
@step('subscription group')
def sub_group():
    global GID
    groups = get_all(f'/v1/apps/{APP}/subscriptionGroups')
    g = next((x for x in groups if x['attributes'].get('referenceName') == 'Usta Paketi'), None)
    if not g:
        g = api('POST', '/v1/subscriptionGroups', {'data': {'type': 'subscriptionGroups', 'attributes': {'referenceName': 'Usta Paketi'},
            'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']
    GID = g['id']
    if not get_all(f'/v1/subscriptionGroups/{GID}/subscriptionGroupLocalizations'):
        api('POST', '/v1/subscriptionGroupLocalizations', {'data': {'type': 'subscriptionGroupLocalizations', 'attributes': {'name': 'Usta Paketi', 'locale': 'tr'},
            'relationships': {'subscriptionGroup': {'data': {'type': 'subscriptionGroups', 'id': GID}}}}})
    return GID
sub_group()
SUBS = []
SUB_HATA = []

def paket(pid, ad, sure, tl, seviye):
    SUB = None
    @step(f'{pid} product')
    def create():
        nonlocal SUB
        subs = get_all(f'/v1/subscriptionGroups/{GID}/subscriptions')
        s = next((x for x in subs if x['attributes'].get('productId') == pid), None)
        if not s:
            s = api('POST', '/v1/subscriptions', {'data': {'type': 'subscriptions', 'attributes': {
                'name': ad, 'productId': pid, 'subscriptionPeriod': sure, 'familySharable': False, 'groupLevel': seviye,
                'reviewNote': 'Unlocks Teklif (quotes) and Puantaj (timesheet) and removes ads. Open the Teklif tab or Firmam > Paketim; weekly, monthly and yearly options are shown with price, auto-renew terms, Terms of Use, Privacy Policy and Restore Purchases.'},
                'relationships': {'group': {'data': {'type': 'subscriptionGroups', 'id': GID}}}}})['data']
        SUB = s['id']
        return f"{SUB} state={s['attributes'].get('state')}"
    create()
    if not SUB:
        return
    SUBS.append(SUB)
    def text():
        have = get_all(f'/v1/subscriptions/{SUB}/subscriptionLocalizations')
        attrs = {'name': ad, 'description': 'Logolu teklif, puantaj ve reklamsız kullanım'}
        if have:
            api('PATCH', f"/v1/subscriptionLocalizations/{have[0]['id']}", {'data': {'type': 'subscriptionLocalizations', 'id': have[0]['id'], 'attributes': attrs}})
        else:
            api('POST', '/v1/subscriptionLocalizations', {'data': {'type': 'subscriptionLocalizations', 'attributes': dict(attrs, locale='tr'),
                'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}}}})
    step(f'{pid} text')(text)()
    def avail():
        try:
            if api('GET', f'/v1/subscriptions/{SUB}/subscriptionAvailability').get('data'):
                return 'already set'
        except ApiError:
            pass
        api('POST', '/v1/subscriptionAvailabilities', {'data': {'type': 'subscriptionAvailabilities', 'attributes': {'availableInNewTerritories': False},
            'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}},
                              'availableTerritories': {'data': [{'type': 'territories', 'id': 'TUR'}]}}}})
    step(f'{pid} availability')(avail)()
    def price():
        cur = api('GET', f'/v1/subscriptions/{SUB}/prices?include=subscriptionPricePoint,territory&limit=50')
        if cur.get('data'):
            return 'already set ' + ','.join(x['attributes']['customerPrice'] for x in cur.get('included', []) if x['type'] == 'subscriptionPricePoints')
        url, pt = f'/v1/subscriptions/{SUB}/pricePoints?filter[territory]=TUR&limit=200', None
        while url and not pt:
            r = api('GET', url)
            pt = next((p for p in r['data'] if abs(float(p['attributes']['customerPrice']) - tl) < 0.001), None)
            url = (r.get('links') or {}).get('next')
        if not pt:
            raise ApiError(f'no {tl} TRY price point')
        api('POST', '/v1/subscriptionPrices', {'data': {'type': 'subscriptionPrices', 'attributes': {'startDate': None, 'preserveCurrentPrice': False},
            'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}},
                              'subscriptionPricePoint': {'data': {'type': 'subscriptionPricePoints', 'id': pt['id']}},
                              'territory': {'data': {'type': 'territories', 'id': 'TUR'}}}}})
        return 'set ' + pt['attributes']['customerPrice']
    step(f'{pid} price')(price)()
    def esitle():
        # Apple bütün ülkelerde fiyat istiyor: Türkiye fiyatının eşdeğerleri her ülkeye yazılır
        have = {x['relationships']['territory']['data']['id'] for x in get_all(f'/v1/subscriptions/{SUB}/prices?include=territory&limit=200') if x.get('relationships', {}).get('territory', {}).get('data')}
        cur = api('GET', f'/v1/subscriptions/{SUB}/prices?include=subscriptionPricePoint&filter[territory]=TUR&limit=5')
        pp = next((x['id'] for x in cur.get('included', []) if x['type'] == 'subscriptionPricePoints'), None)
        if not pp:
            raise ApiError('no TUR price point')
        eq = get_all(f'/v1/subscriptionPricePoints/{pp}/equalizations?include=territory&limit=200')
        n = 0
        for e in eq:
            t = e['relationships']['territory']['data']['id']
            if t in have:
                continue
            try:
                api('POST', '/v1/subscriptionPrices', {'data': {'type': 'subscriptionPrices', 'attributes': {'startDate': None, 'preserveCurrentPrice': False},
                    'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}},
                                      'subscriptionPricePoint': {'data': {'type': 'subscriptionPricePoints', 'id': e['id']}},
                                      'territory': {'data': {'type': 'territories', 'id': t}}}}})
                n += 1
            except ApiError as x:
                pass
        return f'{n} ülke eklendi (önce {len(have)})'
    step(f'{pid} prices all territories')(esitle)()
    def shot():
        f = os.path.join(os.path.dirname(SHOTS.rstrip('/')), 'abonelik-inceleme.png')
        try:
            if api('GET', f'/v1/subscriptions/{SUB}/appStoreReviewScreenshot').get('data'):
                return 'already set'
        except ApiError:
            pass
        upload_asset('subscriptionAppStoreReviewScreenshots', 'subscription', 'subscriptions', SUB, f)
    step(f'{pid} review screenshot')(shot)()
    def state():
        return api('GET', f'/v1/subscriptions/{SUB}')['data']['attributes'].get('state')
    step(f'{pid} state')(state)()
    if os.environ.get('SUBMIT') == '1':
        r = step(f'{pid} submission')(lambda: api('POST', '/v1/subscriptionSubmissions', {'data': {'type': 'subscriptionSubmissions',
            'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}}}}) or 'ok')()
        if r is None:
            SUB_HATA.append(pid)

if GID:
    for pk in PAKETLER:
        paket(*pk)

if os.environ.get('SUBMIT') == '1' and SUB_HATA:
    note('abonelik gönderimi başarısız, uygulama gönderilmedi: ' + ','.join(SUB_HATA), 'warning')
if os.environ.get('SUBMIT') == '1' and not SUB_HATA:
    @step('SUBMIT app version for review')
    def submit():
        rs = api('POST', '/v1/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'},
            'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']
        api('POST', '/v1/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems', 'relationships': {
            'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': rs['id']}},
            'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': VER}}}}})
        r = api('PATCH', f"/v1/reviewSubmissions/{rs['id']}", {'data': {'type': 'reviewSubmissions', 'id': rs['id'], 'attributes': {'submitted': True}}})['data']
        return 'state ' + str(r['attributes'].get('state'))
    submit()
note('done')
