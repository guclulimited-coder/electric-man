#!/bin/bash
# Yerel sınama: wrangler dev (yerel D1) ile bütün uçları dener. Cloudflare girişi gerekmez.
set -e
cd "$(dirname "$0")"
export WRANGLER_SEND_METRICS=false
sed "s/VERITABANI_KIMLIGI/00000000-0000-0000-0000-000000000000/" wrangler.toml | sed "/^\[ai\]/,/^binding/d" > wrangler.sina.toml
npx wrangler@3 d1 execute santiyex --local --file sema.sql -c wrangler.sina.toml >/dev/null
echo "YONETICI=deneme" > .dev.vars
npx wrangler@3 dev -c wrangler.sina.toml --port 8799 --local >dev.log 2>&1 &
for i in $(seq 1 180); do curl -s localhost:8799/saglik >/dev/null && break; sleep 1; done
curl -s localhost:8799/saglik >/dev/null || { echo "yerel sunucu açılmadı:"; tail -40 dev.log; exit 1; }
A=http://localhost:8799
j(){ curl -s -H 'Content-Type: application/json' "$@"; echo; }
echo "== sağlık"; j $A/saglik
H1=$(j -X POST $A/hesap -d '{"ad":"Ömer","meslek":"Elektrikçi","sehir":"İstanbul"}'); echo "$H1"
K1=$(echo "$H1" | python3 -c "import json,sys;print(json.load(sys.stdin)['anahtar'])")
H2=$(j -X POST $A/hesap -d '{"ad":"Ali Usta","meslek":"Tesisatçı","sehir":"Ankara"}'); K2=$(echo "$H2" | python3 -c "import json,sys;print(json.load(sys.stdin)['anahtar'])")
U2=$(echo "$H2" | python3 -c "import json,sys;print(json.load(sys.stdin)['id'])")
echo "== profil"; j -X PUT -H "Authorization: Bearer $K1" $A/ben -d '{"ad":"Ömer","meslek":"Elektrik taahhüt","deneyim":12,"hakkinda":"Şantiye elektrik işleri"}'; j -H "Authorization: Bearer $K1" $A/ben
echo "== forum"; j -X POST -H "Authorization: Bearer $K2" $A/forum -d '{"kat":"elektrik","baslik":"Kaçak akım rölesi sürekli atıyor","metin":"Banyo hattında 30 mA röle yağmurda atıyor, ne yapmalı?"}'
j -X POST -H "Authorization: Bearer $K1" $A/forum/1/cevap -d '{"metin":"Dış cephe buatını kontrol et, nem alıyordur."}'
j "$A/forum?kat=elektrik"; j $A/forum/1
echo "== küfür süzgeci (reddedilmeli)"; j -X POST -H "Authorization: Bearer $K2" $A/forum -d '{"kat":"diger","baslik":"Bu iş salak işi","metin":"deneme deneme"}'
echo "== izinsiz yazma"; j -X POST $A/forum -d '{"baslik":"x","metin":"y"}'
echo "== ilan"; j -X POST -H "Authorization: Bearer $K1" $A/ilan -d '{"tur":"eleman","baslik":"Elektrik ustası aranıyor","meslek":"Elektrikçi","sehir":"İstanbul","ucret":"Günlük 2.500 ₺","aciklama":"Kandilli şantiyesi için 3 usta","iletisim":"0555 000 00 00"}'
j "$A/ilan?tur=eleman"; echo "-- başvurmadan iletişim görünmemeli"; j -H "Authorization: Bearer $K2" $A/ilan/1
j -X POST -H "Authorization: Bearer $K2" $A/ilan/1/basvuru -d '{"mesaj":"12 yıllık ustayım"}'; j -H "Authorization: Bearer $K2" $A/ilan/1
j -H "Authorization: Bearer $K1" $A/ilan/1/basvuru; j -H "Authorization: Bearer $K2" $A/benim
echo "== engel ve şikâyet"; j -X POST -H "Authorization: Bearer $K1" $A/engel -d "{\"hedef\":\"$U2\"}"; j -H "Authorization: Bearer $K1" "$A/forum"
j -X POST -H "Authorization: Bearer $K1" $A/sikayet -d '{"tur":"konu","hedef":"1","neden":"deneme"}'
echo "== yapay zekâ denetim taraması (yerelde yapay zekâ yok, bekleyen sayılır)"; j -X POST -H "X-Yonetici: deneme" $A/denetim/tara; j -X POST -H "X-Yonetici: yanlis" $A/denetim/tara
echo "== klasör incelemesi (yerelde yapay zekâ yok, boş metin)"; j -X POST $A/incele -d "{\"baslik\":\"deneme\",\"ozet\":\"Kablolar: NYM 3x2,5\"}"
echo "== ihale (ilan.gov.tr)"; j -X POST -H "X-Yonetici: deneme" $A/ihale/yenile; curl -s "$A/ihale" | head -c 800; echo
echo "== ihale sonucu ve teklifler"
IH=$(curl -s -X POST -H 'Content-Type: application/json' -H "Authorization: Bearer $K1" $A/ihale -d '{"ad":"Deneme sondaj kuyusu yapım işi","idare":"Deneme Belediyesi","il":"MANİSA","ikn":"2026/999","tarih":"27.11.2026"}' | python3 -c "import json,sys;print(json.load(sys.stdin)['id'])"); echo "ihale $IH"
j -X POST -H "Authorization: Bearer $K1" $A/ihale/$IH/sonuc -d '{"ym":37965100,"n":1,"teklifler":[{"firma":"Ercan Süleymanoğlu","teklif":15238500},{"firma":"Ümit Yılmaz","teklif":23967500},{"firma":"Han Sondaj","teklif":24388970},{"firma":"Göksel Poyraz","teklif":26338500}]}'
curl -s "$A/ihale/$IH" | head -c 600; echo
curl -s "$A/firma?ad=%C3%9Cmit%20Y%C4%B1lmaz" | head -c 400; echo
curl -s "$A/ihale?sonuclu=1" | head -c 300; echo
echo "== arkadaşlar, davet kodu, promosyon"
bek(){ echo "$1" | grep -q "$2" || { echo "BEKLENMEDİ: $2 yok -> $1"; kill %1 || true; exit 1; }; echo "  tamam: $2"; }
H3=$(j -X POST $A/hesap -d '{"ad":"Veli Usta"}'); K3=$(echo "$H3" | python3 -c "import json,sys;print(json.load(sys.stdin)['anahtar'])"); U3=$(echo "$H3" | python3 -c "import json,sys;print(json.load(sys.stdin)['id'])")
L1=$(j -H "Authorization: Bearer $K1" $A/arkadas); echo "$L1"; KOD1=$(echo "$L1" | python3 -c "import json,sys;print(json.load(sys.stdin)['kod'])")
bek "$(j -X POST -H "Authorization: Bearer $K1" $A/arkadas -d "{\"kod\":\"$KOD1\"}")" "Kendi kodunu"
bek "$(j -X POST -H "Authorization: Bearer $K3" $A/arkadas -d "{\"kod\":\"$KOD1\"}")" '"kabul"'
bek "$(j -H "Authorization: Bearer $K1" $A/arkadas)" "Veli Usta"
bek "$(j -X POST -H "Authorization: Bearer $K1" $A/arkadas -d "{\"hedef\":\"$U2\"}")" "ekleyemezsin"
bek "$(j -X POST -H "Authorization: Bearer $K1" $A/arkadas/telsiz -d "{\"hedef\":\"$U3\",\"kanal\":\"SX-ABC123\",\"kanalAd\":\"B Blok\"}")" '"ok"'
bek "$(j -H "Authorization: Bearer $K3" $A/arkadas)" "SX-ABC123"
bek "$(j -X POST -H "Authorization: Bearer $K2" $A/arkadas/telsiz -d "{\"hedef\":\"$U3\",\"kanal\":\"SX-ABC123\"}")" "Yalnız arkadaşlarını"
j -X DELETE -H "Authorization: Bearer $K3" $A/arkadas -d "{\"hedef\":\"$(echo "$H1" | python3 -c "import json,sys;print(json.load(sys.stdin)['id'])")\"}"
bek "$(j -X POST -H "Authorization: Bearer $K3" $A/arkadas -d "{\"hedef\":\"$(echo "$H1" | python3 -c "import json,sys;print(json.load(sys.stdin)['id'])")\"}")" '"istek"'
bek "$(j -H "Authorization: Bearer $K1" $A/arkadas)" '"gelen":\[{'
bek "$(j -X POST -H "Authorization: Bearer $K1" $A/arkadas/kabul -d "{\"hedef\":\"$U3\"}")" '"kabul"'
bek "$(j -X POST -H 'X-Cihaz: deneme-cihaz-001' $A/promosyon -d '{"kod":"tusnelda"}')" '"gun":30'
bek "$(j -X POST -H 'X-Cihaz: deneme-cihaz-001' $A/promosyon -d '{"kod":"TUSNELDA"}')" "daha önce"
bek "$(j -X POST -H 'X-Cihaz: deneme-cihaz-002' $A/promosyon -d '{"kod":"YOKBOYLE"}')" "geçersiz"
echo "== hesap silme"; j -X DELETE -H "Authorization: Bearer $K2" $A/ben; j "$A/forum"
kill %1 || true
