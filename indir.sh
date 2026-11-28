set -x
mkdir -p out; cd out
UA='Mozilla/5.0'
for u in https://yfk.csb.gov.tr/ https://yfk.csb.gov.tr/birim-fiyatlar-i-82131 https://yfk.csb.gov.tr/2026-yili-birim-fiyatlari-i-171000 ; do curl -sL -A "$UA" "$u" -o "sayfa-$(echo $u|md5sum|cut -c1-6).html"; done
grep -oh 'https\?://[^"'"'"' ]*\.\(pdf\|xlsx\|xls\|zip\|rar\)' sayfa-*.html | sort -u > baglantilar.txt
grep -oh 'href="[^"]*"' sayfa-*.html | grep -i -E "birim|fiyat|rayi|2026" | sort -u >> baglantilar.txt
cat baglantilar.txt
curl -sL -A "$UA" -o rayic-haziran.pdf "https://webdosya.csb.gov.tr/v2/yfk/2026/06/elektrik-rayi-ler-2026-haziran-20260605134809.pdf"
for l in $(grep -i -E "elektrik" baglantilar.txt | grep -oE 'https?://[^ ]+' | head -8); do curl -sL -A "$UA" -O "$l"; done
ls -la
sudo apt-get install -y -qq poppler-utils >/dev/null 2>&1
for f in *.pdf; do pdftotext -layout "$f" "${f%.pdf}.txt"; done
ls -la
