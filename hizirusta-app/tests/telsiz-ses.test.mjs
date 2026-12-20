import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sesKatmani} from '../www/telsiz.mjs';

const tick = () => new Promise(r => setImmediate(r));
test('native permission rejection clears receiver and propagates a useful error', async () => {
  globalThis.window = {EMNative: {call: async () => ({ok: false, hata: 'IZIN'})}};
  let packets = 0;
  const ses = sesKatmani(() => {});
  await assert.rejects(ses.baslat(() => packets++), /IZIN/);
  window.__telsizSes('AA==');
  assert.equal(packets, 0);
});
test('native playback, tone and output rejection never become unhandled promises', async () => {
  globalThis.window = {EMNative: {call: async () => { throw Error('bridge unavailable'); }}};
  let errors = 0;
  const ses = sesKatmani(() => errors++);
  ses.cal(new Uint8Array([1])); ses.ton('bas'); ses.hoparlor(true);
  await tick(); assert.equal(errors, 3);
});
test('releasing while browser permission is pending stops the late stream', async () => {
  let resolve, stops = 0, sources = 0;
  globalThis.window = {AudioContext: class {state = 'running'; createMediaStreamSource(){ sources++; }}};
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {mediaDevices: {getUserMedia: () => new Promise(r => resolve = r)}}});
  const ses = sesKatmani(() => {}), starting = ses.baslat(() => {});
  await ses.durdur();
  resolve({getTracks: () => [{stop: () => stops++}]}); await starting;
  assert.equal(stops, 1); assert.equal(sources, 0);
});
test('audio graph construction failure closes the acquired browser microphone', async () => {
  let stops = 0;
  globalThis.window = {AudioContext: class {state = 'running'; createMediaStreamSource(){ throw Error('graph'); }}};
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {mediaDevices: {getUserMedia: async () => ({getTracks: () => [{stop: () => stops++}]})}}});
  const ses = sesKatmani(() => {});
  await assert.rejects(ses.baslat(() => {}), /graph/); assert.equal(stops, 1);
});
test('late native packets after stop are discarded, callback rejection is handled', async () => {
  globalThis.window = {EMNative: {call: async () => ({ok: true})}};
  let errors = 0, packets = 0;
  const ses = sesKatmani(() => errors++);
  await ses.baslat(async () => { packets++; throw Error('socket closed'); });
  window.__telsizSes('AA=='); await tick();
  await ses.durdur(); window.__telsizSes('AA=='); await tick();
  assert.equal(packets, 1); assert.equal(errors, 1);
});
