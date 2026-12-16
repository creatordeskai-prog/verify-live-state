import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect, endpoint, sample, sampleEndpoint } from './business-website-facts.mjs';

const target = 'https://example.com/';
const json = (payload, type = 'application/json') => new Response(JSON.stringify(payload), {headers:{'content-type':type}});

test('observed fields are projected to signals; no contact values or raw page text returned', async () => {
  const result = await inspect(target, async (requestUrl, options) => {
    assert.equal(requestUrl, endpoint);
    assert.equal(options.redirect, 'error');
    assert.deepEqual(options.headers, {'content-type':'application/json'});
    assert.deepEqual(JSON.parse(options.body), {url:target});
    return json({homepage:target, publishedContact:{emails:['private-looking@example.com'],phones:[]},
      organizationSchemaTypes:['Organization'], mobileViewport:'', llmsTxt:{status:'missing'}, title:'do not copy'});
  });
  assert.equal(result.verdict, 'OBSERVED');
  assert.deepEqual(result.facts, {businessEmailSignal:'observed',businessPhoneSignal:'not_observed',
    organizationSchema:'observed',mobileViewport:'not_observed',llmsTxt:'not_observed'});
  assert.doesNotMatch(JSON.stringify(result), /private-looking|do not copy/);
});

test('402 fail-closed, exactly one unsigned call', async () => {
  let calls = 0;
  const result = await inspect(target, async () => { calls++; return new Response(null,{status:402}); });
  assert.deepEqual(result,{verdict:'UNOBSERVED',source:target,reason:'PAYMENT_REQUIRED',httpStatus:402});
  assert.equal(calls,1);
});

test('invalid client input does not reach API', async () => {
  for (const value of ['http://example.com/','https://u:p@example.com/','https://example.com/?token=secret','https://example.com/contact']) {
    await assert.rejects(inspect(value, async () => assert.fail('must not fetch')));
  }
});

test('unknown fields, wrong source, network, 422, and non-JSON are not presented as missing', async () => {
  const partial = await inspect(target,async()=>json({homepage:target,llmsTxt:{status:'blocked'}}));
  assert.equal(partial.facts.llmsTxt,'unknown');
  assert.equal(partial.facts.businessEmailSignal,'unknown');
  for (const [fn, reason] of [
    [async()=>json({homepage:'https://other.example/'}),'SOURCE_MISMATCH'],
    [async()=>{throw new Error('connection blocked');},'NETWORK_OR_TIMEOUT'],
    [async()=>new Response(null,{status:422}),'AUDIT_NOT_AVAILABLE'],
    [async()=>json({homepage:target},'text/plain'),'INVALID_AUDIT_RESPONSE'],
    [async()=>json({homepage:target,title:'x'.repeat(70000)}),'INVALID_AUDIT_RESPONSE'],
  ]) assert.equal((await inspect(target,fn)).reason,reason);
});

test('static sample uses only unsigned GET and is never marked a live observation', async () => {
  const result = await sample(async (url, options) => {
    assert.equal(url,sampleEndpoint);
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers,undefined);
    return json({sample:true,result:{homepage:target,mobileViewport:'width=device-width'}});
  });
  assert.equal(result.verdict,'SAMPLE');
  assert.equal(result.liveTargetFetched,false);
  assert.equal(result.facts.mobileViewport,'observed');
  assert.equal((await sample(async()=>json({sample:false,result:{homepage:target}}))).verdict,'UNOBSERVED');
});
