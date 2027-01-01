import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import action from '../pipedream/check-public-evidence.mjs';
const require = createRequire(import.meta.url);
const { VerifyLiveState } = require('../n8n/dist/nodes/VerifyLiveState/VerifyLiveState.node.js');
const contract = require('../n8n/dist/nodes/VerifyLiveState/contract.js');
const url='https://example.com/';
const endpoint='https://api.creatordeskai.com/v1/verify-live-state';
const id='vls_'+'0'.repeat(32);
function receipt(verdict, type='output_contains', status=verdict==='PASS'?'PASS':verdict==='FAIL'?'FAIL':'UNOBSERVED') { return {receipt_id:id, receipt_url:'https://creatordeskai.com/verify/'+id, checked_at_utc:'2027-01-01T00:00:00Z', target_url:url, phase:'final', verdict, reason:'Synthetic test fixture', check_results:[{index:0,type,status,reason:'Synthetic test fixture'}]}; }
function n8n(params, transport) {const node=new VerifyLiveState();return node.execute.call({getInputData:()=>[{}],getNodeParameter:k=>k==='operation'?params.mode:params[k],getNode:()=>({name:'Verify',type:'test',typeVersion:1,position:[0,0],parameters:{}}),helpers:{httpRequest:transport}});}
function pipe(params, transport) {const prev=global.fetch;global.fetch=transport;return Promise.resolve().then(()=>action.run.call(params,{$:{export(){}}})).finally(()=>global.fetch=prev);}
const params={url,mode:'text',expected:'Example Domain'};
for(const verdict of ['PASS','FAIL','HALT_AND_RECHECK']) {
  test('n8n '+verdict,async()=>{let calls=0;const [out]=await n8n(params,async opts=>{calls++;assert.equal(opts.url,endpoint);assert.equal(opts.method,'POST');assert.equal(opts.disableFollowRedirect,true);assert.equal(opts.timeout,12000);assert.equal(opts.returnFullResponse,true);assert.deepEqual(opts.body,{target_url:url,phase:'final',checks:[{type:'output_contains',expected:'Example Domain'}]});assert.equal(opts.headers.Authorization,undefined);return {statusCode:200,body:receipt(verdict)};});assert.equal(calls,1);assert.equal(out[0].json.verdict,verdict);});
  test('Pipedream '+verdict,async()=>{let calls=0;const out=await pipe(params,async (u,opts)=>{calls++;assert.equal(u,endpoint);assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,undefined);assert.deepEqual(JSON.parse(opts.body),{target_url:url,phase:'final',checks:[{type:'output_contains',expected:'Example Domain'}]});return {status:200,json:async()=>receipt(verdict)};});assert.equal(calls,1);assert.equal(out.verdict,verdict);});
}
for(const status of [301,400,401,402,429,500,503]) {
  test('n8n no confirmation HTTP '+status,async()=>{let calls=0;await assert.rejects(n8n(params,async()=>{calls++;return {statusCode:status,body:receipt('PASS')}}));assert.equal(calls,1);});
  test('Pipedream no confirmation HTTP '+status,async()=>{let calls=0;await assert.rejects(pipe(params,async()=>{calls++;return {status,json:async()=>receipt('PASS')}}));assert.equal(calls,1);});
}
for(const bad of [{...receipt('PASS'),target_url:'https://other.com/'},{...receipt('PASS'),phase:'baseline'},receipt('PASS','output_contains','FAIL'),{...receipt('PASS'),receipt_url:'https://bad.com/'},{...receipt('PASS'),check_results:[]},null]){
  test('both reject malformed response',async()=>{await assert.rejects(n8n(params,async()=>({statusCode:200,body:bad})));await assert.rejects(pipe(params,async()=>({status:200,json:async()=>bad})));});
}
test('both halt on network or unreadable JSON',async()=>{await assert.rejects(n8n(params,async()=>{throw Error('offline');}));await assert.rejects(pipe(params,async()=>{throw Error('offline');}));await assert.rejects(pipe(params,async()=>({status:200,json:async()=>{throw Error('bad');}})));});
for(const badUrl of ['http://example.com','https://example.com/?secret=yes','https://example.com/#foo','https://user:pw@example.com','https://127.0.0.1','https://internal.local','https://example.com:444/'])test('reject invalid URL before transport '+badUrl,async()=>{let calls=0;await assert.rejects(n8n({...params,url:badUrl},async()=>{calls++;}));await assert.rejects(pipe({...params,url:badUrl},async()=>{calls++;}));assert.equal(calls,0);});
test('both JSON typed expected and pointer',async()=>{const p={url,mode:'json',pointer:'/release',expected:'true'};let calls=0;const verify=(b)=>{calls++;assert.deepEqual(b.checks,[{type:'json_path_equals',target:'/release',expected:true}]);};await n8n(p,async o=>{verify(o.body);return{statusCode:200,body:receipt('PASS','json_path_equals')};});await pipe(p,async (_,o)=>{verify(JSON.parse(o.body));return{status:200,json:async()=>receipt('PASS','json_path_equals')};});assert.equal(calls,2);});
test('invalid typed JSON values & pointer fail locally',()=>{for(const val of ['null','{}','[]','9007199254740993','1e999','1.000000000000000001','1e3','unquoted'])assert.ok(contract.plan(url,'json',val,'/release') instanceof contract.ContractError);assert.ok(contract.plan(url,'json','true','bad') instanceof contract.ContractError);});
