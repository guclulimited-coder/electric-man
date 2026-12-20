import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
// The HTTP tests never construct a Durable Object. Stub only its runtime import.
const hooks = registerHooks({resolve(s, context, next){ return s === 'cloudflare:workers'
  ? {url: 'data:text/javascript,export class DurableObject {}', shortCircuit: true} : next(s, context); }});
const {default: worker} = await import('./worker.mjs');
hooks.deregister();
function fixture(run){
  const writes = [];
  const DB = {prepare(sql){ return {sql, bind(){return this;},
    async all(){return {results: []};}, async first(){return null;},
    async run(){writes.push(sql); return {};}}; },
    async batch(items){writes.push(...items.map(x => x.sql)); return [];}};
  const env = {DB, AI: {run}};
  const request = () => new Request('https://fixture.invalid/asistan', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Cihaz': 'audit-fixture'}, body: JSON.stringify({mesajlar: [{rol: 'kullanici', metin: 'Elektrik kablo kesiti nasıl hesaplanır?'}]})});
  return {env, writes, request};
}
test('provider failure returns 503 without consuming a question or exposing internal errors', async () => {
  const f = fixture(async () => { throw Error('synthetic provider failure'); });
  const r = await worker.fetch(f.request(), f.env), j = await r.json();
  assert.equal(r.status, 503); assert.ok(j.hata); assert.equal(j.metin, undefined);
  assert.ok(!f.writes.some(s => s.includes('INSERT INTO yz_sayac')));
  assert.ok(!JSON.stringify(j).includes('synthetic provider'));
});
test('a rejected technical draft is not returned when corrective generation fails', async () => {
  let answers = 0;
  const f = fixture(async (_, g) => {
    if (g.response_format?.json_schema?.properties?.konu) return {response: {konu: 'elektrik', anlasildi: true, hesap: 'yok', sema: 'yok'}};
    if (g.response_format?.json_schema?.properties?.uygun) return {response: {uygun: false, sorunlar: ['Synthetic invalid calculation']}};
    if (++answers === 1) return {response: 'SYNTHETIC_REJECTED_DRAFT'};
    throw Error('correction unavailable');
  });
  const r = await worker.fetch(f.request(), f.env), j = await r.json();
  assert.equal(r.status, 503); assert.ok(!JSON.stringify(j).includes('SYNTHETIC_REJECTED_DRAFT'));
  assert.ok(!f.writes.some(s => s.includes('INSERT INTO yz_sayac')));
});
