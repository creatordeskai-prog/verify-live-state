// Educational offline fixtures only; does not change the SDK or factory implementation.
// All keys and receipt contents are synthetic and ephemeral.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,sign,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
const doc=readFileSync(new URL('./public-receipt-validation.md',import.meta.url),'utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
const canonical=x=>{
 if(typeof x==='string'&&/[\ud800-\udfff]/u.test(x))throw Error('Invalid scalar');
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(x!==null&&typeof x==='object'){
  if(Object.getPrototypeOf(x)!==Object.prototype)throw Error('Invalid object');
  return '{'+Object.keys(x).sort().map(k=>canonical(k)+':'+canonical(x[k])).join(',')+'}';
 }
 if(x===undefined||typeof x==='number'&&!Number.isFinite(x))throw Error('Invalid JSON');
 return JSON.stringify(x);
};
const domain='creator-desk/verify-live-state/v1\0';
const fixtureKey=generateKeyPairSync('ed25519'),otherKey=generateKeyPairSync('ed25519');
const kid=k=>sha(k.export({format:'der',type:'spki'}));
const jwk=k=>({...k.export({format:'jwk'}),kid:kid(k),use:'sig',alg:'EdDSA'});
const fixturePins={keys:[jwk(fixtureKey.publicKey)]};
const ID='vls_'+'a'.repeat(32),target='https://example.com/';
const when='2026-12-25T12:00:00.000Z';
const payload={
 schema:'verify-live-state/1',receipt_id:ID,receipt_url:'https://creatordeskai.com/verify/'+ID,
 key_id:kid(fixtureKey.publicKey),request_sha256:'b'.repeat(64),target_url:target,phase:'final',
 previous_receipt_id:null,baseline_receipt_id:null,verdict:'PASS',reason:'Synthetic only.',
 checked_at_utc:when,resolved_status:200,latency_ms:1,body_sha256:'c'.repeat(64),
 canonical_sha256:null,drift_detected:null,check_results:[
  {index:0,type:'url_status',status:'PASS',reason:'Synthetic only.'},
  {index:1,type:'output_contains',status:'PASS',reason:'Synthetic only.'}
 ]
};
function signed(p=payload,k=fixtureKey){
 const full={...structuredClone(p),key_id:kid(k.publicKey)};
 const receipt_sha256=sha(canonical(full));
 return {...full,receipt_sha256,signature:{algorithm:'Ed25519',value:sign(null,Buffer.from(domain+receipt_sha256),k.privateKey).toString('base64url')}};
}
// Independent illustrative v1 envelope check, not a released API, parser or helper.
function validSignature(r,pins){
 try{
  const {receipt_sha256,signature,...p}=r;
  if(!pins||!Array.isArray(pins.keys))return false;
  const matches=pins.keys.filter(k=>k.kid===p.key_id&&k.kty==='OKP'&&k.crv==='Ed25519'&&!Object.hasOwn(k,'d'));
  if(matches.length!==1)return false;
  const k=createPublicKey({key:matches[0],format:'jwk'});
  return k.asymmetricKeyType==='ed25519'&&kid(k)===p.key_id&&
    typeof p.receipt_id==='string'&&/^vls_[a-f0-9]{32}$/.test(p.receipt_id)&&
    p.receipt_url==='https://creatordeskai.com/verify/'+p.receipt_id&&p.schema==='verify-live-state/1'&&
    receipt_sha256===sha(canonical(p))&&signature.algorithm==='Ed25519'&&
    Object.keys(signature).length===2&&typeof signature.value==='string'&&/^[A-Za-z0-9_-]{86}$/.test(signature.value)&&
    Buffer.from(signature.value,'base64url').toString('base64url')===signature.value&&
    verify(null,Buffer.from(domain+receipt_sha256),k,Buffer.from(signature.value,'base64url'));
 }catch{return false;}
}
const start=Date.parse(when)-1000,end=Date.parse(when)+1000;
const expected={target,phase:'final',receipt:ID,start,end,types:['url_status','output_contains']};
// This checks visible signed scope only, not hidden expected operands or task completeness.
function scopedPass(r,pins,e=expected){
 if(!validSignature(r,pins))return false;
 const ts=Date.parse(r.checked_at_utc);
 return Number.isFinite(ts)&&new Date(ts).toISOString()===r.checked_at_utc&&
  ts>=e.start&&ts<=e.end&&r.receipt_id===e.receipt&&r.target_url===e.target&&r.phase===e.phase&&
  r.verdict==='PASS'&&r.resolved_status===200&&r.drift_detected===null&&
  Array.isArray(r.check_results)&&r.check_results.length===e.types.length&&
  e.types.every((t,i)=>r.check_results[i]?.index===i&&r.check_results[i].type===t&&r.check_results[i].status==='PASS');
}
test('real Ed25519 signature on synthetic exact v1 payload',()=>{
 const r=signed();assert.equal(validSignature(r,fixturePins),true);assert.equal(scopedPass(r,fixturePins),true);
 assert.match(r.signature.value,/^[A-Za-z0-9_-]{86}$/);
});
test('canonical key order changes neither payload digest nor signature',()=>{
 const r=signed(),reordered=Object.fromEntries(Object.entries(r).reverse());
 assert.equal(validSignature(reordered,fixturePins),true);
 assert.equal(canonical({b:[2,1],a:'x'}),'{"a":"x","b":[2,1]}');
});
test('tampered verdict, target, timestamp, row, commitment and signature all reject',()=>{
 for(const change of [
  r=>{r.verdict='FAIL'},r=>{r.target_url='https://other.example/'},r=>{r.checked_at_utc='2026-12-24T12:00:00.000Z'},
  r=>{r.check_results[1].status='FAIL'},r=>{r.request_sha256='d'.repeat(64)},
  r=>{r.signature.value=(r.signature.value[0]==='A'?'B':'A')+r.signature.value.slice(1)}
 ]){const r=signed();change(r);assert.equal(validSignature(r,fixturePins),false);}
});
test('digest recomputed without trusted signature cannot pass',()=>{
 const r=signed();r.target_url='https://other.example/';
 const {signature,receipt_sha256,...p}=r;r.receipt_sha256=sha(canonical(p));
 assert.equal(validSignature(r,fixturePins),false);
});
test('untrusted, absent, duplicate and substituted keys reject',()=>{
 const r=signed();
 assert.equal(validSignature(r,{keys:[jwk(otherKey.publicKey)]}),false);
 assert.equal(validSignature(r,{keys:[]}),false);
 assert.equal(validSignature(r,{keys:[fixturePins.keys[0],fixturePins.keys[0]]}),false);
 assert.equal(validSignature(r,{keys:[{...jwk(otherKey.publicKey),kid:r.key_id}]}),false);
});
test('attacker-signed receipt cannot establish trust through its embedded key',()=>{
 const r=signed({...payload,untrusted_key:jwk(otherKey.publicKey)},otherKey);
 assert.equal(validSignature(r,fixturePins),false);
});
test('unsigned result, ID, screenshot-copy shape and missing or padded signature reject',()=>{
 const r=signed(),{signature,receipt_sha256,...summary}=r;
 for(const x of [summary,{receipt_id:ID},{verdict:'PASS',receipt_id:ID}, {...r,signature:null},
  {...r,signature:{algorithm:'Ed25519',value:r.signature.value+'='}}])assert.equal(validSignature(x,fixturePins),false);
});
test('wrong signature domain and invalid signed identity reject',()=>{
 const r=signed(),wrong={...r,signature:{algorithm:'Ed25519',value:sign(null,Buffer.from('wrong\0'+r.receipt_sha256),fixtureKey.privateKey).toString('base64url')}};
 assert.equal(validSignature(wrong,fixturePins),false);
 for(const patch of [{schema:'verify-live-state/2'},{receipt_url:'https://other.example/'},{receipt_id:'bad-id'}])
  assert.equal(validSignature(signed({...payload,...patch}),fixturePins),false);
});
test('valid signatures for wrong target, phase and receipt cannot satisfy intended scope',()=>{
 for(const patch of [{target_url:'https://other.example/'},{phase:'baseline'},
  {receipt_id:'vls_'+'d'.repeat(32),receipt_url:'https://creatordeskai.com/verify/vls_'+'d'.repeat(32)}]){
  const r=signed({...payload,...patch});assert.equal(validSignature(r,fixturePins),true);assert.equal(scopedPass(r,fixturePins),false);
 }
});
test('valid stale/future signature stays historical rather than current completion evidence',()=>{
 for(const stamp of ['2026-12-24T12:00:00.000Z','2026-12-25T12:01:00.000Z']){
  const r=signed({...payload,checked_at_utc:stamp});assert.equal(validSignature(r,fixturePins),true);assert.equal(scopedPass(r,fixturePins),false);
 }
});
test('signed FAIL and HALT are not successful checks',()=>{
 for(const verdict of ['FAIL','HALT_AND_RECHECK']){
  const r=signed({...payload,verdict,check_results:[payload.check_results[0],{...payload.check_results[1],status:verdict==='FAIL'?'FAIL':'UNOBSERVED'}]});
  assert.equal(validSignature(r,fixturePins),true);assert.equal(scopedPass(r,fixturePins),false);
 }
});
test('valid signature with missing, wrong, unordered or unobserved checks is not scoped pass',()=>{
 for(const rows of [[],[payload.check_results[0]],[...payload.check_results].reverse(),
  [payload.check_results[0],{...payload.check_results[1],type:'json_path_equals'}],
  [payload.check_results[0],{...payload.check_results[1],status:'UNOBSERVED'}]]){
  const r=signed({...payload,check_results:rows});assert.equal(validSignature(r,fixturePins),true);assert.equal(scopedPass(r,fixturePins),false);
 }
});
test('signature does not expose or independently bind expected operands',()=>{
 const r=signed();
 assert.equal(Object.hasOwn(r.check_results[1],'expected'),false);
 assert.equal(Object.hasOwn(r,'scope'),false);
 assert.equal(Object.hasOwn(r,'plan'),false);
 assert.match(doc.replaceAll('**',''),/not echo each literal expected operand/);
 assert.match(doc,/canonical \x60\{plan, scope\}\x60/);
});
test('reader distinguishes three artifacts and never suggests secrets or auto-pay',()=>{
 for(const phrase of ['copied proof summary',"owner's signed receipt JSON",'separately trusted public signing key',
  'not independently verify a signature','recheck_live\x60 defaults to true','signature integrity','does not prove the current state',
  'No key in query parameters','never auto-pay','not a new shipped verification library']){
  // Normalize the apostrophe escape used in this source, not the document.
  assert.ok(doc.includes(phrase.replace("\\'","'")),phrase);
 }
 assert.ok(doc.includes('node scripts/verify-live-receipt.mjs receipt.json pinned-keys.json'));
 assert.ok(doc.includes('https://api.creatordeskai.com/verify/<receipt_id>.json'));
 assert.ok(doc.includes('https://api.creatordeskai.com/verify/<receipt_id>/proof'));
 assert.ok(doc.includes('https://api.creatordeskai.com/verify/keys.json'));
});
