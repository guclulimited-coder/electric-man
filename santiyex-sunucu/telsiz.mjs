// SantiyeX Telsiz — internet modu kanal sunucusu (Cloudflare Durable Object, 30 Kasım 2026).
// Her kanal bir nesnedir; üyeler WebSocket ile bağlanır. Aynı anda tek kişi konuşur (gerçek telsiz gibi).
// Ses telefonda 8 kHz μ-law olarak kodlanır; şifreli kanallarda telefonda AES-GCM ile şifrelenir: sunucu sesi çözemez, yalnız aktarır.
// Konuşma geçmişi: kanal ayarında açıksa son konuşmalar saklanır (kanalı açan VIP ise 30 gün, değilse 24 saat); kişi kendi kaydını, kanal sahibi hepsini silebilir.
import {DurableObject} from 'cloudflare:workers';

const AZAMI_SURE = 60e3;          // tek konuşma en çok 60 saniye
const AZAMI_KAYIT = 600e3;        // bir kaydın en büyük boyutu (bayt)
const yazi = o => JSON.stringify(o);

export class Kanal extends DurableObject {
  constructor(ctx, env){
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS kayit (id INTEGER PRIMARY KEY AUTOINCREMENT, kim TEXT, ad TEXT, zaman INTEGER, sure INTEGER, anons INTEGER, acil INTEGER, veri BLOB);
                   CREATE TABLE IF NOT EXISTS meta (anahtar TEXT PRIMARY KEY, deger TEXT);`);
    this.konusan = null;  // {kim, ad, hedef, anons, bas, parca: [], boyut}
  }
  meta(){ const o = {}; for (const r of this.sql.exec('SELECT anahtar, deger FROM meta')) o[r.anahtar] = JSON.parse(r.deger); return o; }
  metaKoy(o){ for (const [k, v] of Object.entries(o)) this.sql.exec('INSERT INTO meta (anahtar, deger) VALUES (?, ?) ON CONFLICT(anahtar) DO UPDATE SET deger = excluded.deger', k, JSON.stringify(v)); }
  uyeler(){ return this.ctx.getWebSockets().map(w => w.deserializeAttachment() || {}).filter(u => u.kim); }
  yay(o, haric){ const m = yazi(o); for (const w of this.ctx.getWebSockets()) if (w !== haric) try { w.send(m); } catch(e){} }
  uyeYay(){ this.yay({t: 'uyeler', liste: this.uyeler().map(u => ({kim: u.kim, ad: u.ad}))}); }

  async fetch(req){
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket gerekli', {status: 426});
    const u = new URL(req.url), ikili = new WebSocketPair();
    const kim = (u.searchParams.get('kim') || '').replace(/[^\w-]/g, '').slice(0, 64) || 'z' + Math.random().toString(36).slice(2, 10);
    const ad = (u.searchParams.get('ad') || 'Usta').slice(0, 30);
    this.ctx.acceptWebSocket(ikili[1]);
    ikili[1].serializeAttachment({kim, ad, vip: u.searchParams.get('vip') === '1'});
    const M = this.meta();
    if (!M.kuruldu){ // kanalı ilk açan sahibi olur
      const ayar = {kuruldu: Date.now(), sahip: kim, ad: (u.searchParams.get('kanal') || 'Kanal').slice(0, 40), sifreli: u.searchParams.get('sifreli') === '1', dogrulayici: (u.searchParams.get('dg') || '').slice(0, 60),
        kayit: u.searchParams.get('kayit') !== '0', saklama: u.searchParams.get('vip') === '1' ? 30 : 1};
      this.metaKoy(ayar);
    }
    ikili[1].send(yazi({t: 'hos', meta: this.meta(), ben: kim}));
    setTimeout(() => this.uyeYay(), 50);
    await this.alarmKur();
    return new Response(null, {status: 101, webSocket: ikili[0]});
  }
  async alarmKur(){ if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 3600e3); }
  async alarm(){ // eski kayıtları temizle
    const M = this.meta(), sinir = Date.now() - (M.saklama || 1) * 864e5;
    this.sql.exec('DELETE FROM kayit WHERE zaman < ?', sinir);
    if (this.ctx.getWebSockets().length || [...this.sql.exec('SELECT COUNT(*) n FROM kayit')][0].n) await this.ctx.storage.setAlarm(Date.now() + 3600e3);
  }

  async webSocketMessage(ws, msg){
    const ben = ws.deserializeAttachment() || {};
    if (typeof msg !== 'string'){ // ses parçası: yalnız konuşma izni olan gönderebilir
      const k = this.konusan; if (!k || k.kim !== ben.kim) return;
      if (Date.now() - k.bas > AZAMI_SURE + 3000){ this.bitir(); return; }
      for (const w of this.ctx.getWebSockets()){ if (w === ws) continue; const a = w.deserializeAttachment() || {}; if (k.hedef && a.kim !== k.hedef) continue; try { w.send(msg); } catch(e){} }
      if (!k.hedef && this.meta().kayit && k.boyut < AZAMI_KAYIT){ k.parca.push(new Uint8Array(msg)); k.boyut += msg.byteLength; }
      return;
    }
    let o; try { o = JSON.parse(msg); } catch(e){ return; }
    if (o.t === 'bas'){
      if (this.konusan && Date.now() - this.konusan.bas > AZAMI_SURE + 3000) this.bitir();
      if (this.konusan && this.konusan.kim !== ben.kim) return ws.send(yazi({t: 'izin', ok: false, konusan: this.konusan.ad}));
      this.konusan = {kim: ben.kim, ad: ben.ad, hedef: o.hedef ? String(o.hedef).slice(0, 64) : null, anons: !!o.anons, bas: Date.now(), parca: [], boyut: 0};
      ws.send(yazi({t: 'izin', ok: true}));
      this.yay({t: 'basladi', kim: ben.kim, ad: ben.ad, hedef: this.konusan.hedef, anons: this.konusan.anons}, ws);
    } else if (o.t === 'bitti'){
      if (this.konusan && this.konusan.kim === ben.kim) this.bitir();
    } else if (o.t === 'acil'){
      const konum = o.konum && typeof o.konum.lat === 'number' ? {lat: +o.konum.lat.toFixed(5), lng: +o.konum.lng.toFixed(5)} : null;
      this.sql.exec('INSERT INTO kayit (kim, ad, zaman, sure, anons, acil, veri) VALUES (?, ?, ?, 0, 0, 1, ?)', ben.kim, ben.ad, Date.now(), new Uint8Array(0));
      this.yay({t: 'acil', kim: ben.kim, ad: ben.ad, konum, not: String(o.not || '').slice(0, 120)});
    } else if (o.t === 'gecmis'){
      const L = [...this.sql.exec('SELECT id, kim, ad, zaman, sure, anons, acil FROM kayit ORDER BY id DESC LIMIT 50')];
      ws.send(yazi({t: 'gecmis', liste: L}));
    } else if (o.t === 'dinle'){
      const r = [...this.sql.exec('SELECT id, veri FROM kayit WHERE id = ?', +o.id)][0]; if (!r) return;
      ws.send(yazi({t: 'kayit', id: r.id})); const v = new Uint8Array(r.veri);
      // kayıt, gönderildiği parçalar hâlinde saklanır: [2 bayt uzunluk][parça]...
      let i = 0; while (i + 2 <= v.length){ const n = (v[i] << 8) | v[i + 1]; ws.send(v.slice(i + 2, i + 2 + n)); i += 2 + n; }
      ws.send(yazi({t: 'kayitbitti', id: r.id}));
    } else if (o.t === 'sil'){
      const M = this.meta();
      if (o.hepsi && M.sahip === ben.kim) this.sql.exec('DELETE FROM kayit'); else this.sql.exec('DELETE FROM kayit WHERE id = ? AND (kim = ? OR ? = ?)', +o.id, ben.kim, M.sahip, ben.kim);
      ws.send(yazi({t: 'silindi'}));
    } else if (o.t === 'ayar'){
      const M = this.meta(); if (M.sahip !== ben.kim) return;
      const yeni = {}; if (typeof o.kayit === 'boolean') yeni.kayit = o.kayit; if (o.ad) yeni.ad = String(o.ad).slice(0, 40);
      this.metaKoy(yeni); if (yeni.kayit === false) this.sql.exec('DELETE FROM kayit');
      this.yay({t: 'meta', meta: this.meta()});
    } else if (o.t === 'ping') ws.send(yazi({t: 'pong'}));
  }
  bitir(){
    const k = this.konusan; if (!k) return; this.konusan = null;
    const sure = Date.now() - k.bas;
    if (!k.hedef && k.parca.length && this.meta().kayit){
      const top = k.parca.reduce((t, p) => t + 2 + p.length, 0), v = new Uint8Array(top); let i = 0;
      for (const p of k.parca){ v[i] = p.length >> 8; v[i + 1] = p.length & 255; v.set(p, i + 2); i += 2 + p.length; }
      this.sql.exec('INSERT INTO kayit (kim, ad, zaman, sure, anons, acil, veri) VALUES (?, ?, ?, ?, ?, 0, ?)', k.kim, k.ad, k.bas, sure, k.anons ? 1 : 0, v);
    }
    this.yay({t: 'bitti', kim: k.kim, sure});
  }
  async webSocketClose(ws){ const a = ws.deserializeAttachment() || {}; if (this.konusan && this.konusan.kim === a.kim) this.bitir(); this.uyeYay(); }
  async webSocketError(ws){ return this.webSocketClose(ws); }
}
