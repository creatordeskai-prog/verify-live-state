import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const flow=JSON.parse(await readFile(new URL('../examples/n8n/verify-live-url-before-client-email.json',import.meta.url),'utf8'));
const get=name=>flow.nodes.find(n=>n.name===name);
const chooseSource=get('Choose public check').parameters.jsCode;
const gateSource=get('Stop unless fresh verified PASS').parameters.jsCode;
const NOW=Date.UTC(2026,11,25,12,0,5);
class Clock extends Date {static now(){return NOW}}
const choose=source=>Function('Date',source||chooseSource)(Clock)[0].json;
const selected=choose();
const chooseAt={...selected,started_at_ms:NOW-3000};
const id='vls_'+'0'.repeat(32);
const payload=()=>({receipt_id:id,receipt_url:'https://creatordeskai.com/verify/'+id,phase:'final',target_url:'https://example.com/',verdict:'PASS',resolved_status:200,drift_detected:null,checked_at_utc:new Date(NOW-1000).toISOString(),check_results:[{index:0,type:'url_status',status:'PASS',reason:'Condition satisfied.'},{index:1,type:'output_contains',status:'PASS',reason:'Condition satisfied.'}]});
const wrapper=(obj=payload())=>({statusCode:200,headers:{'content-type':'application/json; charset=utf-8'},body:JSON.stringify(obj)});
function run(rows=[wrapper()],chosen=chooseAt){return Function('$input','$','Date',gateSource)({all:()=>rows.map(json=>({json}))},name=>{assert.equal(name,'Choose public check');return {first:()=>({json:chosen})}},Clock)}
const halt=(rows,chosen)=>assert.throws(()=>run(rows,chosen),/^Error: HALT_AND_RECHECK:/);
test('importable manual JSON unchanged public file location, one linear PASS-only path',()=>{
 assert.equal(flow.active,false);assert.deepEqual(flow.pinData,{});assert.equal(flow.settings.saveManualExecutions,false);assert.equal(flow.settings.saveDataSuccessExecution,'none');assert.equal(flow.settings.saveDataErrorExecution,'none');
 assert.deepEqual(flow.nodes.map(n=>n.type),['n8n-nodes-base.stickyNote','n8n-nodes-base.manualTrigger','n8n-nodes-base.code','n8n-nodes-base.httpRequest','n8n-nodes-base.code','n8n-nodes-base.noOp']);
 const chain=flow.nodes.slice(1).map(n=>n.name);for(let i=0;i<chain.length-1;i++)assert.deepEqual(flow.connections[chain[i]].main,[[{node:chain[i+1],type:'main',index:0}]]);
 assert.equal(flow.connections[chain.at(-1)],undefined);assert.ok(flow.nodes.every(n=>!n.credentials));assert.equal(get('Stop unless fresh verified PASS').onError,'stopWorkflow');assert.equal(get('Stop unless fresh verified PASS').retryOnFail,false);
});
test('only HTTPS REST endpoint, literal method, no credentials/payment/redirect/retry',()=>{
 const h=get('Check the public page');
 assert.equal(h.parameters.url,'https://api.creatordeskai.com/v1/verify-live-state');assert.equal(h.parameters.method,'POST');assert.equal(h.parameters.authentication,'none');assert.equal(h.parameters.jsonBody,'={{ JSON.stringify($json.request) }}');
 assert.deepEqual(h.parameters.headerParameters.parameters,[{name:'Accept',value:'application/json'},{name:'Content-Type',value:'application/json'}]);
 assert.equal(h.parameters.options.redirect.redirect.followRedirects,false);assert.equal(h.parameters.options.response.response.neverError,true);assert.equal(h.parameters.options.response.response.fullResponse,true);assert.equal(h.parameters.options.response.response.responseFormat,'text');assert.equal(h.retryOnFail,false);
});
test('operator selects fixed public example; canonical exact REST body',()=>{
 assert.deepEqual(selected,{started_at_ms:NOW,request:{target_url:'https://example.com/',phase:'final',checks:[{type:'url_status',expected:200},{type:'output_contains',expected:'Example Domain'}]}});
});
test('invalid URL forms and private-like phrases blocked before request',()=>{
 for(const url of ['http://example.com/','https://example.com/?token=x','https://u:p@example.com/','https://127.0.0.1/','https://intranet.local/','https://example.com/#x','https://example.com:8443/','https://[::1]/']){
  assert.throws(()=>choose(chooseSource.replace('https://example.com/',url)),/HALT_AND_RECHECK/);
 }
 for(const words of ['password 123','person@example.test','555-555-0100','https://example.com/','']){
  assert.throws(()=>choose(chooseSource.replace('Example Domain',words)),/HALT_AND_RECHECK/);
 }
});
test('fresh exact PASS produces one human-review item and no action',()=>{
 const out=run();assert.equal(out.length,1);assert.equal(out[0].json.verdict,'PASS');assert.equal(out[0].json.ready_for_human_review,true);assert.equal(out[0].json.action_performed,false);assert.equal(out[0].json.receipt_id,id);assert.match(out[0].json.note,/does not independently verify/);
});
test('valid mismatch FAIL stops, no onward output',()=>{
 const p=payload();p.verdict='FAIL';p.check_results[1].status='FAIL';assert.throws(()=>run([wrapper(p)]),/^Error: FAIL:/);
});
test('valid HALT and incomplete status stops',()=>{
 const p=payload();p.verdict='HALT_AND_RECHECK';p.resolved_status=null;p.check_results.forEach(r=>r.status='UNOBSERVED');halt([wrapper(p)]);
});
test('HTTP 402/429 never continuation, no payment attempted',()=>{
 assert.throws(()=>run([{...wrapper(),statusCode:402}]),/No payment was attempted/);
 assert.throws(()=>run([{...wrapper(),statusCode:429}]),/quota or rate limit/);
 for(const statusCode of [301,401,403,404,500,503,'200'])halt([{...wrapper(),statusCode}]);
});
test('transport error and no/surplus items stop',()=>{
 halt([{error:{message:'synthetic network error'}}]);halt([]);halt([wrapper(),wrapper()]);
});
test('malformed, oversized, duplicate JSON and wrong content type fail closed',()=>{
 for(const body of ['not JSON','[]','{"verdict":"FAIL","verdict":"PASS"}','{'+(' '.repeat(65537))+'}',payload()])halt([{...wrapper(),body}]);
 halt([{...wrapper(),headers:{'content-type':'text/html'}}]);halt([{...wrapper(),headers:{}}]);
});
test('target, phase, receipt, metadata and check shape must match',()=>{
 for(const change of [{target_url:'https://other.example.com/'},{phase:'baseline'},{receipt_id:'bad'},{receipt_url:'https://evil.example/'},{checked_at_utc:'bad'},{drift_detected:true},{check_results:[]},{verdict:'UNKNOWN'}])halt([wrapper({...payload(),...change})]);
 const p=payload();p.check_results[1].index=0;halt([wrapper(p)]);
 const t=payload();t.check_results[1].type='regex_matches';halt([wrapper(t)]);
});
test('old or future provider result, old start and missing plan stop',()=>{
 for(const t of [NOW-180000,NOW+6000,NOW-20000])halt([wrapper({...payload(),checked_at_utc:new Date(t).toISOString()})]);
 halt([wrapper()],{...chooseAt,started_at_ms:NOW-180000});
 halt([wrapper()],{...chooseAt,request:null});
});
test('conflicting PASS rows or non-200 observed state stop',()=>{
 for(const status of ['FAIL','UNOBSERVED']){const p=payload();p.check_results[1].status=status;halt([wrapper(p)])}
 halt([wrapper({...payload(),resolved_status:404})]);
 const p=payload();p.verdict='FAIL';p.resolved_status=404;p.check_results[0].status='FAIL';p.check_results[1].status='PASS';halt([wrapper(p)]);
});
