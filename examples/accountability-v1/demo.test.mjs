import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {run,mockRequest} from './demo.mjs';
const NOW=Date.parse('2026-12-28T09:00:00Z'),clock=()=>NOW;
const url='https://api.creatordeskai.com/mcp/verify-live-state';
const fixture=mockRequest(NOW);
function reply(raw,status=200,origin=url,media='application/json'){
 const r=new Response(typeof raw==='string'?raw:JSON.stringify(raw),{status,headers:{'Content-Type':media}});
 Object.defineProperty(r,'url',{value:origin});return r;
}
async function exercise(mutate,options={}){
 const calls=[],logs=[];
 const exit=await run(options.args??['--run'],{clock,write:x=>logs.push(x),request:async(u,o)=>{
  calls.push({u,o});const result=await fixture(u,o),envelope=await result.json();
  return mutate?mutate(envelope,calls.length,o):reply(envelope);
 }});
 assert.ok(logs.every(s=>!s.includes('synthetic_fixture_token')&&!s.includes('DO_NOT_PRINT')));
 return {calls,logs,exit};
}
test('default actual CLI runs offline and says done=false',()=>{
 const out=execFileSync(process.execPath,[fileURLToPath(new URL('./demo.mjs',import.meta.url))],{encoding:'utf8'});
 assert.match(out,/Offline fixture.*PASS_WITH_UNVERIFIED; done=false/);
});
test('default ignores provided network transport',async()=>{
 const r=await exercise(null,{args:[]});assert.equal(r.exit,0);assert.equal(r.calls.length,0);
 assert.match(r.logs[0],/Offline fixture/);
});
test('explicit run uses exact method, start/finish and no credentials or payment',async()=>{
 const r=await exercise();assert.equal(r.exit,0);assert.equal(r.calls.length,2);
 const [start,finish]=r.calls.map(c=>JSON.parse(c.o.body));
 for(const c of r.calls){assert.equal(c.u,url);assert.equal(c.o.redirect,'error');assert.equal(c.o.credentials,'omit');assert.equal(c.o.cache,'no-store');assert.deepEqual(c.o.headers,{'Content-Type':'application/json',Accept:'application/json, text/event-stream'});}
 assert.equal(start.params.name,'verify_start_task');assert.equal(finish.params.name,'verify_finish_task');
 assert.equal(start.params.arguments.version,'accountability/1');assert.equal(finish.params.arguments.version,'accountability/1');
 assert.equal(finish.params.arguments.task_token,'synthetic_fixture_token.'+'a'.repeat(64));assert.match(r.logs[0],/done=false.*signature not independently checked/);
 assert.deepEqual(finish.params.arguments.claims.map(({evidence_type,evidence,...c})=>c),start.params.arguments.planned_claims);
});
test('invalid options make zero calls',async()=>{const r=await exercise(null,{args:['--unknown']});assert.equal(r.exit,2);assert.equal(r.calls.length,0)});
for(const [name,change,expectedCalls] of [
 ['missing token',(e)=>{delete e.result.structuredContent.task_token},1],
 ['invalid token',(e)=>{e.result.structuredContent.task_token='DO_NOT_PRINT'},1],
 ['newline token',(e)=>{e.result.structuredContent.task_token+='\n'},1],
 ['expired token',(e)=>{e.result.structuredContent.expires_at_utc='2020-01-01T00:00:00Z'},1],
 ['wrong start version',(e)=>{e.result.structuredContent.version='accountability/99'},1],
 ['wrong planned scope',(e)=>{e.result.structuredContent.contract.planned_claims.reverse()},1],
 ['missing planned claim',(e)=>{e.result.structuredContent.contract.planned_claims.pop()},1],
 ['nonhex token suffix',(e)=>{e.result.structuredContent.task_token='synthetic_fixture_token.'+'x'.repeat(64)},1],
 ['missing receipt signature',(e)=>{delete e.result.structuredContent.receipt.signature},2],
 ['wrong signature algorithm',(e)=>{e.result.structuredContent.receipt.signature.algorithm='other'},2],
 ['wrong signature encoding',(e)=>{e.result.structuredContent.receipt.signature.value='A'.repeat(85)+'B'},2],
 ['wrong receipt schema',(e)=>{e.result.structuredContent.receipt.schema='verify-accountability/2'},2],
 ['missing receipt ID',(e)=>{delete e.result.structuredContent.receipt.receipt_id},2],
 ['wrong receipt ID',(e)=>{e.result.structuredContent.receipt.receipt_id='vls_'+'a'.repeat(32)},2],
 ['wrong digest',(e)=>{e.result.structuredContent.receipt.receipt_sha256='z'.repeat(64)},2],
 ['stale receipt timestamp',(e)=>{e.result.structuredContent.receipt.checked_at_utc='2020-01-01T00:00:00.000Z'},2],
 ['future receipt timestamp',(e)=>{e.result.structuredContent.receipt.checked_at_utc='2030-01-01T00:00:00.000Z'},2],
 ['wrong truth summary',(e)=>{e.result.structuredContent.receipt.truth_summary.pop()},2],
 ['wrong plan count',(e)=>{e.result.structuredContent.receipt.planned_count=1},2],
 ['wrong row status',(e)=>{e.result.structuredContent.receipt.rows[0].status='VERIFIED'},2],
 ['wrong row evidence',(e)=>{e.result.structuredContent.receipt.rows[1].evidence_type='public_url'},2],
 ['wrong counts',(e)=>{e.result.structuredContent.receipt.counts.self_reported_evidence=2},2],
 ['wrong done',(e)=>{e.result.structuredContent.receipt.done=true},2],
 ['wrong verdict',(e)=>{e.result.structuredContent.receipt.verdict='PASS'},2],
 ['unexpected public share',(e)=>{e.result.structuredContent.proof_url='DO_NOT_PRINT'},2],
 ['mismatched JSON RPC id',(e)=>{e.id=99},1],
 ['tool error',(e)=>{e.result.isError=true},1],
])test(name+' fails closed and does not print token',async()=>{
 const r=await exercise((e,n)=>{if(n===expectedCalls)change(e);return reply(e)});
 assert.equal(r.exit,1);assert.equal(r.calls.length,expectedCalls);assert.match(r.logs[0],/Could not check/);
});
for(const status of [402,429])for(const at of [1,2])test('HTTP '+status+' at '+at+' stops without retry',async()=>{
 const r=await exercise((e,n)=>reply(e,n===at?status:200));assert.equal(r.exit,1);assert.equal(r.calls.length,at);
});
for(const [name,mutate] of [
 ['wrong origin', e=>reply(e,200,'https://example.com/')],
 ['wrong type',e=>reply(e,200,url,'text/html')],
 ['oversize',e=>reply(' '.repeat(65537))],
 ['duplicate JSON',e=>reply(JSON.stringify(e).replace('"id":1','"id":1,"id":1'))],
 ['thrown secret',()=>{throw Error('DO_NOT_PRINT')}]
])test(name+' rejected',async()=>{const r=await exercise(mutate);assert.equal(r.exit,1);assert.equal(r.calls.length,1)});
