// SantiyeX — yapay zekâ asistanı (29 Kasım 2026): şantiye, elektrik, tesisat, keşif, hakediş ve mevzuat soruları.
// Sohbet telefonda saklanır; yalnız son mesajlar cevap için sunucuya gönderilir. Ücretsiz kullanıcıya günde 3 soru, Usta Paketi'nde sınırsız.
import {SUNUCU} from './topluluk.mjs';

const ORNEK = ['3x2,5 NYM kabloyla 40 metrede 16 A için gerilim düşümü nedir?', 'Topraklama direnci kaç ohm olmalı?', '100 m² daire için kaç priz ve aydınlatma sortisi gerekir?', 'Hakedişte %20 KDV ve 2/10 tevkifat nasıl hesaplanır?', 'Sınır değerin altında kalırsam aşırı düşük teklif açıklamasında ne vermeliyim?'];

export function kur({ekran, toast, kacis, depo, Paket, kilit, geri}){
  const gecmis = () => depo.al('asistanGecmis', []) || [];
  const gun = () => new Date().toISOString().slice(0, 10);
  const kalanHak = () => { if (Paket.aktif) return Infinity; const d = depo.al('asistanGun', {g: '', n: 0}); return d.g === gun() ? Math.max(0, 3 - d.n) : 3; };
  const say = () => { const d = depo.al('asistanGun', {g: '', n: 0}); depo.koy('asistanGun', {g: gun(), n: d.g === gun() ? d.n + 1 : 1}); };
  const bicim = s => kacis(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  let bekliyor = false;

  function ac(){
    const G = gecmis();
    ekran.innerHTML = `<button class="geri">‹ Geri</button>
      <div class="kart"><div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1;margin:0">🤖 Yapay zekâ asistanı</h2>${G.length ? '<button class="dugme ikincil" id="aT" style="padding:6px 10px">Temizle</button>' : ''}</div>
      <p class="alt-baslik" style="margin:6px 0 0">Elektrik, tesisat, keşif, hakediş, ihale ve mevzuat sorularını sor. Cevaplar yol göstericidir; can güvenliği gerektiren işlerde ölçüm yap ve ehil kişiye danış.</p></div>
      <div id="aL">${G.length ? G.map(m => `<div class="kart" style="padding:10px 12px;${m.rol === 'asistan' ? '' : 'background:#fff3df;border-color:#ffd9a0;margin-left:36px'}"><div style="font-size:14px;line-height:1.5" ${m.rol === 'asistan' ? '' : 'translate="no"'}>${bicim(m.metin)}</div></div>`).join('')
        : `<div class="kart"><p class="not" style="margin:0 0 8px">Örnek sorular:</p>${ORNEK.map((o, i) => `<button class="secim" data-o="${i}" style="width:100%;margin-bottom:6px;padding:10px 12px"><span style="font-size:14px;color:var(--yazi)">${kacis(o)}</span></button>`).join('')}</div>`}
        ${bekliyor ? '<div class="kart"><p class="not" style="margin:0">Düşünüyor…</p></div>' : ''}</div>
      <div class="kart" style="position:sticky;bottom:8px;padding:10px;border-color:#ff9f1c"><textarea id="aS" rows="2" style="width:100%" placeholder="Sorunu yaz…"></textarea>
        <div style="display:flex;align-items:center;gap:8px;margin-top:6px"><span class="not" style="flex:1;margin:0">${Paket.aktif ? 'Usta Paketi: sınırsız soru' : `Bugün ${kalanHak()} ücretsiz soru hakkın kaldı`}</span><button class="dugme" id="aG" ${bekliyor ? 'disabled' : ''}>Gönder</button></div></div>`;
    ekran.querySelector('.geri').onclick = geri;
    const t = ekran.querySelector('#aT'); if (t) t.onclick = () => { depo.koy('asistanGecmis', []); ac(); };
    ekran.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { ekran.querySelector('#aS').value = ORNEK[+b.dataset.o]; gonder(); });
    ekran.querySelector('#aG').onclick = gonder;
    scrollTo(0, document.body.scrollHeight);
  }
  async function gonder(){
    const kutu = ekran.querySelector('#aS'), soru = (kutu.value || '').trim();
    if (!soru || bekliyor) return;
    if (!kalanHak()) return kilit('Sınırsız yapay zekâ asistanı');
    const G = [...gecmis(), {rol: 'kullanici', metin: soru.slice(0, 2000)}];
    depo.koy('asistanGecmis', G.slice(-30)); bekliyor = true; ac();
    try {
      const c = new AbortController(), z = setTimeout(() => c.abort(), 60000);
      const r = await fetch(SUNUCU + '/asistan', {method: 'POST', headers: {'Content-Type': 'application/json'}, signal: c.signal,
        body: JSON.stringify({mesajlar: G.slice(-10), dil: (document.documentElement.lang || 'tr').slice(0, 2)})}); clearTimeout(z);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.hata || 'Asistan şu an cevap veremiyor');
      say(); depo.koy('asistanGecmis', [...G, {rol: 'asistan', metin: j.metin}].slice(-30));
    } catch(e){ toast(e.name === 'AbortError' ? 'Cevap gecikti; tekrar dene' : e.message || 'İnternet bağlantını kontrol et'); depo.koy('asistanGecmis', G.slice(0, -1).slice(-30)); }
    bekliyor = false; ac();
  }
  return {ac};
}
