"""App Store Connect helper for Bus Rush store listing (owner approval: SAHİP-ONAYI-GENEL-YAYIN, 16 Oct 2026).
status: read-only overview of versions and builds."""
import json, os, sys, time, urllib.request, urllib.error, jwt
API='https://api.appstoreconnect.apple.com/v1'
def token(): return jwt.encode({'iss':'cab75b07-a305-412b-a205-a91b4280d965','iat':int(time.time()),'exp':int(time.time())+900,'aud':'appstoreconnect-v1'},os.environ['API_PRIVATE_KEY'],algorithm='ES256',headers={'kid':os.environ.get('API_KEY_ID') or 'JBB5CD79HZ','typ':'JWT'})
def call(method,path,body=None,raw=None,headers=None,url=None):
    req=urllib.request.Request(url or (API+path),method=method,data=raw if raw is not None else (json.dumps(body).encode() if body is not None else None),headers={'Authorization':'Bearer '+token(),'Content-Type':'application/json',**(headers or {})})
    try:
        with urllib.request.urlopen(req,timeout=120) as r:t=r.read();return json.loads(t) if t else {}
    except urllib.error.HTTPError as e: print('::error::',method,path,e.code,e.read()[:1500].decode('utf-8','replace'));raise
def app_id():
    return call('GET','/apps?filter[bundleId]=com.tusneldax.busrush')['data'][0]['id']
def status(*_):
    a=app_id();print('app',a)
    for v in call('GET',f'/apps/{a}/appStoreVersions?limit=8')['data']:
        at=v['attributes'];print('version',v['id'],at['versionString'],at['appStoreState'],at.get('platform'),at.get('createdDate'))
    for b in call('GET',f'/builds?filter[app]={a}&sort=-uploadedDate&limit=8&include=preReleaseVersion')['data']:
        at=b['attributes'];print('build',b['id'],at['version'],at['processingState'],at['uploadedDate'],at.get('expired'),b['relationships']['preReleaseVersion']['data'])
    for p in call('GET',f'/apps/{a}/preReleaseVersions?limit=8')['data']:print('prerelease',p['id'],p['attributes'])
def status2():
    a=app_id()
    print('pre a9bbeefb',call('GET','/preReleaseVersions/a9bbeefb-1795-4bbd-b804-536e5bf69bb4')['data']['attributes'])
    for vid in ['f1cf0fb3-5a49-4347-a003-826bd06e39f6']:
        b=call('GET',f'/appStoreVersions/{vid}/build')['data'];print('1.6.8 build',b and (b['id'],b['attributes']['version']))
    for loc in call('GET','/appStoreVersions/f1cf0fb3-5a49-4347-a003-826bd06e39f6/appStoreVersionLocalizations')['data']:
        l=loc['attributes'];print('loc',loc['id'],l['locale'])
        for ss in call('GET',f"/appStoreVersionLocalizations/{loc['id']}/appScreenshotSets")['data']:print('  set',ss['attributes']['screenshotDisplayType'])
    for b in call('GET',f'/builds?filter[app]={a}&sort=-uploadedDate&limit=3&include=buildBetaDetail')['data']:print('beta',b['attributes']['version'],b['attributes'].get('usesNonExemptEncryption'))

import hashlib, glob, pathlib
WHATS_NEW={'tr':'Performans iyileştirmeleri ve küçük düzeltmeler.','en-US':'Performance improvements and minor fixes.'}
def wait_build(version,build,tries=60):
    a=app_id()
    for i in range(tries):
        d=call('GET',f'/builds?filter[app]={a}&filter[version]={build}&filter[preReleaseVersion.version]={version}&limit=1')['data']
        if d and d[0]['attributes']['processingState']=='VALID':return d[0]['id']
        print('build bekleniyor',d and d[0]['attributes']['processingState']);time.sleep(30)
    raise SystemExit('build hazır değil')
def upload_set(loc_id,display,files):
    sets=call('GET',f'/appStoreVersionLocalizations/{loc_id}/appScreenshotSets')['data']
    st=next((x for x in sets if x['attributes']['screenshotDisplayType']==display),None)
    if not st: st=call('POST','/appScreenshotSets',{'data':{'type':'appScreenshotSets','attributes':{'screenshotDisplayType':display},'relationships':{'appStoreVersionLocalization':{'data':{'type':'appStoreVersionLocalizations','id':loc_id}}}}})['data']
    for old in call('GET',f"/appScreenshotSets/{st['id']}/appScreenshots")['data']:call('DELETE',f"/appScreenshots/{old['id']}")
    for f in files:
        raw=pathlib.Path(f).read_bytes()
        sh=call('POST','/appScreenshots',{'data':{'type':'appScreenshots','attributes':{'fileName':pathlib.Path(f).name,'fileSize':len(raw)},'relationships':{'appScreenshotSet':{'data':{'type':'appScreenshotSets','id':st['id']}}}}})['data']
        for op in sh['attributes']['uploadOperations']:
            part=raw[op['offset']:op['offset']+op['length']];hd={h['name']:h['value'] for h in op['requestHeaders']}
            req=urllib.request.Request(op['url'],method=op['method'],data=part,headers=hd)
            with urllib.request.urlopen(req,timeout=300) as r:r.read()
        call('PATCH',f"/appScreenshots/{sh['id']}",{'data':{'type':'appScreenshots','id':sh['id'],'attributes':{'uploaded':True,'sourceFileChecksum':hashlib.md5(raw).hexdigest()}}})
        print('yüklendi',display,pathlib.Path(f).name)
def submit(version='1.6.9',build='34'):
    a=app_id()
    vs=[v for v in call('GET',f'/apps/{a}/appStoreVersions?filter[versionString]={version}&filter[platform]=IOS')['data']]
    if vs: v=vs[0];print('sürüm var',v['id'],v['attributes']['appStoreState'])
    else:
        v=call('POST','/appStoreVersions',{'data':{'type':'appStoreVersions','attributes':{'platform':'IOS','versionString':version,'releaseType':'AFTER_APPROVAL'},'relationships':{'app':{'data':{'type':'apps','id':a}}}}})['data'];print('sürüm oluşturuldu',v['id'])
    vid=v['id'];bid=wait_build(version,build)
    call('PATCH',f'/appStoreVersions/{vid}/relationships/build',{'data':{'type':'builds','id':bid}});print('build bağlandı',build)
    iphone=sorted(glob.glob('store/iphone67/*.png'));ipad=sorted(glob.glob('store/ipad129/*.png'))
    for loc in call('GET',f'/appStoreVersions/{vid}/appStoreVersionLocalizations')['data']:
        lc=loc['attributes']['locale'];call('PATCH',f"/appStoreVersionLocalizations/{loc['id']}",{'data':{'type':'appStoreVersionLocalizations','id':loc['id'],'attributes':{'whatsNew':WHATS_NEW.get(lc,WHATS_NEW['en-US'])}}});print('yenilikler',lc)
        if os.environ.get('UPLOAD_SHOTS')=='1':
            upload_set(loc['id'],'APP_IPHONE_67',iphone)
            if ipad: upload_set(loc['id'],'APP_IPAD_PRO_3GEN_129',ipad)
    # age rating: Apple's new questions (owner approved 30 Oct 00:01: not a social media app)
    for ai in call('GET',f'/apps/{a}/appInfos')['data']:
        try: d=call('GET',f"/appInfos/{ai['id']}/ageRatingDeclaration")['data']
        except Exception: continue
        fix={k:False for k in ('socialMedia','socialMediaAgeRestricted') if d['attributes'].get(k) is None}
        if fix: call('PATCH',f"/ageRatingDeclarations/{d['id']}",{'data':{'type':'ageRatingDeclarations','id':d['id'],'attributes':fix}});print('yaş derecelendirme',fix)
    # reviewer note: sign-in is now required
    try:
        rd=call('GET',f'/appStoreVersions/{vid}/appStoreReviewDetail')['data']
        if rd:
            n=rd['attributes'].get('notes') or ''
            add=(f"Build {build} (28 Nov 2026): the first 10 levels can be played without an account; sign-in (Sign in with Apple offered) is needed from level 11 for cloud saves, leagues and friends. "
                 "An interstitial ad may appear after some completed levels (from level 3, at most every 2 wins and 150 seconds; never at app launch); ads are child-directed and rated G. Account deletion: Hesabım (My account) > delete account.\n\n")
            if f'Build {build} (28 Nov 2026)' not in n: call('PATCH',f"/appStoreReviewDetails/{rd['id']}",{'data':{'type':'appStoreReviewDetails','id':rd['id'],'attributes':{'notes':(add+n)[:3990]}}});print('inceleme notu eklendi')
        print('demo', rd['attributes'].get('demoAccountRequired'), rd['attributes'].get('demoAccountName'))
    except Exception as e: print('inceleme detayı yok',e)
    time.sleep(20)
    rs=call('POST','/reviewSubmissions',{'data':{'type':'reviewSubmissions','attributes':{'platform':'IOS'},'relationships':{'app':{'data':{'type':'apps','id':a}}}}})['data']
    call('POST','/reviewSubmissionItems',{'data':{'type':'reviewSubmissionItems','relationships':{'reviewSubmission':{'data':{'type':'reviewSubmissions','id':rs['id']}},'appStoreVersion':{'data':{'type':'appStoreVersions','id':vid}}}}})
    r=call('PATCH',f"/reviewSubmissions/{rs['id']}",{'data':{'type':'reviewSubmissions','id':rs['id'],'attributes':{'submitted':True}}})['data']
    print('İNCELEMEYE GÖNDERİLDİ',version,build,r['attributes'].get('state'))
OUT=[]
_print=print
def print(*a):
    OUT.append(' '.join(str(x) for x in a));_print(*a)
if __name__=='__main__':
    try: globals()[sys.argv[1]](*sys.argv[2:])
    finally:
        # sonuç özeti (kayıt dosyası okunamadığında görünsün diye tek not halinde)
        txt='%0A'.join(OUT)[-3800:]; _print('::notice title=ASC::'+txt.replace('\n','%0A'))
