import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('./code-step.txt',import.meta.url),'utf8');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const NOW=Date.UTC(2026,11,25,12,0,5);
class Clock extends Date{static now(){return NOW}}
const endpoint='https://api.creatordeskai.com/v1/verify-live-state';
const id='vls_'+'0'.repeat(32);
const payload=()=>({receipt_id:id,receipt_url:'https://creatordeskai.com/verify/'+id,phase:'final',target_url:'https://example.com/',verdict:'PASS',resolved_status:200,drift_detected:null,checked_at_utc:new Date(NOW-1000).toISOString(),check_results:[{index:0,type:'url_status',status:'PASS'},{index:1,type:'output_contains',status:'PASS'}]});
function response(obj=payload(),options={}){
 const text=options.raw!==undefined?options.raw:JSON.stringify(obj);
 const bytes=Buffer.isBuffer(text)?text:Buffer.from(text);
 const body=options.stream==='node'?(async function*(){yield bytes.subarray(0,5);yield bytes.subarray(5)})():new ReadableStream({start(c){c.enqueue(bytes.subarray(0,5));c.enqueue(bytes.subarray(5));c.close()}});
 return {url:options.url??endpoint,status:options.status??200,redirected:options.redirected??false,headers:{get(name){return name==='content-type'?(options.media??'application/json; charset=utf-8'):name==='content-length'?(options.length??null):null}},body:options.noStream?null:body}
}
async function run(reply,code=source){
 const calls=[];
 const out=await AsyncFunction('fetch','Date',code)(async(url,opts)=>{
  calls.push([url,opts]);if(reply instanceof Error)throw reply;
  return reply;
 },Clock);
 return {out,calls}
}
const blocked=(r,code)=>assert.rejects(run(r,code),/^Error: HALT_AND_RECHECK:/);
test('fresh provider PASS only produces scalar human review and one exact anonymous REST POST',async()=>{
 const {out,calls}=await run(response());
 assert.equal(out.verdict,'PASS');assert.equal(out.ready_for_human_review,true);assert.equal(out.action_performed,false);assert.equal(out.check_count,2);assert.equal(out.receipt_id,id);
 assert.equal(calls.length,1);assert.equal(calls[0][0],endpoint);assert.equal(calls[0][1].method,'POST');assert.equal(calls[0][1].redirect,'error');assert.equal(calls[0][1].credentials,'omit');assert.equal(calls[0][1].cache,'no-store');assert.deepEqual(calls[0][1].headers,{'Accept':'application/json','Content-Type':'application/json'});
 assert.deepEqual(JSON.parse(calls[0][1].body),{target_url:'https://example.com/',phase:'final',checks:[{type:'url_status',expected:200},{type:'output_contains',expected:'Example Domain'}]});
});
test('Node fetch async iterable bounded stream accepted, no unbounded text fallback',async()=>{
 assert.equal((await run(response(payload(),{stream:'node'}))).out.verdict,'PASS');
 await blocked(response(payload(),{noStream:true}));
});
test('invalid URL or private words block before fetch',async()=>{
 for(const url of ['http://example.com/','https://127.0.0.1/','https://intranet.local/','https://user:pass@example.com/','https://example.com/?token=x','https://example.com/#x','https://example.com:8443/','https://[::1]/']){
  let called=0;await assert.rejects(AsyncFunction('fetch','Date',source.replace('https://example.com/',url))(()=>{called++},Clock),/HALT_AND_RECHECK/);assert.equal(called,0)
 }
 for(const words of ['secret token','person@example.test','555-555-0100','https://example.com/','']){
  let called=0;await assert.rejects(AsyncFunction('fetch','Date',source.replace('Example Domain',words))(()=>{called++},Clock),/HALT_AND_RECHECK/);assert.equal(called,0)
 }
});
test('valid FAIL stops as thrown error, no output',async()=>{
 const p=payload();p.verdict='FAIL';p.check_results[1].status='FAIL';await assert.rejects(run(response(p)),/^Error: FAIL:/);
});
test('HALT or inaccessible observed status stops',async()=>{
 const p=payload();p.verdict='HALT_AND_RECHECK';p.resolved_status=null;p.check_results.forEach(r=>r.status='UNOBSERVED');await blocked(response(p))
});
test('payment required stops without payment and rate limit stops',async()=>{
 await assert.rejects(run(response(payload(),{status:402})),/No payment was attempted/);
 await assert.rejects(run(response(payload(),{status:429})),/Stop without retry/);
 for(const status of [301,401,403,404,500,503])await blocked(response(payload(),{status}));
});
test('network error, redirects and wrong endpoint block',async()=>{
 await blocked(Error('synthetic timeout'));await blocked(response(payload(),{redirected:true}));await blocked(response(payload(),{url:'https://other.example.com/'}));
});
test('wrong media, bad JSON, root array, duplicate nested escaped key, invalid UTF8 block',async()=>{
 await blocked(response(payload(),{media:'text/html'}));
 for(const raw of ['malformed','[]',JSON.stringify([payload()]),'{"verdict":"PASS","verdict":"FAIL"}',JSON.stringify(payload()).replace('"status":"PASS"','"status":"FAIL","st\\u0061tus":"PASS"'),Buffer.from([255,254,1])])await blocked(response(payload(),{raw}));
});
test('declared and streamed body size limit, malformed length and excessive nesting block',async()=>{
 await blocked(response(payload(),{length:'65537'}));await blocked(response(payload(),{length:'invalid'}));await blocked(response(payload(),{raw:' '.repeat(65537),stream:'node'}));await blocked(response(payload(),{raw:'['.repeat(65)+']'.repeat(65)}));
});
test('target, phase, proof reference, drift and row shape checked exactly',async()=>{
 for(const change of [{target_url:'https://other.example.com/'},{phase:'baseline'},{receipt_id:'bad'},{receipt_url:'https://evil.example/'},{drift_detected:true},{drift_detected:undefined},{check_results:[]},{verdict:'UNKNOWN'}])await blocked(response({...payload(),...change}));
 let p=payload();p.check_results[1].index=0;await blocked(response(p));
 p=payload();p.check_results[1].type='regex_matches';await blocked(response(p));
});
test('old, future, invalid observations and aggregate contradictions block',async()=>{
 for(const time of ['bad',new Date(NOW-180000).toISOString(),new Date(NOW+6000).toISOString(),new Date(NOW-6000).toISOString()])await blocked(response({...payload(),checked_at_utc:time}));
 for(const status of ['FAIL','UNOBSERVED']){const p=payload();p.check_results[1].status=status;await blocked(response(p))}
 await blocked(response({...payload(),resolved_status:404}));
});
test('single failed fetch never retries; no payment/secret/persistence modules',async()=>{
 let count=0;await assert.rejects(AsyncFunction('fetch','Date',source)(async()=>{count++;throw Error('failed')},Clock),/HALT_AND_RECHECK/);
 assert.equal(count,1);assert.doesNotMatch(source,/StoreClient|\$input|inputData\.|console\.log|require\(|\/x402\/|api[_-]key\s*=/i);
});
