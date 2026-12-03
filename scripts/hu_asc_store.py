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
MD11 = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hizirusta-app', 'magaza', 'v1.1', 'metinler.md'), encoding='utf-8').read()
DESC = MD11.split('**Açıklama:**', 1)[1].split('**Yenilikler', 1)[0].strip()
DESC = DESC.split('Türkçe, İngilizce, Arapça')[0].strip() + '\n\nTürkçe, İngilizce, Arapça, Rusça, Almanca. İlk 3 gün bütün özellikler ücretsiz; sonrasında hesaplar, proje görüntüleme ve puantaj reklamlı olarak ücretsiz kalır.'
DESC += ('\n\nVIP Paket (otomatik yenilenen abonelik): haftalık 99,99 TL, aylık 249,99 TL veya yıllık 2.499,99 TL. Abonelik, dönem bitmeden en az 24 saat önce iptal edilmezse otomatik yenilenir; '
         'ücret Apple hesabınızdan alınır. Aboneliği Apple hesabınızın ayarlarından yönetebilir ve iptal edebilirsiniz.\n'
         'Kullanım Koşulları: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/\n'
         'Gizlilik: ' + SITE + '/gizlilik.html')
import re as _re
DESC = _re.sub(r'[\U0001F000-\U0001FFFF\u2600-\u27BF\uFE0F]\s*', '', DESC)
T = dict(name='SantiyeX: Şantiye Asistanı', subtitle='Şantiyenin dijital asistanı',
         keywords='keşif,metraj,hakediş,dwg,pdf,birim fiyat,puantaj,teklif,şantiye,ihale,kablo,elektrik,inşaat',
         promo='Proje, keşif, hesap, teklif, hakediş, şantiye takibi, dosya çevirme, şantiye forumu ve ihale dergisi tek uygulamada. İlk 3 gün bütün özellikler açık.',
         description=DESC)
REVIEW_NOTES = (
 'No sign-in is required. The app opens on the Home screen and starts a 3-day in-app trial automatically (no payment).\n'
 'IN-APP PURCHASES: auto-renewable subscription "VIP Paket" (usta_paketi_haftalik weekly, usta_paketi_aylik monthly, usta_paketi_yillik yearly). '
 'Because App Review installs use a sandbox receipt, all features are already unlocked for review; the purchase screen is ALWAYS reachable: '
 '(1) Home screen, top card "Paketi gör" (See the pack), or (2) bottom tab "Firmam" (My company) > "Paketim" (My pack) section. '
 'It shows the three plans with price and period, auto-renew terms, Terms of Use (Apple standard EULA), Privacy Policy and "Satın alımları geri yükle" (Restore Purchases).\n'
 'Free with ads: calculators, opening/measuring drawings, timesheet, file viewing and printing. Paid: quotes, takeoff, site management, finance tools, file conversion, asking in the forum, applying to jobs, tender journal.\n'
 'USER-GENERATED CONTENT (Home > Şantiye forumu / İş ilanları): users accept community rules (zero tolerance for objectionable content) before posting; '
 'every post and reply has a "⋯" menu with Report and Block; profanity is filtered on the server; every report is reviewed immediately by an automated AI moderator (Llama Guard) that hides objectionable content and bans abusive accounts, unreviewed reports are re-checked every hour (well within 24 hours), and content reported by 3 users is hidden automatically; '
 'users delete their own content and their community account in Home > Profilim > "Topluluk hesabımı sil".\n'
 'Location (Puantaj > Konumla giriş-çıkış) is used only when tapped and stays on the device. Camera/photos: document scanning and site photos, processed on the device. '
 'DWG files are converted to drawing data by our server (not stored). Tender journal data comes from the official notice site ilan.gov.tr. '
 'Ads: Google AdMob with UMP consent; App Tracking Transparency is asked at launch. The metal/current finder is labelled as not a safety tool.\n'
 'Languages: Turkish, English, Arabic, Russian, German (Firmam > Dil). iPhone only; runs in compatibility mode on iPad.')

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
EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'
GIZ = SITE + '/gizlilik.html'
YABANCI = {
  'en-US': dict(name='SantiyeX: Site Assistant', subtitle='The whole site in your pocket',
    keywords='construction,site,electrician,quote,timesheet,takeoff,dwg,cad,cable,breaker,scanner,pdf,contractor',
    promo='Calculators, branded quotes, timesheet, DWG project viewer with takeoff and document scanner in one app. First 3 days fully free.',
    description='''SantiyeX is a pocket assistant for contractors, electricians and engineers on site.

CALCULATORS: cable size and breaker, voltage drop, current, power factor correction, earthing, Ohm's law.
DWG / DXF PROJECTS: open drawings, measure, annotate, draw, manage layers and share as PDF. Open RAR/ZIP project archives directly.
TAKEOFF AND COST: count symbols (sockets, luminaires), measure cable lengths and areas from drawings and price them with unit price items.
BRANDED QUOTES: items, discount and VAT; share as PDF or via WhatsApp.
TIMESHEET: full day, half day, leave, overtime and advances; month-end payroll.
DOCUMENT SCANNER: edges are detected, pages straightened, multi-page PDF. Works offline.
METAL AND LIVE WIRE FINDER: uses the phone's magnetometer. Not a safety tool; always isolate and test before work.

Languages: English, Türkçe, العربية, Русский. Built-in unit prices are Turkish (2026).

Master Pack (auto-renewing subscription): weekly, monthly or yearly. Payment is charged to your Apple ID; the subscription renews automatically unless cancelled at least 24 hours before the end of the period. Manage or cancel in your Apple ID settings.
Terms of Use: ''' + EULA + '''
Privacy: ''' + GIZ),
  'ar-SA': dict(name='SantiyeX: مساعد الموقع', subtitle='موقع البناء كله في جيبك',
    keywords='بناء,موقع,كهربائي,عرض سعر,دوام,حصر,dwg,كابل,قاطع,ماسح,pdf,مقاول',
    promo='حسابات، عروض أسعار بشعارك، كشف دوام، عارض مشاريع DWG مع الحصر، وماسح مستندات في تطبيق واحد. أول 3 أيام مجانًا بالكامل.',
    description='''SantiyeX مساعد في جيبك للمقاولين والكهربائيين والمهندسين في الموقع.

الحسابات: مقطع الكابل والقاطع، هبوط الجهد، التيار، تصحيح معامل القدرة، التأريض، قانون أوم.
مشاريع DWG / DXF: افتح المخططات وقِس ودوّن وارسم وأدر الطبقات وشارك كـ PDF. افتح أرشيفات RAR/ZIP مباشرة.
الحصر والتكلفة: عدّ الرموز (المقابس، وحدات الإنارة) وقياس أطوال الكابلات والمساحات وتسعيرها.
عروض أسعار بشعارك: بنود وخصم وضريبة؛ مشاركة كـ PDF أو عبر واتساب.
كشف الدوام: يوم كامل، نصف يوم، إجازة، عمل إضافي وسلف؛ حساب نهاية الشهر.
ماسح المستندات: اكتشاف الحواف وتعديل الصفحة وملف PDF متعدد الصفحات بدون إنترنت.
كاشف المعادن والتيار: يستخدم مستشعر البوصلة. ليس أداة سلامة؛ افصل التيار وتحقق قبل العمل.

اللغات: العربية، English، Türkçe، Русский. أسعار الوحدات المدمجة تركية (2026).

الباقة الاحترافية (اشتراك متجدد تلقائيًا): أسبوعي أو شهري أو سنوي. يُخصم المبلغ من حساب Apple ويتجدد تلقائيًا ما لم يُلغَ قبل 24 ساعة على الأقل من نهاية المدة. الإدارة والإلغاء من إعدادات حساب Apple.
شروط الاستخدام: ''' + EULA + '''
الخصوصية: ''' + GIZ),
  'ru': dict(name='SantiyeX: помощник прораба', subtitle='Вся стройка в кармане',
    keywords='стройка,прораб,электрик,смета,табель,dwg,чертеж,кабель,автомат,сканер,pdf,подрядчик',
    promo='Расчёты, сметы с логотипом, табель, просмотр DWG со сметой по проекту и сканер документов в одном приложении. Первые 3 дня бесплатно.',
    description='''SantiyeX — карманный помощник для подрядчиков, электриков и инженеров на объекте.

РАСЧЁТЫ: сечение кабеля и автомат, падение напряжения, ток, компенсация реактивной мощности, заземление, закон Ома.
ПРОЕКТЫ DWG / DXF: открывайте чертежи, измеряйте, делайте пометки, рисуйте, управляйте слоями, делитесь PDF. Архивы RAR/ZIP открываются сразу.
СМЕТА ПО ПРОЕКТУ: подсчёт символов (розетки, светильники), длины кабелей и площади по чертежу с расценками.
СМЕТЫ С ЛОГОТИПОМ: позиции, скидка и НДС; отправка PDF или в WhatsApp.
ТАБЕЛЬ: полный день, полдня, отпуск, сверхурочные и авансы; расчёт за месяц.
СКАНЕР ДОКУМЕНТОВ: края находятся автоматически, многостраничный PDF без интернета.
ПОИСК МЕТАЛЛА И ПРОВОДКИ: по датчику компаса. Не инструмент безопасности; перед работой отключите и проверьте напряжение.

Языки: Русский, English, Türkçe, العربية. Встроенные расценки — турецкие (2026).

Пакет Мастер (автопродлеваемая подписка): неделя, месяц или год. Оплата списывается с Apple ID; подписка продлевается автоматически, если не отменить её минимум за 24 часа до конца периода. Управление и отмена — в настройках Apple ID.
Условия использования: ''' + EULA + '''
Конфиденциальность: ''' + GIZ)}

YABANCI['de-DE'] = dict(name='SantiyeX: Baustellen-Assistent', subtitle='Baustelle in der Tasche', keywords='baustelle,aufmaß,mengenermittlung,dwg,pdf,abrechnung,zeiterfassung,angebot,elektriker,ausschreibung',
    promo='Pläne, Mengen, Berechnungen, Angebote, Abrechnung, Baustellenverwaltung, Datei-Werkzeuge und Handwerkerforum in einer App. Die ersten 3 Tage alles frei.',
    description='SantiyeX ist die App für Elektriker, Installateure, Ingenieure, Bauleiter, Subunternehmer, Bauunternehmer und Büroteams.\n\nZEICHNUNGEN UND MENGEN\n- DWG-, DXF- und PDF-Pläne auf dem Handy öffnen; Länge, Fläche und Trassen messen, Notizen und Fotos anheften\n- RAR- und ZIP-Projektarchive öffnen und aus allen Plänen ungefähre Mengen und Kosten ermitteln\n- Revisionsvergleich\n\nDATEI-WERKZEUGE\n- PDF zu Word, Excel und Bild; Word, Excel und Bilder zu PDF\n- PDF zusammenfügen, teilen, verkleinern, unterschreiben, drehen, Seitenzahlen, Wasserzeichen\n- Text und Tabellen aus Fotos, jede Datei drucken\n\nBERECHNUNGEN\nKabelquerschnitt, Spannungsfall, Trafo, Generator, USV, Photovoltaik, Beleuchtung, Motor; Beton, Bewehrung, Schalung, Mauerwerk, Putz, Farbe, Fliesen, Trockenbau, Aushub; Rohrdurchmesser, Heizung, Klima.\n\nBAUSTELLE\nFortschritt nach Block und Geschoss, Bautagesbericht mit Fotos, Mängelliste, Materialanforderung und Lager, Sicherheits- und Messprotokolle, Zeiterfassung mit Standort.\n\nFINANZEN\nAngebote, Abschlagsrechnungen, Lohnrechner, Kontokorrent, Schecks, Gewinn und Verlust, Vertragsvorlagen.\n\nGEMEINSCHAFT\nHandwerkerforum, Jobs, Ausschreibungsjournal (Türkei).\n\nDie ersten 3 Tage sind alle Funktionen kostenlos; danach bleiben Berechnungen, Planansicht und Zeiterfassung mit Werbung kostenlos.' + '''

Profi-Paket (automatisch verlängertes Abo): wöchentlich, monatlich oder jährlich. Die Zahlung erfolgt über deine Apple-ID; das Abo verlängert sich automatisch, wenn es nicht mindestens 24 Stunden vor Ablauf gekündigt wird. Verwaltung und Kündigung in den Apple-ID-Einstellungen.
Nutzungsbedingungen: ''' + EULA + '''
Datenschutz: ''' + GIZ)
_YENI_EN = '''

NEW: file centre (PDF to Word/Excel, merge, sign, OCR, print), measuring on PDF drawings, site management (progress by block and floor, daily reports with photos, snag list, material requests and stock, inspection records), finance (progress payments, VAT withholding, payroll, accounts, cheques), location-based timesheet, trade forum, jobs and a tender journal. German language added.'''
YABANCI['en-US']['description'] = YABANCI['en-US']['description'].replace('\n\nLanguages:', _YENI_EN + '\n\nLanguages:').replace('Languages: English, Türkçe, العربية, Русский.', 'Languages: English, Türkçe, العربية, Русский, Deutsch.')
for _k, _v in YABANCI.items(): L[_k] = _v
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
            'gambling': False, 'unrestrictedWebAccess': False, 'lootBox': False, 'messagingAndChat': False, 'userGeneratedContent': True,
            'advertising': True, 'socialMedia': False, 'sharedLocation': False, 'datingAndRelationships': False, 'healthOrWellnessTopics': False, 'parentalControls': False, 'ageAssurance': False}
    attrs = {k: v for k, v in want.items() if k in d['attributes']}
    api('PATCH', f"/v1/ageRatingDeclarations/{d['id']}", {'data': {'type': 'ageRatingDeclarations', 'id': d['id'], 'attributes': attrs}})
    return 'set ' + ','.join(sorted(attrs)) + ' | unknown fields: ' + ','.join(k for k in d['attributes'] if k not in want)
age()

if os.environ.get('GERI_CEK') == '1': # inceleme bekleyen gönderimi geri çek (yeni derlemeyle yeniden göndermek için)
    import time as _t
    for x in api('GET', f'/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&limit=20')['data']:
        if x['attributes'].get('state') == 'WAITING_FOR_REVIEW':
            try:
                api('PATCH', f"/v1/reviewSubmissions/{x['id']}", {'data': {'type': 'reviewSubmissions', 'id': x['id'], 'attributes': {'canceled': True}}})
                note('inceleme bekleyen gönderim geri çekildi: ' + x['id'])
            except Exception as e:
                note('geri çekilemedi: ' + str(e)[:200])
    _t.sleep(30)
vers = get_all(f'/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS')
ver = next((v for v in vers if v['attributes'].get('appStoreState') in ('PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED')), None)
YENI_SURUM = os.environ.get('NEW_VERSION', '').strip()
if not ver and YENI_SURUM and not any(v['attributes']['versionString'] == YENI_SURUM for v in vers): # yayındaki sürümün üstüne yeni sürüm aç
    ver = api('POST', '/v1/appStoreVersions', {'data': {'type': 'appStoreVersions', 'attributes': {'platform': 'IOS', 'versionString': YENI_SURUM},
        'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']
ver = ver or next((v for v in vers if v['attributes']['versionString'] == YENI_SURUM), None) or (vers[0] if vers else None)
VER = ver['id']; VSTR = ver['attributes']['versionString']
note(f"version {VSTR} state={ver['attributes'].get('appStoreState')}")

@step('version: copyright, manual release')
def version():
    api('PATCH', f'/v1/appStoreVersions/{VER}', {'data': {'type': 'appStoreVersions', 'id': VER,
        'attributes': {'copyright': '2026 Tusnelda Enerji', 'releaseType': 'AFTER_APPROVAL'}}})
version()

YENILIK = { # bu sürümde ne var (3 Aralık 2026, 1.0.3)
    'tr': 'Yeni: Teklifte tahsilat takibi (alınan ödemeler, kalan bakiye, "Kısmen ödendi"). İş kartı: müşterinin teklifleri, tahsilatı, şantiyesi, projeleri ve taranan belgeleri tek yerde. Ana sayfa araması artık müşteri, proje, şantiye ve belgeleri de bulur. Taranan belge yeniden seçilmeden imzalanır ya da küçültülür. Konumla puantajda gece vardiyası, gün içinde birden çok giriş-çıkış ve ayarlanabilir öğle arası. Mühendis fotoğraflı sorularda iyileştirildi; cevaplayan model görünür ve seçilebilir.',
    'en-US': 'New: payment tracking on quotes (payments received, remaining balance, "Partly paid"). Job card: all quotes, payments, the site, projects and scanned documents of a customer in one place. Home search now finds customers, projects, sites and documents. Sign or shrink a scanned document without picking it again. Location timesheet: night shifts, several check-ins per day and adjustable lunch break. The Engineer handles photo questions better; the answering model is shown and can be chosen.',
    'ar': 'جديد: متابعة التحصيل في العروض (الدفعات المستلمة، الرصيد المتبقي، «مدفوع جزئياً»). بطاقة العمل: عروض العميل وتحصيلاته وموقعه ومشاريعه ومستنداته الممسوحة في مكان واحد. بحث الصفحة الرئيسية يجد الآن العملاء والمشاريع والمواقع والمستندات. توقيع أو تصغير المستند الممسوح دون اختياره من جديد. دوام الموقع: وردية ليلية، أكثر من دخول وخروج في اليوم، واستراحة غداء قابلة للتعديل. تحسين المهندس في أسئلة الصور مع إظهار النموذج المجيب واختياره.',
    'ru': 'Новое: учёт оплат по предложениям (полученные платежи, остаток, «Частично оплачено»). Карточка работы: предложения, оплаты, объект, проекты и сканы заказчика в одном месте. Поиск на главной теперь находит заказчиков, проекты, объекты и документы. Подпись и сжатие скана без повторного выбора файла. Табель по геолокации: ночные смены, несколько отметок в день, настраиваемый обед. Инженер лучше отвечает на вопросы с фото; видно и можно выбрать отвечающую модель.',
    'de-DE': 'Neu: Zahlungsverfolgung bei Angeboten (erhaltene Zahlungen, Restbetrag, „Teilweise bezahlt“). Auftragskarte: Angebote, Zahlungen, Baustelle, Projekte und Scans eines Kunden an einem Ort. Die Startseitensuche findet jetzt Kunden, Projekte, Baustellen und Dokumente. Gescannte Dokumente ohne erneute Auswahl unterschreiben oder verkleinern. Standort-Stundenzettel: Nachtschicht, mehrere Ein- und Ausgänge pro Tag, einstellbare Mittagspause. Der Ingenieur beantwortet Fotofragen besser; das antwortende Modell wird angezeigt und ist wählbar.',
}
LOC_IDS = {}
for loc, t in L.items():
    LOC_IDS[loc] = step(f'version texts {loc}')(lambda loc=loc, t=t: upsert_loc(f'/v1/appStoreVersions/{VER}/appStoreVersionLocalizations', 'appStoreVersionLocalizations',
        'appStoreVersion', 'appStoreVersions', VER, loc, dict({'description': t['description'], 'keywords': t['keywords'], 'promotionalText': t['promo'],
        'supportUrl': 'https://electricman.tusneldax.com/destek'}, **({'whatsNew': YENILIK.get(loc, YENILIK['en-US'])} if VSTR != '1.0' else {}))))()

def screenshots(loc, lid):
    folder = SHOTS
    files = [os.path.join(folder, f'{n}.png') for n in range(1, 11) if os.path.exists(os.path.join(folder, f'{n}.png'))]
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

TERR_ALL = [t['id'] for t in get_all('/v1/territories?limit=200') if t['id'] != 'CHN']  # Çin ana karası ek belge istiyor (ICP); dışarıda tutulur
TERR = TERR_ALL  # 29 Kasım 2026: Ömer'in isteğiyle bütün ülkeler

@step('availability: all countries')
def availability():
    try:
        av = api('GET', f'/v1/apps/{APP}/appAvailabilityV2')['data']
        kapali = [t for t in get_all(f"/v2/appAvailabilities/{av['id']}/territoryAvailabilities?limit=200&include=territory") if not t['attributes'].get('available')
                  and ((t.get('relationships') or {}).get('territory', {}).get('data') or {}).get('id') != 'CHN']  # Çin ana karası kapalı kalır
        for t in kapali:
            try: api('PATCH', f"/v1/territoryAvailabilities/{t['id']}", {'data': {'type': 'territoryAvailabilities', 'id': t['id'], 'attributes': {'available': True}}})
            except ApiError: pass
        return f'opened {len(kapali)} more countries'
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
    bs = api('GET', f'/v1/builds?filter[app]={APP}&filter[preReleaseVersion.version]={VSTR}&sort=-uploadedDate&limit=10')['data'] or api('GET', f'/v1/builds?filter[app]={APP}&sort=-uploadedDate&limit=10')['data']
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
SUB_NOT = ('Unlocks quotes, takeoff, site management, finance tools, file conversion, forum questions, job applications and the tender journal, and removes ads. '
           'Purchase screen: Home > "Paketi gör" or Firmam tab > Paketim; shows price, period, auto-renew terms, Terms of Use, Privacy Policy and Restore Purchases.')
PAKETLER = [('usta_paketi_yillik', 'VIP Paket (yıllık)', 'ONE_YEAR', 2499.99, 1),
            ('usta_paketi_aylik', 'VIP Paket (aylık)', 'ONE_MONTH', 249.99, 2),
            ('usta_paketi_haftalik', 'VIP Paket (haftalık)', 'ONE_WEEK', 99.99, 3)]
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
    gl = get_all(f'/v1/subscriptionGroups/{GID}/subscriptionGroupLocalizations')
    for x in gl:  # görünen ad: VIP Paket (29 Kasım 2026)
        try: api('PATCH', f"/v1/subscriptionGroupLocalizations/{x['id']}", {'data': {'type': 'subscriptionGroupLocalizations', 'id': x['id'], 'attributes': {'name': 'VIP Paket'}}})
        except Exception: note('group name not updated', 'warning')
    if not gl:
        api('POST', '/v1/subscriptionGroupLocalizations', {'data': {'type': 'subscriptionGroupLocalizations', 'attributes': {'name': 'VIP Paket', 'locale': 'tr'},
            'relationships': {'subscriptionGroup': {'data': {'type': 'subscriptionGroups', 'id': GID}}}}})
    return GID
sub_group()
SUBS = []
SUB_HATA = []
SUB_IDS = []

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
                'reviewNote': SUB_NOT},
                'relationships': {'group': {'data': {'type': 'subscriptionGroups', 'id': GID}}}}})['data']
        SUB = s['id']
        SUB_IDS.append(SUB)
        try: api('PATCH', f'/v1/subscriptions/{SUB}', {'data': {'type': 'subscriptions', 'id': SUB, 'attributes': {'reviewNote': SUB_NOT}}})
        except Exception: note(pid + ' review note not updated', 'warning')
        return f"{SUB} state={s['attributes'].get('state')}"
    create()
    if not SUB:
        return
    SUBS.append(SUB)
    def text():
        have = get_all(f'/v1/subscriptions/{SUB}/subscriptionLocalizations')
        sure_ad = {'ONE_WEEK': ('haftalık', 'weekly', 'أسبوعي', 'неделя'), 'ONE_MONTH': ('aylık', 'monthly', 'شهري', 'месяц'), 'ONE_YEAR': ('yıllık', 'yearly', 'سنوي', 'год')}[sure]
        metin = {'tr': (ad, 'Logolu teklif, puantaj ve reklamsız kullanım'), 'en-US': (f'VIP Pack ({sure_ad[1]})', 'Quotes, timesheet, takeoff, no ads'),
                 'ar-SA': (f'باقة VIP ({sure_ad[2]})', 'عروض أسعار، كشف دوام، حصر، بدون إعلانات'), 'ru': (f'Пакет VIP ({sure_ad[3]})', 'Сметы, табель, без рекламы')}
        var = {x['attributes']['locale']: x for x in have}
        for lc, (nm, ds) in metin.items():
            attrs = {'name': nm[:30], 'description': ds[:55]}
            if lc in var: api('PATCH', f"/v1/subscriptionLocalizations/{var[lc]['id']}", {'data': {'type': 'subscriptionLocalizations', 'id': var[lc]['id'], 'attributes': attrs}})
            else: api('POST', '/v1/subscriptionLocalizations', {'data': {'type': 'subscriptionLocalizations', 'attributes': dict(attrs, locale=lc),
                'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}}}})
    step(f'{pid} text')(text)()
    def avail():
        api('POST', '/v1/subscriptionAvailabilities', {'data': {'type': 'subscriptionAvailabilities', 'attributes': {'availableInNewTerritories': True},
            'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}},
                              'availableTerritories': {'data': [{'type': 'territories', 'id': t} for t in TERR_ALL]}}}})
        return f'{len(TERR_ALL)} countries'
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
    durum = step(f'{pid} state')(state)()
    if os.environ.get('SUBMIT') == '1' and durum != 'APPROVED': # onaylı abonelik yeniden incelemeye gönderilmez
        r = step(f'{pid} submission')(lambda: api('POST', '/v1/subscriptionSubmissions', {'data': {'type': 'subscriptionSubmissions',
            'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': SUB}}}}}) or 'ok')()
        if r is None:
            SUB_HATA.append(pid)

if GID:
    for pk in PAKETLER:
        paket(*pk)

if os.environ.get('SUBMIT') == '1' and SUB_HATA:
    # İlk abonelikler uygulama sürümüyle birlikte incelemeye girer: önce inceleme paketi açılır, sürüm eklenir, sonra abonelikler gönderilir
    @step('review submission with first subscriptions')
    def birlikte():
        rs = api('POST', '/v1/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'},
            'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']
        api('POST', '/v1/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems', 'relationships': {
            'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': rs['id']}},
            'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': VER}}}}})
        kalan = []
        for sid in SUB_IDS:
            try:
                api('POST', '/v1/subscriptionSubmissions', {'data': {'type': 'subscriptionSubmissions', 'relationships': {'subscription': {'data': {'type': 'subscriptions', 'id': sid}}}}})
            except ApiError as x:
                kalan.append(f'{sid}: {x}')
        if kalan:
            note('abonelikler eklenemedi, inceleme paketi gönderilmedi (App Store Connect’te sürüm sayfasından abonelikleri seçip gönderin): ' + ' | '.join(kalan)[:600], 'warning')
            return 'bekliyor ' + rs['id']
        r = api('PATCH', f"/v1/reviewSubmissions/{rs['id']}", {'data': {'type': 'reviewSubmissions', 'id': rs['id'], 'attributes': {'submitted': True}}})['data']
        return 'state ' + str(r['attributes'].get('state'))
    birlikte()
if os.environ.get('SUBMIT') == '1' and not SUB_HATA:
    @step('SUBMIT app version for review')
    def submit():
        acik = [x for x in api('GET', f'/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&limit=20')['data'] if x['attributes'].get('state') == 'READY_FOR_REVIEW']
        rs = acik[0] if acik else api('POST', '/v1/reviewSubmissions', {'data': {'type': 'reviewSubmissions', 'attributes': {'platform': 'IOS'},
            'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']
        try:
            api('POST', '/v1/reviewSubmissionItems', {'data': {'type': 'reviewSubmissionItems', 'relationships': {
                'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': rs['id']}},
                'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': VER}}}}})
        except ApiError as x:
            if not acik: raise
            note('sürüm zaten inceleme paketinde: ' + str(x)[:160])
        r = api('PATCH', f"/v1/reviewSubmissions/{rs['id']}", {'data': {'type': 'reviewSubmissions', 'id': rs['id'], 'attributes': {'submitted': True}}})['data']
        return 'state ' + str(r['attributes'].get('state'))
    submit()
note('done')
