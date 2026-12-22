import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {prepareWorkflow} from '../workflow.mjs';

const original = '1. Quote the published repair rule.\n2. State whether the free demo requires an account.';
const rules = ['quote','accountRequired'];
const good = {quote:'Do not call work done until independent evidence meets the declared checks.', accountRequired:false};
const wrong = {...good, accountRequired:true};
const url = 'https://creatordeskai.com/repair-loop/product.json';
const halt = 'HALT_AND_RECHECK';

// Exercise the real live-mode code path entirely with synthetic HTTP responses.
// No test has permission to contact a remote server.
function mock(t, edit=()=>{}) {
  let clock = 1700000000000;
  const calls = [];
  t.mock.method(Date,'now',()=>clock);
  t.mock.method(globalThis,'fetch',async (target,init)=>{
    calls.push({target,init});
    clock+=10;
    const id='vls_'+String(calls.length).padStart(32,'0');
    const data=target===url ? {name:'Agent Repair Loop',provider:'Creator Desk AI',rule:good.quote,free:{account_required:false}} :
      {target_url:url, phase:'final', receipt_id:id, receipt_url:'https://creatordeskai.com/verify/'+id,
       verdict:'PASS',reason:'All conditions satisfied.',checked_at_utc:new Date(clock).toISOString(),
       resolved_status:200,canonical_sha256:null,drift_detected:null,
       check_results:['output_contains','json_path_equals'].map((type,index)=>({index,type,status:'PASS',reason:'Condition satisfied.'}))};
    const status=edit(data,calls.length) ?? 200;
    const response=Response.json(data,{status});
    Object.defineProperty(response,'url',{value:target});
    return response;
  });
  return calls;
}
function start(mode='live') {
  const w=prepareWorkflow(original,rules,mode);
  assert.equal(w.start(w.preview).status,'READY_FOR_CHECKPOINT');
  return w;
}

test('missing line, changed rule or unfrozen copy cannot start reads',async t=>{
  const calls=mock(t);
  assert.throws(()=>prepareWorkflow(original+'\n3. Send the release note.',rules,'live'));
  assert.throws(()=>prepareWorkflow(original,['quote','quote'],'live'));
  assert.throws(()=>prepareWorkflow(original+' and email me.',rules,'live'));
  assert.throws(()=>prepareWorkflow(original,['quote'],'live'));
  const w=prepareWorkflow(original,rules,'live');
  assert.throws(()=>w.preview.items[1].expected=true);
  assert.equal(w.start({...w.preview}).done,false);
  assert.equal((await w.checkpoint(good)).status,halt);
  assert.equal((await w.finish(good)).status,halt);
  assert.equal(calls.length,0);
});

test('fixture match never releases a real draft',async t=>{
  const calls=mock(t);
  const w=start('fixture');
  assert.equal((await w.checkpoint(good)).done,false);
  const r=await w.finish(good);
  assert.equal(r.status,'FIXTURE_MATCH');
  assert.equal(r.done,false);
  assert.equal(r.draft,undefined);
  assert.equal(calls.length,0);
});

test('mock HTTP only: correction requires fresh reads and final binds only the checked draft',async t=>{
  const calls=mock(t);
  const w=start();
  const first=await w.checkpoint(wrong);
  assert.equal(first.rows[1].delivery,'mismatch');
  assert.equal(first.done,false);
  assert.equal((await w.finish(good)).status,halt);
  assert.equal(calls.length,2);
  assert.equal((await w.checkpoint(good)).status,'READY_FOR_FINAL_REVIEW');
  const candidate={...good};
  const result=w.finish(candidate);
  candidate.accountRequired=true;
  const r=await result;
  assert.equal(r.done,true);
  assert.deepEqual(r.draft,good);
  assert.throws(()=>r.draft.quote='different');
  assert.equal(r.during.length,2);
  assert.equal(r.during[0].rows[1].delivery,'mismatch');
  assert.equal((await w.finish({})).done,false);
  assert.equal((await w.finish(good)).done,false);
  assert.equal(calls.length,6);
  for(const [i,{target,init}] of calls.entries()){
    assert.equal(init.redirect,'error');
    assert.equal(init.credentials,'omit');
    if(i%2===0){
      assert.equal(target,url); assert.equal(init.body,undefined);
    }else{
      assert.equal(target,'https://api.creatordeskai.com/v1/verify-live-state');
      assert.deepEqual(init.headers,{'Content-Type':'application/json'});
      assert.deepEqual(JSON.parse(init.body),{target_url:url,phase:'final',checks:[
        {type:'output_contains',expected:good.quote},
        {type:'json_path_equals',target:'/free/account_required',expected:false}
      ]});
    }
  }
});

test('source match cannot supply a missing final answer',async t=>{
  mock(t);
  const w=start();await w.checkpoint(good);
  const r=await w.finish({quote:good.quote});
  assert.equal(r.rows[1].evidence,'PASS');
  assert.equal(r.rows[1].delivery,'missing');
  assert.equal(r.done,false);
});

test('unsupported email is visible in final review, even with a send claim',async t=>{
  const calls=mock(t);
  const w=prepareWorkflow(original+'\n3. Send the release note.',[...rules,'email'],'live');
  w.start(w.preview);
  assert.equal((await w.checkpoint(good)).status,'REVIEW_ONLY_UNSUPPORTED');
  const r=await w.finish({...good,email:'sent'});
  assert.equal(r.done,false);
  assert.equal(r.rows[2].evidence,halt);
  assert.equal(r.rows[2].delivery,'unsupported');
  assert.equal(calls.length,4);
});

test('worker-supplied verdict or receipt never counts',async t=>{
  const calls=mock(t);
  const w=start();
  assert.equal((await w.checkpoint({...good,receipt_id:'claimed',done:true})).status,halt);
  assert.equal(calls.length,0);
});

test('pause after three incorrect drafts',async t=>{
  const calls=mock(t),w=start();
  for(let i=0;i<3;i++) assert.equal((await w.checkpoint(wrong)).status,'FAIL');
  assert.equal((await w.checkpoint(good)).status,halt);
  assert.equal(calls.length,6);
});
for(const [label,edit] of Object.entries({
  stale:p=>{p.checked_at_utc='2020-01-01T00:00:00.000Z';},
  future:p=>{p.checked_at_utc='2099-01-01T00:00:00.000Z';},
  phase:p=>{p.phase='baseline';},
  target:p=>{p.target_url+='other';},
  order:p=>{p.check_results.reverse();},
  type:p=>{p.check_results[0].type='url_status';},
  missing:p=>{p.check_results.pop();},
  contradiction:p=>{p.check_results[0].status='FAIL';},
  reference:p=>{p.receipt_id='vls_'+'2'.padStart(32,'0');p.receipt_url='https://creatordeskai.com/verify/'+p.receipt_id;},
  quota:()=>429, payment:()=>402, unavailable:()=>{throw Error('offline');}
})){
  test('mock final '+label+' cannot use interim proof',async t=>{
    const calls=mock(t,(data,n)=>n===4?edit(data):undefined);
    const w=start();await w.checkpoint(good);
    const r=await w.finish(good);
    assert.equal(r.done,false);
    assert(r.rows.every(x=>x.evidence===halt));
    assert.equal(calls.length,4);
  });
}
test('a typed string cannot substitute for Boolean false',async t=>{
  mock(t,(data,n)=>{if(n===3)data.free.account_required='false';});
  const w=start();await w.checkpoint(good);
  const r=await w.finish(good);
  assert.equal(r.rows[1].evidence,halt);
  assert.equal(r.done,false);
});
test('source changed after checkpoint but receipt still passes',async t=>{
  mock(t,(data,n)=>{if(n===3)data.rule='Changed.';});
  const w=start();await w.checkpoint(good);
  const r=await w.finish(good);
  assert.equal(r.rows[0].evidence,halt);
  assert.equal(r.done,false);
});
test('existing bin exercises opt-in fixture and prevents a real release',()=>{
  const p=spawnSync(process.execPath,[fileURLToPath(new URL('../index.mjs',import.meta.url)),'workflow',original],
    {input:'APPROVE\nduring '+JSON.stringify(good)+'\nafter '+JSON.stringify(good)+'\n',encoding:'utf8'});
  assert.equal(p.status,1,p.stderr);
  const report=JSON.parse(p.stdout.trim().split('\n').at(-1));
  assert.equal(report.status,'FIXTURE_MATCH');assert.equal(report.done,false);
});

test('fresh source and Verify agree the approved setting changed',async t=>{
  mock(t,(data,n)=>{
    if(n===3) data.free.account_required=true;
    if(n===4) data.verdict=data.check_results[1].status='FAIL';
  });
  const w=start();
  await w.checkpoint(good);
  const r=await w.finish(good);
  assert.equal(r.rows[1].evidence,'FAIL');
  assert.equal(r.status,'FAIL');
  assert.equal(r.done,false);
});

test('live mode requires separate operator approval before any reads',()=>{
  const p=spawnSync(process.execPath,[fileURLToPath(new URL('../index.mjs',import.meta.url)),'workflow',original,'--live-free'],
    {input:'APPROVE\n',encoding:'utf8'});
  assert.equal(p.status,2,p.stderr);
  assert.match(p.stdout,/APPROVE FREE/);
});
