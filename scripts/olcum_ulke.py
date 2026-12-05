"""Yalnız okur: açılış hunisinin 60 günlük toplamını oyun, ülke, platform ve aşama bazında yazar. Kimlik ya da ham yanıt saklanmaz."""
import os,json,re,base64,collections,urllib.request
def oku(url,key):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'x-funnel-key':key,'User-Agent':'Tusneldax-Daily/1.0'}),timeout=60) as r: return json.load(r)
def dok(ad,data):
    T=collections.defaultdict(lambda:{'s':collections.Counter(),'y':collections.Counter(),'u':collections.Counter(),'p':collections.Counter(),'v':collections.Counter(),'d':collections.defaultdict(collections.Counter)})
    gun=sorted(data.get('days',{}))
    for g in gun:
        for oyun,d in data['days'][g].items():
            t=T[oyun]
            for k,n in d.get('stages',{}).items(): t['s'][k]+=n
            for k,n in d.get('newInstalls',{}).items(): t['y'][k]+=n
            for k,n in d.get('countries',{}).items(): t['u'][k or '?']+=n
            for k,n in d.get('versions',{}).items(): t['v'][k]+=n
            for p,st in d.get('byPlatform',{}).items(): t['p'][p]+=st.get('app_open',0)
            for u,st in d.get('byCountry',{}).items():
                for k,n in st.items(): t['d']['ulke:'+u][k]+=n
            for st,dd in d.get('details',{}).items():
                for k,n in dd.items(): t['d'][st][k]+=n
    print('==',ad,'gün aralığı',gun[:1],gun[-1:],len(gun),'gün')
    for oyun,t in T.items():
        print('OYUN',oyun); print(' aşamalar',dict(t['s'])); print(' yeni kurulum',dict(t['y'])); print(' ülke (açılış)',t['u'].most_common(25)); print(' platform',dict(t['p'])); print(' sürüm',t['v'].most_common(8))
        for u in [x for x,_ in t['u'].most_common(12)]:
            c=t['d'].get('ulke:'+u)
            if c: print('  ÜLKE',u,{k:c[k] for k in ('app_open','level_start','level_done','level_fail','d1_return','d7_return') if c.get(k)})
        for st in ('level_start','level_done','level_fail','boot_error','stall'):
            if t['d'].get(st): print('  ',st,sorted(t['d'][st].items(),key=lambda x:(len(x[0]),x[0]))[:14])
try:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    raw=os.environ['API_PRIVATE_KEY'].replace('\\n','\n');body=re.sub(r'[^A-Za-z0-9+/=]','',re.sub(r'-----(BEGIN|END)[A-Z ]*-----','',raw))
    key=HKDF(algorithm=hashes.SHA256(),length=32,salt=b'em-funnel',info=b'read-v1').derive(base64.b64decode(body)).hex()
    dok('Electric Man / Hunter',oku('https://electricman.tusneldax.com/api/em/admin/funnel?days=60',key))
except Exception as e: print('EM okunamadı:',type(e).__name__)
try:
    k=os.environ.get('BR_FUNNEL_KEY','')
    if not k: print('Bus Rush: okuma anahtarı bu depoda yok')
    else: dok('Bus Rush',oku('https://tusneldax.com/api/bus-rush/admin/funnel?days=60',k))
except Exception as e: print('Bus Rush okunamadı:',type(e).__name__)
