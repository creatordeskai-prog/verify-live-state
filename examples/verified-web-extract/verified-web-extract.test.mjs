import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkPolicy, extractEvidence, validateUrl } from './verified-web-extract.mjs';
const endpoint='https://api.creatordeskai.com/v1/utility/web-to-markdown';
let n=0;
function test(name, fn) { return Promise.resolve().then(fn).then(()=>{n++; console.log('PASS '+name);}); }
const run=[
  ['coordinated sale/discounted scope keeps entire defect exception',()=>{const p='Sale or discounted items cannot be returned unless they arrived defective or damaged.';assert.deepEqual(extractEvidence(p),{verdict:'qualified_policy',reason:'source_states_conditions',evidence:[{quote:p}]});}],
  ['coordinated scope does not make discounted-only rule apply to all sales',()=>assert.equal(extractEvidence('Discounted items are final sale unless damaged.').verdict,'not_confirmed')],
  ['sale vs final sale stays separate',()=>{const sale='Sale items may be returned for store credit only.', final='Final sale items cannot be returned.';assert.deepEqual(extractEvidence(sale+'\n\n'+final),{verdict:'qualified_policy',reason:'source_states_conditions',evidence:[{quote:sale},{quote:final}]});}],
  ['disjoint regions retained verbatim',()=>{const a='US customers: Sale items cannot be returned.',b='Canadian customers: Sale items may be returned for store credit.';assert.deepEqual(extractEvidence(a+'\n\n'+b).evidence,[{quote:a},{quote:b}]);}],
  ['store credit and size exchange do not imply refund',()=>{const p='Sale items can be returned for size exchange or store credit only.';assert.deepEqual(extractEvidence(p).evidence,[{quote:p}]);assert.equal(extractEvidence(p).verdict,'qualified_policy');}],
  ['adjacent caveat remains attached',()=>{const p='Sale items may be returned for store credit.', a='However, this applies online only.';assert.deepEqual(extractEvidence(p+'\n\n'+a).evidence,[{quote:p},{quote:a}]);}],
  ['same scope contradiction abstains',()=>assert.equal(extractEvidence('US customers: Sale items cannot be returned.\n\nUS customers: Sale items may be returned for store credit.').verdict,'not_confirmed')],
  ['oversized evidence is not selectively shortened',()=>assert.equal(extractEvidence('Sale items may be returned for store credit only, providing the original purchase receipt and all labels and packaging remain attached and the product is unused.').verdict,'not_confirmed')],
  ['conditions in separate link abstain',()=>assert.equal(extractEvidence('Sale items may be returned if they meet our [returns policy](https://example.com/terms).').verdict,'not_confirmed')],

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
