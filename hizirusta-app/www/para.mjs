// SantiyeX — para birimi (6 Aralık 2026). Teklif, puantaj, finans ve şantiye ekranlarındaki tutarlar kullanıcının para biriminde yazılır.
// Seçim Firmam ekranından yapılır; seçilmemişse telefonun bölgesinden tahmin edilir. İhale ve resmî birim fiyat ekranları Türk lirası kalır.
export const BIRIMLER = {TRY: 'Türk lirası (₺)', USD: 'US dollar ($)', EUR: 'Euro (€)', GBP: 'Pound sterling (£)', SAR: 'Saudi riyal (SAR)', AED: 'UAE dirham (AED)', QAR: 'Qatari riyal (QAR)', KWD: 'Kuwaiti dinar (KWD)',
  BHD: 'Bahraini dinar (BHD)', OMR: 'Omani rial (OMR)', IQD: 'Iraqi dinar (IQD)', EGP: 'Egyptian pound (EGP)', JOD: 'Jordanian dinar (JOD)', AZN: 'Azerbaijani manat (₼)', RUB: 'Russian rouble (₽)', KZT: 'Kazakh tenge (₸)',
  UZS: 'Uzbek som (UZS)', PKR: 'Pakistani rupee (PKR)', INR: 'Indian rupee (₹)', BDT: 'Bangladeshi taka (৳)', IDR: 'Indonesian rupiah (Rp)', MYR: 'Malaysian ringgit (RM)', CAD: 'Canadian dollar (CA$)', AUD: 'Australian dollar (A$)',
  CHF: 'Swiss franc (CHF)', SEK: 'Swedish krona (kr)', NOK: 'Norwegian krone (kr)', DKK: 'Danish krone (kr)', PLN: 'Polish złoty (zł)', RON: 'Romanian leu (lei)', BGN: 'Bulgarian lev (лв)', CZK: 'Czech koruna (Kč)', HUF: 'Hungarian forint (Ft)'};
const BOLGE = {TR: 'TRY', US: 'USD', GB: 'GBP', SA: 'SAR', AE: 'AED', QA: 'QAR', KW: 'KWD', BH: 'BHD', OM: 'OMR', IQ: 'IQD', EG: 'EGP', JO: 'JOD', AZ: 'AZN', RU: 'RUB', KZ: 'KZT', UZ: 'UZS', PK: 'PKR', IN: 'INR', BD: 'BDT', ID: 'IDR', MY: 'MYR',
  CA: 'CAD', AU: 'AUD', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', RO: 'RON', BG: 'BGN', CZ: 'CZK', HU: 'HUF'};
const EURO = 'DE FR IT ES PT NL BE LU IE AT FI GR CY MT SK SI EE LV LT HR ME XK'.split(' ');
/** Dil ve bölgeye göre tahmin: 'tr' ya da 'tr-TR' → TRY, 'en-GB' → GBP, 'de' → EUR… Bilinmeyen her şey USD. */
export function tahmin(dil){
  const p = String(dil || '').split('-'), d = (p[0] || '').toLowerCase(), b = (p[p.length - 1] || '').toUpperCase();
  if (p.length > 1 && b.length === 2){ if (BOLGE[b]) return BOLGE[b]; if (EURO.includes(b)) return 'EUR'; }
  return ({tr: 'TRY', de: 'EUR', fr: 'EUR', it: 'EUR', es: 'EUR', nl: 'EUR', ru: 'RUB', az: 'AZN'})[d] || 'USD';
}
export function birim(){
  try { const k = JSON.parse(localStorage.getItem('ec-paraBirimi') || 'null'); if (k && BIRIMLER[k]) return k; } catch(e){}
  try { return tahmin(navigator.language); } catch(e){ return 'TRY'; }
}
export const secilmis = () => { try { return !!localStorage.getItem('ec-paraBirimi'); } catch(e){ return false; } };
export function sec(k){ try { if (k && BIRIMLER[k]) localStorage.setItem('ec-paraBirimi', JSON.stringify(k)); else localStorage.removeItem('ec-paraBirimi'); } catch(e){} location.reload(); }
const yerel = b => b === 'TRY' ? 'tr-TR' : (() => { try { return navigator.language || 'en'; } catch(e){ return 'en'; } })();
let onbellek = null;
function bicim(){ const b = birim(); if (!onbellek || onbellek.b !== b){ let f; try { f = new Intl.NumberFormat(yerel(b), {style: 'currency', currency: b, currencyDisplay: 'narrowSymbol', numberingSystem: 'latn'}); } catch(e){ f = new Intl.NumberFormat('tr-TR', {style: 'currency', currency: 'TRY'}); } onbellek = {b, f}; } return onbellek.f; }
/** Tutarı seçili para biriminde yazar: 1234.5 → "₺1.234,50" ya da "$1,234.50". */
export const yaz = x => bicim().format(Math.round((+x || 0) * 100) / 100);
/** Seçili para biriminin kısa işareti: ₺, $, €, SAR… */
export function simge(){ try { return bicim().formatToParts(0).find(p => p.type === 'currency').value; } catch(e){ return '₺'; } }
