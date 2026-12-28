import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {run,ENDPOINT} from '../scripts/action-gate.mjs';

const NOW=Date.parse('2026-12-25T14:30:00.000Z'),clock=()=>NOW,id='vls_'+'a'.repeat(32);
const fixture=(verdict)=>({receipt_id:id,receipt_url:'https://creatordeskai.com/verify/'+id,verdict,reason:({PASS:'All conditions satisfied.',FAIL:'A condition failed.',HALT_AND_RECHECK:'Insufficient evidence.'})[verdict],phase:'final',target_url:'https://example.com/',resolved_status:verdict==='PASS'?200:verdict==='FAIL'?404:null,canonical_sha256:null,drift_detected:null,checked_at_utc:new Date(NOW).toISOString(),check_results:[{index:0,type:'http_healthy',status:verdict==='HALT_AND_RECHECK'?'UNOBSERVED':verdict,reason:({PASS:'Condition satisfied.',FAIL:'Condition not satisfied.',HALT_AND_RECHECK:'Insufficient evidence.'})[verdict]}]});
const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const fields=(v,alter=p=>p,core=fixture(v))=>{
 const payload=alter({schema:'verify-public-share/1',key_id:'a'.repeat(64),nonce:'b'.repeat(32),receipt_id:core.receipt_id,verdict:v,checked_at_utc:core.checked_at_utc,expires_at_ms:Date.parse(core.checked_at_utc)+7*86400000,rows:core.check_results.map(({type,status})=>({type:['http_healthy','html_content_present','json_valid'].includes(type)?'public':type,status}))});
 const url='https://api.creatordeskai.com/proof/'+Buffer.from(canonical({payload,digest:'c'.repeat(64)})).toString('base64url')+'.'+'b'.repeat(86),badge=url+'/badge.svg';
 return {proof_url:url,badge_svg_url:badge,badge_markdown:'[![Verified by Creator Desk — '+(v==='HALT_AND_RECHECK'?'UNVERIFIED':v)+']('+badge+')]('+url+')'};
};
const trial=async(p,overrides={})=>{
 const dir=mkdtempSync(join(tmpdir(),'vls-share-'));
 try{
  const env={VLS_TARGET_URL:'https://example.com/',VLS_PUBLIC_PROOF:'true',GITHUB_OUTPUT:join(dir,'output'),...overrides};let headers;
  const exit=await run(env,async(_url,o)=>{headers=o.headers;return {status:200,url:ENDPOINT,redirected:false,headers:{get:k=>k==='content-type'?'application/json':null},body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(JSON.stringify(p)));c.close()}})}},clock);
  const lines=readFileSync(env.GITHUB_OUTPUT,'utf8').trimEnd().split('\n');
  return {exit,headers,lines,out:Object.fromEntries(lines.map(l=>{const n=l.indexOf('=');return [l.slice(0,n),l.slice(n+1)]}))};
 } finally {rmSync(dir,{recursive:true,force:true})}
};
for(const v of ['PASS','FAIL','HALT_AND_RECHECK'])test('extended '+v+' exact outputs and unchanged exit',async()=>{
 const r=await trial({...fixture(v),...fields(v)});assert.equal(r.exit,v==='PASS'?0:1);
 assert.equal(r.headers['X-Verify-Public-Proof'],'1');assert.equal(r.out.verdict,v);assert.equal(r.out.receipt_id,id);assert.equal(r.out.receipt_url,'https://creatordeskai.com/verify/'+id);assert.equal(r.out.canonical_sha256,'');
 assert.ok(r.out.proof_url===fields(v).proof_url&&r.out.badge_markdown===fields(v).badge_markdown,'exact fixture output');assert.equal(r.lines.length,6);
});
test('default legacy request/outputs and absence',async()=>{const r=await trial(fixture('PASS'),{VLS_PUBLIC_PROOF:'false'});assert.equal(r.exit,0);assert.equal(r.headers['X-Verify-Public-Proof'],undefined);assert.deepEqual(r.out,{verdict:'PASS',receipt_id:id,receipt_url:'https://creatordeskai.com/verify/'+id,canonical_sha256:'',proof_url:'',badge_markdown:''})});
test('feature off: requested but old response remains valid',async()=>{const r=await trial(fixture('PASS'));assert.equal(r.exit,0);assert.equal(r.out.proof_url,'');assert.equal(r.out.badge_markdown,'')});
test('authenticated old response never requests public',async()=>{const r=await trial(fixture('PASS'),{VLS_API_KEY:'vls_'+'x'.repeat(43)});assert.equal(r.exit,0);assert.equal(r.headers['X-Verify-Public-Proof'],undefined);assert.equal(r.out.proof_url,'')});
test('unsolicited extensions fail closed without opt-in',async()=>{const r=await trial({...fixture('PASS'),...fields('PASS')},{VLS_PUBLIC_PROOF:'false'});assert.equal(r.exit,1);assert.equal(r.out.proof_url,'')});
test('authenticated unsolicited fields fail closed',async()=>{const r=await trial({...fixture('PASS'),...fields('PASS')},{VLS_API_KEY:'vls_'+'x'.repeat(43)});assert.equal(r.exit,1);assert.equal(r.out.proof_url,'')});
for(const [name,change] of [
 ['missing badge',p=>delete p.badge_svg_url],
 ['missing markdown',p=>delete p.badge_markdown],
 ['other origin',p=>p.proof_url=p.proof_url.replace('api.creatordeskai.com','evil.example')],
 ['different badge token',p=>p.badge_svg_url=p.badge_svg_url.replace('.bbb','.ccc')],
 ['markdown injection',p=>p.badge_markdown+='\nreceipt_id=secret'],
 ['URL injection',p=>p.proof_url+='\n'],
 ['query',p=>p.proof_url+='?token=secret'],
 ['wrong label',p=>p.badge_markdown=fields('FAIL').badge_markdown],
 ['path traversal',p=>p.proof_url=p.proof_url.replace('/proof/','/proof/../')],
 ['oversize',p=>p.proof_url+='a'.repeat(5000)],
])test('unsafe optional '+name+' cannot expose URL or Markdown',async()=>{const p={...fixture('PASS'),...fields('PASS')};change(p);const r=await trial(p);assert.equal(r.exit,0);assert.equal(r.out.proof_url,'');assert.equal(r.out.badge_markdown,'');assert.equal(r.lines.length,6)});
test('unknown core field remains fail closed even when sharing requested',async()=>{const r=await trial({...fixture('PASS'),...fields('PASS'),unexpected:'bad'});assert.equal(r.exit,1);assert.equal(r.out.proof_url,'')});
test('wrong core aggregate remains fail closed with valid optional fields',async()=>{const r=await trial({...fixture('PASS'),...fields('PASS'),verdict:'FAIL'});assert.equal(r.exit,1);assert.equal(r.out.verdict,'HALT_AND_RECHECK');assert.equal(r.out.proof_url,'')});

for(const [name,alter] of [
 ['other id',p=>({...p,receipt_id:'vls_'+'f'.repeat(32)})],
 ['other time',p=>({...p,checked_at_utc:'2026-12-25T14:29:59.000Z'})],
 ['other verdict',p=>({...p,verdict:'FAIL'})],
 ['other type',p=>({...p,rows:[{type:'http_healthy',status:'PASS'}]})],
 ['other status',p=>({...p,rows:[{type:'public',status:'FAIL'}]})],
 ['extra row',p=>({...p,rows:[...p.rows,...p.rows]})],
 ['schema mismatch',p=>({...p,schema:'verify-public-share/2'})],
 ['wrong expiry',p=>({...p,expires_at_ms:0})],
 ['extra field',p=>({...p,unexpected:'fixture'})],
])test(name+' withholds only the optional outputs',async()=>{
 const r=await trial({...fixture('PASS'),...fields('PASS',alter)});
 assert.equal(r.exit,0);assert.equal(r.out.verdict,'PASS');assert.equal(r.out.proof_url,'');assert.equal(r.out.badge_markdown,'');
});
test('explicit check retains known type',async()=>{
 const core=fixture('PASS');core.check_results[0].type='url_status';
 const share=fields('PASS',p=>p,core);
 const r=await trial({...core,...share},{VLS_CHECKS_JSON:'[{"type":"url_status","expected":200}]'});
 assert.equal(r.exit,0);assert.ok(r.out.proof_url===share.proof_url,'known type output preserved');
});
