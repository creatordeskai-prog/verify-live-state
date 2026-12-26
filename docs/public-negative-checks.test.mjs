import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {run} from '../scripts/action-gate.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url),'utf8');
const plan=JSON.parse(read('./public-negative-checks.example.json'));
const guide=read('./public-negative-checks.md');
const target=plan.target_url, newer=plan.checks[1].expected, older=plan.checks[2].expected;
const baseline={status:200,finalUrl:target,redirects:[],truncated:false,headers:{},body:Buffer.from(newer)};
// Source-derived independent fixture evaluator only, not the shipped verifier.
function fixture(response){
 const complete=!!response&&!response.truncated&&response.finalUrl===target&&
  !response.redirects.length&&response.status!==206&&response.body.length<=2097152;
 const challenge=response?.headers?.['cf-mitigated']?.toLowerCase()==='challenge';
 const known=complete&&!challenge, ok=known&&response.status>=200&&response.status<300;
 let text;
 if(ok)try{text=new TextDecoder('utf-8',{fatal:true}).decode(response.body);}catch{}
 const rows=plan.checks.map((c,index)=>{
  let predicate=null;
  if(c.type==='url_status'&&known)predicate=response.status===c.expected;
  else if(c.type==='output_contains'&&text!==undefined)predicate=text.includes(c.expected);
  const status=predicate===null?'UNOBSERVED':predicate!==(c.negate??false)?'PASS':'FAIL';
  return {index,type:c.type,status};
 });
 const verdict=rows.some(r=>r.status==='UNOBSERVED')?'HALT_AND_RECHECK':rows.some(r=>r.status==='FAIL')?'FAIL':'PASS';
 return {rows,verdict,target_url:response?.finalUrl??target,resolved_status:response?.status??null};
}
const next=(body,patch={})=>fixture({...baseline,body:Buffer.from(body),...patch});
const expected=['url_status','output_contains','output_contains'];
const proofId='vls_'+'a'.repeat(32);
const now='2026-12-25T12:00:00.000Z';
const reply=(p,status=200)=>({status,url:'https://api.creatordeskai.com/v1/verify-live-state',redirected:false,headers:{get:k=>k==='content-type'?'application/json':null},body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(JSON.stringify(p)));c.close()}})});
const clock=()=>Date.parse(now);
function summary(v,patch={}){
 return {verdict:v.verdict,target_url:v.target_url,resolved_status:v.resolved_status,
  phase:'final',receipt_id:proofId,receipt_url:'https://creatordeskai.com/verify/'+proofId,
  checked_at_utc:now,reason:({PASS:'All conditions satisfied.',FAIL:'A condition failed.',HALT_AND_RECHECK:'Insufficient evidence.'})[v.verdict],canonical_sha256:null,drift_detected:null,check_results:v.rows.map(r=>({...r,reason:({PASS:'Condition satisfied.',FAIL:'Condition not satisfied.',UNOBSERVED:'Insufficient evidence.'})[r.status]})),...patch};
}
// Illustrative check coverage only, not signatures, exact operands or whole task.
function visibleGate(r){
 return r?.target_url===target&&r.phase==='final'&&r.receipt_id===proofId&&
  r.receipt_url==='https://creatordeskai.com/verify/'+proofId&&r.checked_at_utc===now&&
  r.resolved_status===200&&r.verdict==='PASS'&&Array.isArray(r.check_results)&&r.check_results.length===3&&
  expected.every((type,i)=>r.check_results[i]?.index===i&&r.check_results[i].type===type&&r.check_results[i].status==='PASS');
}
test('exact documented plan: one 200, positive literal, negative literal, final, access wall holds',()=>{
 assert.deepEqual(plan,{target_url:'https://example.com/',phase:'final',strict_bot_wall_fail:false,checks:[
  {type:'url_status',expected:200},
  {type:'output_contains',expected:'Price: $19.00 USD'},
  {type:'output_contains',expected:'Price: $24.00 USD',negate:true}
 ]});
 const block=guide.split('\x60\x60\x60json\n')[1].split('\n\x60\x60\x60')[0];
 assert.deepEqual(JSON.parse(block),plan);
});
test('new only all literal conditions pass',()=>{
 const r=next(newer);assert.equal(r.verdict,'PASS');assert.deepEqual(r.rows.map(x=>x.status),['PASS','PASS','PASS']);
 assert.equal(visibleGate(summary(r)),true);
});
test('old and new together must fail old-text absence even HTTP 200',()=>{
 const r=next(newer+'\n'+older);
 assert.equal(r.verdict,'FAIL');assert.deepEqual(r.rows.map(x=>x.status),['PASS','PASS','FAIL']);
 assert.equal(visibleGate(summary(r)),false);
});
test('old only fails both content conditions',()=>{
 const r=next(older);assert.deepEqual(r.rows.map(x=>x.status),['PASS','FAIL','FAIL']);assert.equal(r.verdict,'FAIL');
});
test('neither text or empty body does not pass because new marker is required',()=>{
 for(const body of ['unrelated','']){
  const r=next(body);assert.deepEqual(r.rows.map(x=>x.status),['PASS','FAIL','PASS']);assert.equal(r.verdict,'FAIL');
 }
});
test('missing reader result and truncated/partial/redirect/wrong target remain unobserved',()=>{
 for(const r of [fixture(undefined),next(newer,{truncated:true}),next(newer,{status:206}),
  next(newer,{redirects:[{}]}),next(newer,{finalUrl:'https://wrong.example/'})]){
  assert.equal(r.verdict,'HALT_AND_RECHECK');assert.equal(r.rows[2].status,'UNOBSERVED');
 }
});
test('recognized challenge and invalid UTF-8 hold the negative predicate',()=>{
 for(const r of [next(newer,{headers:{'cf-mitigated':'challenge'}}),
  fixture({...baseline,body:Buffer.from([0xff])})]){
  assert.equal(r.verdict,'HALT_AND_RECHECK');assert.equal(r.rows[2].status,'UNOBSERVED');
 }
});
test('known 401/403/404/429/500 and redirect status cannot establish absence',()=>{
 for(const status of [301,401,403,404,429,500]){
  const r=next(newer,{status});assert.equal(r.verdict,'HALT_AND_RECHECK');assert.deepEqual(r.rows.map(x=>x.status),['FAIL','UNOBSERVED','UNOBSERVED']);
 }
});
test('complete other 2xx still cannot pass explicit 200 gate',()=>{
 const r=next(newer,{status:201});assert.equal(r.verdict,'FAIL');assert.deepEqual(r.rows.map(x=>x.status),['FAIL','PASS','PASS']);
});
test('oversized response holds negative and positive rows',()=>{
 const r=fixture({...baseline,body:Buffer.alloc(2097153,65)});assert.equal(r.verdict,'HALT_AND_RECHECK');assert.equal(r.rows[2].status,'UNOBSERVED');
});
test('case-sensitive raw matching cannot establish visible price',()=>{
 const r=next('<script>const marker="'+newer+'";</script><span>Price: $24.00 <b>USD</b></span>');
 assert.equal(r.verdict,'PASS'); // raw substring fixture only, not visual DOM
 assert.match(guide,/not the visible DOM/);assert.match(guide,/hidden markup/);
});
test('strict visible-scope fixture rejects wrong/missing/duplicate rows, stale target/phase/ref and status',()=>{
 const r=summary(next(newer));assert.equal(visibleGate(r),true);
 for(const patch of [{target_url:'https://wrong.example/'},{phase:'baseline'},{checked_at_utc:'2026-12-24T12:00:00.000Z'},
  {receipt_id:'other'},{resolved_status:201},{check_results:[]},{check_results:[r.check_results[0],r.check_results[1]]},
  {check_results:[r.check_results[0],r.check_results[1],r.check_results[1]]},
  {check_results:[r.check_results[0],r.check_results[2],r.check_results[1]]},
  {check_results:[r.check_results[0],r.check_results[1],{...r.check_results[2],status:'UNOBSERVED'}]}]){
  assert.equal(visibleGate({...r,...patch}),false);
 }
});
test('actual SDK Action forwards exact negative flag in a single intercepted REST request',async()=>{
 const calls=[];
 const status=await run({VLS_TARGET_URL:target,VLS_PHASE:'final',VLS_CHECKS_JSON:JSON.stringify(plan.checks),VLS_FAIL_ON_HALT:'true'},
 async (url,options)=>{
  calls.push({url,body:JSON.parse(options.body),headers:options.headers});
  return reply(summary(next(newer)));
 },clock);
 assert.equal(status,0);assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://api.creatordeskai.com/v1/verify-live-state');
 assert.deepEqual(calls[0].body,{target_url:target,phase:'final',checks:plan.checks});
 assert.deepEqual(calls[0].headers,{'Content-Type':'application/json','Accept':'application/json'});
});
test('actual SDK Action stops on aggregate FAIL/HALT and quota/challenge in intercepted fixtures',async()=>{
 const env={VLS_TARGET_URL:target,VLS_PHASE:'final',VLS_CHECKS_JSON:JSON.stringify(plan.checks),VLS_FAIL_ON_HALT:'true'};
 for(const r of [summary(next(newer+'\n'+older)),summary(fixture(undefined))]){
  let n=0;assert.equal(await run(env,async()=>{n++;return reply(r);},clock),1);assert.equal(n,1);
 }
 for(const code of [402,429]){
  let n=0;assert.equal(await run(env,async()=>{n++;return reply({},code);},clock),1);assert.equal(n,1);
 }
});
test('documentation explicitly scopes evidence and action limitations',()=>{
 for(const phrase of ['negate: true','not a universal login/paywall/error-page detector','same direct response',
  'does **not** independently inspect each returned check row','does not echo each literal operand or negate flag',
  'never retry, add a key or pay automatically','No fixture calls the network','not executed by this SDK PR']){
  assert.ok(guide.includes(phrase),phrase);
 }
});
