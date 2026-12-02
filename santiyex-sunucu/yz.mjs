// SantiyeX — yapay zekâ sağlayıcı katmanı (30 Kasım 2026).
// Birden çok sağlayıcı: Cloudflare Workers AI (temel, ücretsiz kullanıcı) ve Anthropic Claude (gelişmiş, VIP).
// Anahtarlar yalnız sunucuda (env.ANTHROPIC_KEY); hangi pakette hangi modelin çalışacağı ve sınırlar `ayar` tablosundan okunur (yönetim paneli).

export const VARSAYILAN = {
  ucretsiz_gun: 5,            // ücretsiz kullanıcıya günlük soru
  vip_gelismis_ay: 500,       // VIP'e aylık gelişmiş model sorusu; sonra temel modelle devam
  vip_gun_ust: 0,             // VIP günlük üst sınır (0 = yok; VIP yalnız aylık sınırla, isterse 500'ü bir günde kullanır)
  temel_model: '@cf/openai/gpt-oss-120b',
  temel_yedek: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  analiz_model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  gorsel_model: '@cf/mistralai/mistral-small-3.1-24b-instruct',
  gelismis_model: 'claude-haiku-5-5',
  kontrol: 1,                 // elektrik ve güvenlik cevaplarında ikinci kontrol
  kur_usd: 42,                // maliyet takibi için dolar kuru (TL)
  // milyon belirteç (token) başına dolar: giriş / çıkış
  fiyat: {'@cf/openai/gpt-oss-120b': [0.35, 0.75], '@cf/meta/llama-3.3-70b-instruct-fp8-fast': [0.29, 2.25], '@cf/mistralai/mistral-small-3.1-24b-instruct': [0.35, 0.56],
    'claude-haiku-5-5': [1, 5], 'claude-sonnet-5-5': [3, 15], 'claude-opus-5-5': [5, 25]},
};

export async function ayarlar(env){
  const A = {...VARSAYILAN};
  try { for (const r of (await env.DB.prepare('SELECT anahtar, deger FROM ayar').all()).results || []){ try { A[r.anahtar] = JSON.parse(r.deger); } catch(e){ A[r.anahtar] = r.deger; } } } catch(e){}
  return A;
}

const metinAl = r => {
  if (!r) return '';
  if (typeof r === 'string') return r;
  if (typeof r.response === 'string') return r.response;
  if (r.response && typeof r.response === 'object') return JSON.stringify(r.response);
  if (r.choices && r.choices[0]) return (r.choices[0].message && r.choices[0].message.content) || r.choices[0].text || '';
  if (typeof r.output_text === 'string') return r.output_text;
  if (Array.isArray(r.output)) return r.output.flatMap(o => o.content || []).filter(c => c.type === 'output_text' || c.text).map(c => c.text).join('');
  return '';
};
const yaklasikBelirtec = s => Math.ceil(String(s || '').length / 3.5);

// Claude: anahtar yalnız canlı sunucuda. Önizleme (test) sunucusu, canlı sunucunun iç ucundan (X-Ihale ile) geçer.
export const claudeVar = env => !!(env.ANTHROPIC_KEY || ((env.CANLI || env.CLAUDE_VEKIL) && env.IHALE_ANAHTAR));
export function claudeCagir(env, govde){
  if (env.ANTHROPIC_KEY) return fetch('https://api.anthropic.com/v1/messages', {method: 'POST', headers: {'x-api-key': env.ANTHROPIC_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'}, body: JSON.stringify(govde)});
  // aynı hesaptaki iki Worker workers.dev üzerinden birbirine fetch edemez (Cloudflare 1042); önizleme servis bağlantısını (CANLI) kullanır
  if (env.CANLI) return env.CANLI.fetch('https://santiyex-api/ic/claude', {method: 'POST', headers: {'X-Ihale': env.IHALE_ANAHTAR, 'content-type': 'application/json'}, body: JSON.stringify(govde)});
  return fetch(env.CLAUDE_VEKIL + '/ic/claude', {method: 'POST', headers: {'X-Ihale': env.IHALE_ANAHTAR, 'content-type': 'application/json'}, body: JSON.stringify(govde)});
}

// tek çağrı: {model, sistem, mesajlar:[{role, content}], gorsel(dataURL)?, maks, sicaklik, json(sema)?}
export async function calistir(env, A, {model, sistem, mesajlar, gorsel, maks = 1400, sicaklik = 0.2, json}){
  const t0 = Date.now();
  if (model.startsWith('claude')){
    if (!claudeVar(env)) throw new Error('ANAHTAR_YOK');
    const M = mesajlar.map(m => ({role: m.role, content: m.content}));
    if (gorsel){ const [, tip, veri] = gorsel.match(/^data:(image\/\w+);base64,(.+)$/) || []; const son = M[M.length - 1]; son.content = [{type: 'image', source: {type: 'base64', media_type: tip, data: veri}}, {type: 'text', text: son.content}]; }
    const r = await claudeCagir(env, {model, max_tokens: maks, system: sistem, messages: M}); // yeni Claude modelleri sıcaklık ayarını kabul etmiyor;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('CLAUDE ' + r.status + ' ' + JSON.stringify(j).slice(0, 200));
    const metin = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    const g = (j.usage && j.usage.input_tokens) || 0, c = (j.usage && j.usage.output_tokens) || 0;
    return {metin, model, giris: g, cikis: c, maliyet: maliyet(A, model, g, c), ms: Date.now() - t0};
  }
  const ileti = [{role: 'system', content: sistem}, ...mesajlar];
  if (gorsel){ const son = ileti[ileti.length - 1]; son.content = [{type: 'text', text: son.content}, {type: 'image_url', image_url: {url: gorsel}}]; }
  const govde = {messages: ileti, max_tokens: maks, temperature: sicaklik};
  if (json) govde.response_format = {type: 'json_schema', json_schema: json};
  let r;
  try { r = await env.AI.run(model, govde); }
  catch(e){ // bazı modeller (gpt-oss) "input/instructions" biçimi ister
    if (!/gpt-oss/.test(model)) throw e;
    r = await env.AI.run(model, {instructions: sistem, input: mesajlar.map(m => ({role: m.role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content)})), max_output_tokens: maks});
  }
  let metin = metinAl(r);
  if (json && r && typeof r.response === 'object') metin = JSON.stringify(r.response);
  const g = (r && r.usage && (r.usage.prompt_tokens || r.usage.input_tokens)) || yaklasikBelirtec(sistem + JSON.stringify(mesajlar));
  const c = (r && r.usage && (r.usage.completion_tokens || r.usage.output_tokens)) || yaklasikBelirtec(metin);
  return {metin: String(metin || '').trim(), model, giris: g, cikis: c, maliyet: maliyet(A, model, g, c), ms: Date.now() - t0};
}
export function maliyet(A, model, g, c){ const f = (A.fiyat || {})[model] || [0.5, 1.5]; return (g * f[0] + c * f[1]) / 1e6 * (+A.kur_usd || 42); } // TL

export function jsonAyikla(s){ if (!s) return null; if (typeof s === 'object') return s; try { return JSON.parse(s); } catch(e){} const m = String(s).match(/\{[\s\S]*\}/); if (m){ try { return JSON.parse(m[0]); } catch(e){} } return null; }
