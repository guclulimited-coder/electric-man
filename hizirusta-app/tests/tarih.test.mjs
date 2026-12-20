import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
test('Istanbul month boundary uses local January, not UTC December', () => {
  const moduleUrl = new URL('../www/tarih.mjs', import.meta.url).href;
  const code = `import {yerelTarih} from ${JSON.stringify(moduleUrl)}; console.log(yerelTarih(new Date('2027-01-01T00:30:00+03:00')));`;
  const value = execFileSync(process.execPath, ['--input-type=module', '-e', code], {env: {...process.env, TZ: 'Europe/Istanbul'}, encoding: 'utf8'}).trim();
  assert.equal(value, '2027-01-01');
});
