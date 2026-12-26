import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {evaluate,request} from './validate-public-check.mjs';
const fixture=JSON.parse(await readFile(new URL('./fixture-response.json',import.meta.url),'utf8'));
const now=Date.UTC(2026,11,25,12,0,5);
const start=new Date(now-3000).toISOString();
const base={target:'https://example.com/',words:'Example Domain',started_at_utc:start,statusCode:200,contentType:'application/json; charset=utf-8',body:JSON.stringify(fixture)};
function evaluateFixture(obj){return evaluate({...base,body:JSON.stringify(obj)},now)}
function block(input){const result=evaluate(input,now);assert.equal(result.verdict,'HALT_AND_RECHECK');assert.equal(result.allow_human_review,false);assert.equal(result.action_performed,false)}
test('exact default public POST payload, no credentials or other action',()=>assert.deepEqual(request(base.target,base.words),{target_url:base.target,phase:'final',checks:[{type:'url_status',expected:200},{type:'output_contains',expected:base.words}]}));
test('unsafe URL forms and private words rejected',()=>{
 for(const target of ['http://example.com/','https://127.0.0.1/','https://intranet.local/','https://user:pass@example.com/','https://example.com/?secret=x','https://example.com/#x','https://example.com:8443/','https://[::1]/'])assert.throws(()=>request(target,base.words));
 for(const words of ['secret token','person@example.test','555-555-0100','https://example.com/',''])assert.throws(()=>request(base.target,words));
});
test('fresh same-target summary PASS only qualifies human review',()=>{const result=evaluate(base,now);assert.equal(result.verdict,'PASS');assert.equal(result.allow_human_review,true);assert.equal(result.action_performed,false);assert.equal(result.receipt_id,fixture.receipt_id);assert.match(result.reason,/not independent signature verification/)});
test('valid evidence mismatch FAIL stops',()=>{const p=structuredClone(fixture);p.verdict='FAIL';p.check_results[1].status='FAIL';const result=evaluateFixture(p);assert.equal(result.verdict,'FAIL');assert.equal(result.allow_human_review,false)});
test('HALT and missing evidence stay blocked',()=>{const p=structuredClone(fixture);p.verdict='HALT_AND_RECHECK';p.resolved_status=null;p.check_results.forEach(r=>r.status='UNOBSERVED');assert.equal(evaluateFixture(p).allow_human_review,false);block({...base,body:JSON.stringify(p)})});
test('payment required never success; 429 and all transport errors block',()=>{
 assert.match(evaluate({...base,statusCode:402},now).reason,/No payment was attempted/);
 assert.match(evaluate({...base,statusCode:429},now).reason,/Do not retry automatically/);
 for(const statusCode of [301,402,429,401,403,404,500,503,'200',null])block({...base,statusCode});
 block(null);block({...base,error:'NetworkError'});
});
test('wrong response media type, malformed and root array bodies block',()=>{
 for(const contentType of [null,'text/html','application/xml'])block({...base,contentType});
 for(const body of ['not JSON','[]',JSON.stringify([fixture]),'{"verdict":"PASS","verdict":"FAIL"}','{'+(' '.repeat(65537))+'}',fixture])block({...base,body});
});
test('duplicate nested and escaped members blocked',()=>{const orig=base.body.replace('"status":"PASS"','"status":"FAIL","st\\u0061tus":"PASS"');block({...base,body:orig});block({...base,body:'['.repeat(65)+']'.repeat(65)})});
test('wrong exact target, phase, proof reference, drift or row shape block',()=>{
 for(const change of [{target_url:'https://other.example.com/'},{phase:'baseline'},{receipt_id:'bad'},{receipt_url:'https://bad.example/'},{drift_detected:true},{drift_detected:undefined},{check_results:[]},{verdict:'unknown'}])block({...base,body:JSON.stringify({...fixture,...change})});
 let p=structuredClone(fixture);p.check_results[1].index=0;block({...base,body:JSON.stringify(p)});
 p=structuredClone(fixture);p.check_results[1].type='regex_matches';block({...base,body:JSON.stringify(p)});
});
test('missing/stale/future observations and old or missing run start block',()=>{
 for(const checked_at_utc of ['bad',new Date(now-150000).toISOString(),new Date(now+6000).toISOString(),new Date(now-20000).toISOString()])block({...base,body:JSON.stringify({...fixture,checked_at_utc})});
 for(const started_at_utc of [undefined,'',new Date(now-150000).toISOString(),new Date(now+6000).toISOString()])block({...base,started_at_utc});
});
test('conflicting evidence and reported PASS on non-200 block',()=>{
 for(const status of ['FAIL','UNOBSERVED']){const p=structuredClone(fixture);p.check_results[1].status=status;block({...base,body:JSON.stringify(p)})}
 block({...base,body:JSON.stringify({...fixture,resolved_status:404})});
 let p=structuredClone(fixture);p.verdict='FAIL';p.resolved_status=404;p.check_results[0].status='FAIL';p.check_results[1].status='PASS';block({...base,body:JSON.stringify(p)});
});
test('CLI exit 0 only for matching fresh synthetic input; old fixture or 402 exit 2',()=>{
 const cli=fileURLToPath(new URL('./validate-public-check.mjs',import.meta.url)),current=Date.now();
 const opts=[cli,base.target,base.words,new Date(current-2000).toISOString()];
 const fresh={...fixture,checked_at_utc:new Date(current-1000).toISOString()};
 const good=spawnSync(process.execPath,[...opts,'200',base.contentType],{input:JSON.stringify(fresh),encoding:'utf8'});
 assert.equal(good.status,0);assert.equal(JSON.parse(good.stdout).allow_human_review,true);
 for(const [status,f] of [['402',fresh],['200',{...fixture,checked_at_utc:new Date(current-180000).toISOString()}]]){const bad=spawnSync(process.execPath,[...opts,status,base.contentType],{input:JSON.stringify(f),encoding:'utf8'});assert.equal(bad.status,2);assert.equal(JSON.parse(bad.stdout).allow_human_review,false)}
});
