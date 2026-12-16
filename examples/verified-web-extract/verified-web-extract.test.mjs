import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkPolicy, extractEvidence, validateUrl } from './verified-web-extract.mjs';
const endpoint='https://api.creatordeskai.com/v1/utility/web-to-markdown';
let n=0;
function test(name, fn) { return Promise.resolve().then(fn).then(()=>{n++; console.log('PASS '+name);}); }
const run=[
 ['yes exact',()=>assert.deepEqual(extractEvidence('Sale items may be returned within 30 days.').evidence,[{quote:'Sale items may be returned within 30 days.'}])],
 ['no exact',()=>assert.equal(extractEvidence('Sale items are final sale.').verdict,'not_returnable')],
 ['no evidence',()=>assert.equal(extractEvidence('Our address.').verdict,'not_confirmed')],
 ['conflict',()=>assert.equal(extractEvidence('Sale items are final sale.\n\nSale items may be returned.').reason,'conflicting_policy')],
 ['qualified',()=>assert.equal(extractEvidence('Sale items may be returned.\n\nExceptions apply.').verdict,'not_confirmed')],
 ['discounted-only is not all sale items',()=>assert.equal(extractEvidence('Clearance items are final sale.').verdict,'not_confirmed')],
 ['private literal blocked',()=>assert.throws(()=>validateUrl('https://127.0.0.1/returns'))],
 ['checkout query blocked',()=>assert.throws(()=>validateUrl('https://example.com/checkout?secret=x'))],
 ['quotes are exact and hashed',async()=>{const u='https://example.com/returns', m='Sale items are final sale.';const result=await checkPolicy(u, async (dest,opts)=>{assert.equal(dest,endpoint);assert.equal(opts.redirect,'error');assert.deepEqual(JSON.parse(opts.body),{url:u});return Response.json({url:u,markdown:m});},()=>new Date('2026-12-16T07:00:00Z'));assert.equal(result.observed_at_utc,'2026-12-16T07:00:00.000Z');assert.equal(result.source_sha256,createHash('sha256').update(m).digest('hex'));assert.equal(result.evidence[0].quote,m);}],
 ['402 does not pay',async()=>{let tries=0;const res=await checkPolicy('https://example.com/returns',async()=>{tries++;return new Response('',{status:402});});assert.equal(tries,1);assert.equal(res.reason,'free_check_unavailable');assert.equal(res.source_url,null);}],
 ['source mismatch fails closed',async()=>assert.equal((await checkPolicy('https://example.com/returns',async()=>Response.json({url:'https://example.org/returns',markdown:'Sale items are final sale.'}))).verdict,'not_confirmed')],
];
for(const [name,fn] of run) await test(name,fn);
console.log(n+'/'+run.length+' passed');
