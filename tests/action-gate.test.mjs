import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../scripts/action-gate.mjs';
const id = 'vls_' + 'a'.repeat(32);
const now=Date.parse('2026-12-25T14:30:00.000Z'), clock=()=>now;
const reply=(p,status=200)=>({status,url:'https://api.creatordeskai.com/v1/verify-live-state',redirected:false,headers:{get:k=>k==='content-type'?'application/json':null},body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(JSON.stringify(p)));c.close()}})});
const proof = (verdict,type='http_healthy') => ({ verdict, phase:'final', checked_at_utc:new Date(now).toISOString(), resolved_status:verdict==='FAIL'?404:verdict==='HALT_AND_RECHECK'?null:200, drift_detected:null, check_results:[{index:0,type,status:verdict==='HALT_AND_RECHECK'?'UNOBSERVED':verdict,reason:({PASS:'Condition satisfied.',FAIL:'Condition not satisfied.',HALT_AND_RECHECK:'Insufficient evidence.'})[verdict]}], receipt_id: id, receipt_url: 'https://creatordeskai.com/verify/' + id,
  target_url: 'https://example.com/', canonical_sha256: null, reason: ({PASS:'All conditions satisfied.',FAIL:'A condition failed.',HALT_AND_RECHECK:'Insufficient evidence.'})[verdict] });
const fake = verdict => async (_url, options) => {
  assert.equal(JSON.parse(options.body).target_url, 'https://example.com/');
  return reply(proof(verdict));
};
test('PASS emits outputs and a readable summary', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vls-action-'));
  try {
    const env = { VLS_TARGET_URL: 'https://example.com/', GITHUB_OUTPUT: join(dir, 'output'),
      GITHUB_STEP_SUMMARY: join(dir, 'summary') };
    assert.equal(await run(env, fake('PASS'),clock), 0);
    assert.match(readFileSync(env.GITHUB_OUTPUT, 'utf8'), /verdict=PASS/);
    assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /\| Verdict \| PASS \|/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('FAIL and HALT stop deployment by default', async () => {
  for (const verdict of ['FAIL', 'HALT_AND_RECHECK'])
    assert.equal(await run({ VLS_TARGET_URL: 'https://example.com/' }, fake(verdict),clock), 1);
});
test('402 and bad input fail closed without requesting payment', async () => {
  assert.equal(await run({ VLS_TARGET_URL: 'https://example.com/' }, async () => reply({},402),clock), 1);
  assert.equal(await run({ VLS_TARGET_URL: 'http://localhost/' }, () => { throw Error('must not fetch'); }), 1);
});
test('checks_json takes precedence over preset', async () => {
  const check = [{ type: 'url_status', expected: 200 }];
  assert.equal(await run({ VLS_TARGET_URL: 'https://example.com/', VLS_CHECKS_JSON: JSON.stringify(check) },
    async (_url, options) => {
      assert.deepEqual(JSON.parse(options.body).checks, check);
      assert.equal(JSON.parse(options.body).preset, undefined);
      return reply(proof('PASS','url_status'));
    },clock), 0);
});
