#!/usr/bin/env bash
# Yazı tanıma (tesseract.js) bileşenlerinin TAMAMINI uygulama paketine koyar: betik, işçi, çekirdek ve Türkçe + İngilizce dil verisi.
# Böylece temiz kurulumda, internet hiç açılmadan yazı tanıma çalışır. Kullanım: ocr-paketle.sh <www dizini>
set -euo pipefail
mkdir -p "$1/vendor/tesseract/lang"; HEDEF="$(cd "$1/vendor/tesseract" && pwd)"
T=$(mktemp -d); cd "$T"; npm init -y >/dev/null
npm i --no-audit --no-fund tesseract.js@5.1.1 @tesseract.js-data/tur @tesseract.js-data/eng >/dev/null
cp node_modules/tesseract.js/dist/tesseract.min.js node_modules/tesseract.js/dist/worker.min.js "$HEDEF/"
cp node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js "$HEDEF/"
cp node_modules/tesseract.js/LICENSE.md "$HEDEF/LICENSE.md" 2>/dev/null || true
for d in tur eng; do
  G=$(find "node_modules/@tesseract.js-data/$d" -path '*4.0.0_best_int*' -name "$d.traineddata.gz" | head -1)
  test -n "$G" || { echo "::error::$d dil verisi bulunamadı"; exit 1; }
  gunzip -c "$G" > "$HEDEF/lang/$d.traineddata"   # .gz Android paketlemesinde sorun çıkardığı için açık hâli konur
done
for f in tesseract.min.js worker.min.js tesseract-core-simd-lstm.wasm.js tesseract-core-lstm.wasm.js lang/tur.traineddata lang/eng.traineddata; do test -s "$HEDEF/$f" || { echo "::error::eksik: $f"; exit 1; }; done
du -sh "$HEDEF"; ls -la "$HEDEF" "$HEDEF/lang"
