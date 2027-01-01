import assert from 'node:assert/strict';
import { test } from 'node:test';
import {readFileSync} from 'node:fs';
const collection=JSON.parse(readFileSync(new URL('./verify-public-evidence.postman_collection.json',import.meta.url),'utf8'));
const keys=o=>Object.keys(o).sort();
const target='https://verifylivestate.com/integrations/chatgpt/openapi.json';
const endpoint='https://api.creatordeskai.com/v1/verify-live-state';
test('collection v2.1 static schema subset and no environment or script entries',()=>{
 assert.deepEqual(keys(collection),['auth','info','item']);
 assert.deepEqual(keys(collection.info),['description','name','schema']);
 assert.equal(collection.info.schema,'https://schema.postman.com/json/collection/v2.1.0/collection.json');
 assert.equal(typeof collection.info.name,'string');
 assert.equal(typeof collection.info.description,'string');
 assert.deepEqual(collection.auth,{type:'noauth'});
 assert.equal(collection.item.length,2);
});
for (const [index,expected] of ['1.0.0','0.0.0-negative-test'].entries()) {
 test('request '+index+' exact anonymous public REST contract',()=>{
 const item=collection.item[index];
 assert.deepEqual(keys(item),['name','request','response']);
 assert.deepEqual(item.response,[]);
 const req=item.request;
 assert.deepEqual(keys(req),['auth','body','description','header','method','url']);
 assert.equal(req.method,'POST');
 assert.deepEqual(req.auth,{type:'noauth'});
 assert.deepEqual(req.header,[{key:'Content-Type',value:'application/json',type:'text'}]);
 assert.deepEqual(req.url,{raw:endpoint,protocol:'https',host:['api','creatordeskai','com'],path:['v1','verify-live-state']});
 assert.deepEqual(keys(req.body),['mode','options','raw']);
 assert.equal(req.body.mode,'raw');
 assert.deepEqual(req.body.options,{raw:{language:'json'}});
 assert.deepEqual(JSON.parse(req.body.raw),{target_url:target,phase:'final',checks:[{type:'url_status',expected:200},{type:'json_path_equals',target:'/info/version',expected}]});
 assert.doesNotMatch(req.body.raw,/\{\{|Authorization|Bearer |api[_-]?key|password|secret|payment/i);
 });
}
test('only literal sample names and safe manual descriptions',()=>{
 assert.equal(collection.item[0].name,'Positive public JSON string');
 assert.equal(collection.item[1].name,'Negative public JSON string');
 assert.match(collection.info.description,/Manually send one request at a time/);
 assert.match(collection.info.description,/No private data, keys, tokens/);
 assert.doesNotMatch(JSON.stringify(collection),/\{\{|sk_live_|sk_test_|eyJ[A-Za-z0-9_-]{20,}/);
});
