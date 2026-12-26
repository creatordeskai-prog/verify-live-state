// Owner-exclusive Vercel AI SDK completion gate. No model invocation, tools, credentials or automatic install.
import {createHash} from 'node:crypto';
import {open,realpath,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {isAbsolute,join} from 'node:path';
export const ENDPOINT='https://api.creatordeskai.com/v1/verify-live-state';
const cap=65536,manifestCap=16384;
const freeze=Object.freeze;
const halt=reason=>freeze({verdict:'HALT_AND_RECHECK',reason,release_permitted:false});
const sha=b=>createHash('sha256').update(b).digest('hex');
export {sha as digest};
export function parseUnique(text){
 const data=JSON.parse(text),stack=[];
 for(const m of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)){
  const token=m[0];if(token==='{'||token==='['){if(stack.length>=64)throw Error('depth');stack.push(new Set())}
  else if(token==='}'||token===']')stack.pop();
  else {let i=m.index+token.length;while(i<text.length&&/\s/.test(text[i]))i++;if(text[i]!==':')continue;const key=JSON.parse(token),seen=stack.at(-1);if(!seen||seen.has(key))throw Error('duplicate');seen.add(key)}
 }return data
}
const exactKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const idLike=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
function iso(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v))return NaN;
 const m=Date.parse(v);return Number.isFinite(m)&&new Date(m).toISOString().slice(0,19)===v.slice(0,19)?m:NaN;
}
function safeTarget(v){
 if(typeof v!=='string'||v.length>2048||/[?#\\\s]/.test(v))return false;
 try{const u=new URL(v),path=decodeURIComponent(u.pathname);return path==='/version.json'&&u.pathname===path&&u.href===v&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')&&!u.hostname.endsWith('.')&&!/^(?:\d+\.){3}\d+$/.test(u.hostname)&&!/\.(?:local|localhost|internal|test|invalid|example|onion)$/i.test(u.hostname)&&!/[?#@\\%\x00-\x1f\x7f]/.test(path)&&!/(?:^|\/)(?:private|admin|login|token|secret|reset|invite|session)(?:\/|$)/i.test(path)}catch{return false}
}
function safeWords(v){return typeof v==='string'&&/^[A-Za-z0-9._-]{1,128}$/.test(v)}
export function approvedManifest(raw,expected,now){
 if(!Buffer.isBuffer(raw)||raw.length>manifestCap||!/^[a-f0-9]{64}$/.test(expected||'')||sha(raw)!==expected)throw Error('manifest digest');
 const m=parseUnique(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 if(!exactKeys(m,['version','task_id','approved_at','expires_at','target_url','obligations'])||m.version!==1||!idLike(m.task_id)||!safeTarget(m.target_url))throw Error('manifest');
 const a=iso(m.approved_at),e=iso(m.expires_at);
 if(!Number.isFinite(a)||!Number.isFinite(e)||a>now||e<=now||e<=a||e-a>86400000)throw Error('expiry');
 if(!Array.isArray(m.obligations)||m.obligations.length<1||m.obligations.length>4)throw Error('obligations');
 const ids=new Set();let publicCount=0;
 for(const r of m.obligations){
  if(!r||!idLike(r.id)||ids.has(r.id))throw Error('id');ids.add(r.id);
  if(r.kind==='unsupported'){if(!exactKeys(r,['id','kind']))throw Error('unsupported shape');continue}
  if(r.kind!=='public_json_release'||!exactKeys(r,['id','kind','expected'])||!safeWords(r.expected)||publicCount!==0)throw Error('public release');publicCount++;
 }
 return freeze({...m,obligations:freeze(m.obligations.map(freeze)),digest:expected});
}
async function rawBody(response,signal){
 const n=response.headers.get('content-length');
 if(n!==null&&(!/^\d+$/.test(n)||Number(n)>cap))throw Error('size');
 if(!response.body||typeof response.body.getReader!=='function')throw Error('stream');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){if(signal.aborted)throw Error('timeout');const {done,value}=await reader.read();if(done)break;if(!ArrayBuffer.isView(value))throw Error('bytes');size+=value.byteLength;if(size>cap)throw Error('cap');chunks.push(Buffer.from(value.buffer,value.byteOffset,value.byteLength))}}
 finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size));
}
export function validate(data,m,started,now){
 if(!data||typeof data!=='object'||Array.isArray(data))return halt('INVALID_EVIDENCE');
 const rows=data.check_results,when=iso(data.checked_at_utc),expected=['url_status',...m.obligations.map(()=> 'json_path_equals')],v=data.verdict,code=data.resolved_status;
 if(data.target_url!==m.target_url||data.phase!=='final'||!/^vls_[0-9a-f]{32}$/.test(data.receipt_id??'')||data.receipt_url!=='https://creatordeskai.com/verify/'+data.receipt_id||!Number.isFinite(when)||when<started||when>now+5000||now<started||now-when>120000||now-started>120000||data.drift_detected!==null||!(code===null||(Number.isInteger(code)&&code>=100&&code<=599))||!Array.isArray(rows)||rows.length!==expected.length||rows.some((r,i)=>r?.index!==i||r.type!==expected[i]||!['PASS','FAIL','UNOBSERVED'].includes(r.status)))return halt('INVALID_EVIDENCE');
 const agg=rows.some(r=>r.status==='UNOBSERVED')?'HALT_AND_RECHECK':rows.some(r=>r.status==='FAIL')?'FAIL':'PASS';
 if(v!==agg||(rows[0].status==='PASS'&&code!==200)||(rows[0].status==='FAIL'&&(code===null||code===200))||(rows[0].status!=='PASS'&&rows.slice(1).some(r=>r.status!=='UNOBSERVED')))return halt('CONFLICTING_EVIDENCE');
 return freeze({verdict:v,reason:v==='PASS'?'PUBLIC_MATCH':v==='FAIL'?'PUBLIC_MISMATCH':'INCOMPLETE_EVIDENCE',receipt_id:data.receipt_id,checked_at_utc:data.checked_at_utc,check_count:rows.length,release_permitted:v==='PASS'});
}
async function checkOnce(m,{fetcher=fetch,claim,now=Date.now,timeoutMs=12000,candidate}={}){
 if(m.obligations.some(r=>r.kind==='unsupported'))return halt('UNSUPPORTED_OBLIGATION');
 if(now()<iso(m.approved_at)||iso(m.expires_at)<=now())return halt('APPROVAL_EXPIRED');
 try{if(typeof claim!=='function'||!await claim(m.digest))return halt('ATTEMPT_ALREADY_USED')}catch{return halt('ATTEMPT_STATE_UNAVAILABLE')}
 if(!candidateMatches(candidate,m))return halt('DRAFT_INCOMPLETE_OR_UNBOUND');
 const started=now();if(started<iso(m.approved_at)||iso(m.expires_at)<=started)return halt('APPROVAL_EXPIRED');
 const controller=new AbortController();let timer;
 const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(halt('TIMEOUT'))},timeoutMs)});
 const run=async()=>{
 try{
 const response=await fetcher(ENDPOINT,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({target_url:m.target_url,phase:'final',checks:[{type:'url_status',expected:200},...m.obligations.map(r=>({type:'json_path_equals',target:'/release',expected:r.expected}))]}),credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});
 if(!response||response.redirected||response.url!==ENDPOINT)return halt('INVALID_ORIGIN');
 if(response.status===402)return halt('PAYMENT_REQUIRED_NO_PAYMENT');
 if(response.status===429)return halt('RATE_LIMIT_NO_RETRY');
 if(response.status!==200||!/^application\/json(?:\s*;|$)/i.test(response.headers?.get?.('content-type')||''))return halt('VERIFIER_UNAVAILABLE');
 const data=parseUnique(await rawBody(response,controller.signal)),ended=now();
 if(iso(m.expires_at)<=ended)return halt('APPROVAL_EXPIRED');
 return validate(data,m,started,ended);
 }catch{return halt('VERIFIER_UNAVAILABLE')}
 };
 try{return await Promise.race([run(),timeout])}finally{clearTimeout(timer);controller.abort()}
}

export function candidateMatches(draft,m){
 // Trusted host passes the actual awaited non-streaming result, not client/model JSON impersonating SDK metadata.
 try{
  if(!draft||draft.finishReason!=='stop'||(draft.stoppedBy!==undefined&&draft.stoppedBy!=='model')||
    !Array.isArray(draft.steps)||draft.steps.length!==1||
    !Array.isArray(draft.toolCalls)||draft.toolCalls.length||!Array.isArray(draft.toolResults)||draft.toolResults.length)return false;
  const step=draft.steps[0],text=draft.text;
  if(!step||step.finishReason!=='stop'||!Array.isArray(step.toolCalls)||step.toolCalls.length||!Array.isArray(step.toolResults)||step.toolResults.length||typeof text!=='string'||text.length>4096||step.text!==text)return false;
  const c=parseUnique(text);
  return exactKeys(c,['target_url','release'])&&c.target_url===m.target_url&&c.release===m.obligations[0].expected;
 }catch{return false}
}
export function prepareGate(raw,expected,{fetcher=fetch,claim,now=Date.now,timeoutMs=12000,liveFree=false}={}){
 const plan=approvedManifest(raw,expected,now());let used=false;
 // Construct once BEFORE the AI task. No plan, verification callback, or downstream authority exposed as a model tool.
 return freeze({async finish(draft){
  if(used)return halt('ATTEMPT_ALREADY_USED');
  used=true;
  if(liveFree!==true)return halt('FREE_OPT_IN_REQUIRED');
  const r=await checkOnce(plan,{fetcher,claim,now,timeoutMs,candidate:draft});
  if(r.verdict!=='PASS'||r.release_permitted!==true)return r;
  return freeze({...r,summary:'Public release marker matched the owner-approved CI artifact. This is not proof of the whole task.'});
 }});
}
export async function readManifest(path,limit=manifestCap){
 if(!isAbsolute(path)||await realpath(path)!==path)throw Error('absolute regular file required');
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const st=await f.stat();if(!st.isFile()||st.size>limit)throw Error('size');const b=Buffer.alloc(limit+1);let offset=0;for(;;){const n=await f.read(b,offset,b.length-offset,null);if(!n.bytesRead)break;offset+=n.bytesRead;if(offset>limit)throw Error('size')}return b.subarray(0,offset)}
 finally{await f.close()}
}
export async function claimIn(dir,digest){
 if(!isAbsolute(dir)||await realpath(dir)!==dir||!(await lstat(dir)).isDirectory()||!/^[a-f0-9]{64}$/.test(digest))throw Error('state dir');
 // Owner must protect directory and script from AI writes. Never delete a used reservation for retry.
 try{const f=await open(join(dir,digest+'.used'),'wx',0o600);try{await f.sync()}finally{await f.close()}return true}
 catch(e){if(e.code==='EEXIST')return false;throw e}
}
