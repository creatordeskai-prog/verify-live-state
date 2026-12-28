import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {run,ENDPOINT} from '../scripts/action-gate.mjs';

const NOW=Date.parse('2026-12-25T14:30:00.000Z'),clock=()=>NOW,id='vls_'+'a'.repeat(32);
const url='https://api.creatordeskai.com/proof/'+'a'.repeat(900)+'.'+'b'.repeat(86);
const badge=url+'/badge.svg';
const markdown=(v)=>'[![Verified by Creator Desk — '+v+']('+badge+')]('+url+')';
const fixture=(verdict)=>({receipt_id:id,receipt_url:'https://creatordeskai.com/verify/'+id,verdict,reason:({PASS:'All conditions satisfied.',FAIL:'A condition failed.',HALT_AND_RECHECK:'Insufficient evidence.'})[verdict],phase:'final',target_url:'https://example.com/',resolved_status:verdict==='PASS'?200:verdict==='FAIL'?404:null,canonical_sha256:null,drift_detected:null,checked_at_utc:new Date(NOW).toISOString(),check_results:[{index:0,type:'http_healthy',status:verdict==='HALT_AND_RECHECK'?'UNOBSERVED':verdict,reason:({PASS:'Condition satisfied.',FAIL:'Condition not satisfied.',HALT_AND_RECHECK:'Insufficient evidence.'})[verdict]}]});
const fields=(v)=>({proof_url:url,badge_svg_url:badge,badge_markdown:markdown(v==='HALT_AND_RECHECK'?'UNVERIFIED':v)});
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
 assert.equal(r.out.proof_url,url);assert.equal(r.out.badge_markdown,fields(v).badge_markdown);assert.equal(r.lines.length,6);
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
 ['wrong label',p=>p.badge_markdown=markdown('FAIL')],
 ['path traversal',p=>p.proof_url=p.proof_url.replace('/proof/','/proof/../')],
 ['oversize',p=>p.proof_url+='a'.repeat(5000)],
])test('unsafe optional '+name+' cannot expose URL or Markdown',async()=>{const p={...fixture('PASS'),...fields('PASS')};change(p);const r=await trial(p);assert.equal(r.exit,0);assert.equal(r.out.proof_url,'');assert.equal(r.out.badge_markdown,'');assert.equal(r.lines.length,6)});
test('unknown core field remains fail closed even when sharing requested',async()=>{const r=await trial({...fixture('PASS'),...fields('PASS'),unexpected:'bad'});assert.equal(r.exit,1);assert.equal(r.out.proof_url,'')});
test('wrong core aggregate remains fail closed with valid optional fields',async()=>{const r=await trial({...fixture('PASS'),...fields('PASS'),verdict:'FAIL'});assert.equal(r.exit,1);assert.equal(r.out.verdict,'HALT_AND_RECHECK');assert.equal(r.out.proof_url,'')});
