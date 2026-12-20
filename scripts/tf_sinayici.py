# TestFlight'a dış sınayıcı ekler: uygulamanın dış sınama grubunu bulur (yoksa kurar), e-postayı gruba ekler,
# en yeni derlemeyi gruba bağlar ve gerekiyorsa Beta incelemesine gönderir. Kullanım: tf_sinayici.py <anahtar.p8> <anahtar no> <yayıncı> <paket kimliği> <e-posta>
import json, sys, time, urllib.request, urllib.error, jwt
KEY, KID, ISS, BUNDLE, EPOSTA = sys.argv[1:6]
assert '@' in EPOSTA and ' ' not in EPOSTA and len(EPOSTA) < 120, 'e-posta geçersiz'
def tok(): n = int(time.time()); return jwt.encode({'iss': ISS, 'iat': n, 'exp': n + 900, 'aud': 'appstoreconnect-v1'}, open(KEY).read(), algorithm='ES256', headers={'kid': KID})
def api(m, p, b=None, tamam=()):
    r = urllib.request.Request('https://api.appstoreconnect.apple.com' + p, method=m, data=json.dumps(b).encode() if b else None, headers={'Authorization': 'Bearer ' + tok(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=40) as y: t = y.read(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        g = e.read().decode()[:500]
        if e.code in tamam: print(m, p.split('?')[0], '->', e.code, '(beklenen durum)', g[:160]); return None
        print('::error::' + m + ' ' + p.split('?')[0] + ' -> ' + str(e.code) + ' ' + g.replace('\n', ' ')); raise
APP = api('GET', f'/v1/apps?filter[bundleId]={BUNDLE}')['data'][0]['id']
gruplar = api('GET', f'/v1/apps/{APP}/betaGroups?limit=50')['data']
dis = [g for g in gruplar if not g['attributes'].get('isInternalGroup')]
if dis: G = dis[0]['id']; print('dış grup var:', dis[0]['attributes']['name'])
else:
    G = api('POST', '/v1/betaGroups', {'data': {'type': 'betaGroups', 'attributes': {'name': 'Saha deneme'}, 'relationships': {'app': {'data': {'type': 'apps', 'id': APP}}}}})['data']['id']; print('dış grup kuruldu')
api('POST', '/v1/betaTesters', {'data': {'type': 'betaTesters', 'attributes': {'email': EPOSTA}, 'relationships': {'betaGroups': {'data': [{'type': 'betaGroups', 'id': G}]}}}}, tamam=(409,))
print('sınayıcı gruba eklendi (ya da zaten ekli)')
bs = api('GET', f'/v1/builds?filter[app]={APP}&sort=-uploadedDate&limit=5&filter[processingState]=VALID')['data']
if not bs: print('::warning::geçerli derleme yok; derleme işlenince yeniden çalıştır'); sys.exit(0)
B = bs[0]; print('en yeni derleme:', B['attributes']['version'])
api('POST', f'/v1/betaGroups/{G}/relationships/builds', {'data': [{'type': 'builds', 'id': B['id']}]}, tamam=(409,))
# Dış sınayıcılar için Apple, "ne denenecek" metni ve Beta incelemesi ister.
yer = api('GET', f'/v1/builds/{B["id"]}/betaBuildLocalizations')['data']
ne = 'Telsiz (bas-konuş) düzeltmeleri denenecek: kanala katıl, düğmeye basılı tutup konuş.'
if yer: api('PATCH', f'/v1/betaBuildLocalizations/{yer[0]["id"]}', {'data': {'type': 'betaBuildLocalizations', 'id': yer[0]['id'], 'attributes': {'whatsNew': ne}}}, tamam=(409, 422))
else: api('POST', '/v1/betaBuildLocalizations', {'data': {'type': 'betaBuildLocalizations', 'attributes': {'locale': 'tr', 'whatsNew': ne}, 'relationships': {'build': {'data': {'type': 'builds', 'id': B['id']}}}}}, tamam=(409, 422))
api('POST', '/v1/betaAppReviewSubmissions', {'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': B['id']}}}}}, tamam=(409, 422))
d = api('GET', f'/v1/builds/{B["id"]}/buildBetaDetail')['data']['attributes']
print('dış sınama durumu:', d.get('externalBuildState'), '| iç:', d.get('internalBuildState'))
